const express = require('express');
const { body, param } = require('express-validator');
const Device = require('../models/Device');
const User = require('../models/User');
const validate = require('../middleware/validate');
const { requireAuth, requireAdmin, requireDeviceKey, demoOnly } = require('../middleware/auth');
const { emitDevice, emitStats } = require('../socket');

const { DEVICE_TYPES, DEVICE_STATUSES } = Device;
const router = express.Router();
const PAGE_SIZE = 20; // architecture.md §6
const SEARCH_MAX = 50; // a longer search can't match a name (50) or serial (30) anyway

// Same limits as models/Device.js (architecture.md §5). Only these four fields are kept:
// status, lastSeen, simulatedDown, deviceKey and assignedTo can never be set from this body.
const deviceRules = [
  body('name')
    .isString()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be 2-50 characters'),
  body('serialNumber')
    .isString()
    .trim()
    .toUpperCase()
    .matches(/^[A-Z0-9-]{4,30}$/)
    .withMessage('Serial number must be 4-30 characters: letters, digits and -'),
  body('type')
    .isIn(DEVICE_TYPES)
    .withMessage(`Type must be one of: ${DEVICE_TYPES.join(', ')}`),
  body('location')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Location must be at most 100 characters'),
];
const idRule = param('id').isMongoId().withMessage('Invalid device id');

// The search text becomes a regex, so characters like ".*(" must be matched literally.
// Without this, a search such as "(a+)+$" could make MongoDB do a very slow regex.
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// POST /api/devices/:id/heartbeat  header x-device-key  ->  204, no body.
// Declared above router.use(requireAuth): a device proves itself with its key, not a JWT.
router.post('/:id/heartbeat', idRule, validate, requireDeviceKey, async (req, res) => {
  const lastSeen = new Date();
  // One atomic update, and only while the demo switch is off: if an admin switches the device
  // off at the same moment, this heartbeat can't turn it back on. Returns the state *before*.
  const before = await Device.findOneAndUpdate(
    { _id: req.device._id, simulatedDown: false },
    { status: 'online', lastSeen },
    { returnDocument: 'before' },
  );
  // null = switched off in the demo: answer as usual so the simulator keeps going (PRD §6).
  // Only a change from offline to online is pushed; a heartbeat that changes nothing stays quiet.
  if (before && before.status !== 'online') {
    emitDevice('device:status', {
      id: before.id,
      status: 'online',
      lastSeen,
      simulatedDown: false,
    });
    emitStats();
  }
  res.status(204).end();
});

router.use(requireAuth); // every route below needs a logged-in account

// ---- Demo switch (F12). Only when DEMO_MODE=true, only for admins. ----
// /simulate-all must come before the /:id routes, or Express would read it as an id (§6).
const downRule = body('down')
  .custom((value) => typeof value === 'boolean') // a real true/false, not "false" or 0
  .withMessage('down must be true or false');

// Switched off: offline and heartbeats are ignored. Switched on: online at once; lastSeen is
// "now", so the sweeper waits OFFLINE_AFTER_MS for a heartbeat before it marks it offline again.
const simulatedState = (down) =>
  down
    ? { simulatedDown: true, status: 'offline' }
    : { simulatedDown: false, status: 'online', lastSeen: new Date() };

const statusPayload = (d) => ({
  id: d.id,
  status: d.status,
  lastSeen: d.lastSeen,
  simulatedDown: d.simulatedDown,
});

// PATCH /api/devices/simulate-all  body { down: boolean }  ->  { updated }
router.patch('/simulate-all', demoOnly, requireAdmin, downRule, validate, async (req, res) => {
  const result = await Device.updateMany({}, simulatedState(req.body.down));
  const devices = await Device.find({}, 'status lastSeen simulatedDown');
  devices.forEach((d) => emitDevice('device:status', statusPayload(d)));
  emitStats();
  res.json({ updated: result.modifiedCount });
});

// PATCH /api/devices/:id/simulate  body { down: boolean }  ->  the updated device
router.patch(
  '/:id/simulate',
  demoOnly,
  requireAdmin,
  idRule,
  downRule,
  validate,
  async (req, res) => {
    const device = await Device.findByIdAndUpdate(req.params.id, simulatedState(req.body.down), {
      returnDocument: 'after',
    }).populate('assignedTo', 'name');
    if (!device) return res.status(404).json({ message: 'Device not found' });
    emitDevice('device:status', statusPayload(device));
    emitStats();
    res.json(device);
  },
);

// GET /api/devices?page=&status=&type=&q=  ->  { items, total, page, pageSize }
// Any role may read. Bad filter values are ignored, not rejected (PRD §6 edge case).
router.get('/', async (req, res) => {
  const { page, status, type, q } = req.query;
  const filter = {};
  // .includes() is also false for arrays like ?status=a&status=b, so only plain strings get in.
  if (DEVICE_STATUSES.includes(status)) filter.status = status;
  if (DEVICE_TYPES.includes(type)) filter.type = type;
  if (typeof q === 'string' && q.trim()) {
    const pattern = new RegExp(escapeRegex(q.trim().slice(0, SEARCH_MAX)), 'i');
    filter.$or = [{ name: pattern }, { serialNumber: pattern }];
  }
  const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);

  const [items, total] = await Promise.all([
    Device.find(filter)
      .sort({ createdAt: -1, _id: -1 }) // _id breaks ties, so pages never repeat a device
      .skip((pageNum - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .populate('assignedTo', 'name'), // { _id, name } or null
    Device.countDocuments(filter),
  ]);
  res.json({ items, total, page: pageNum, pageSize: PAGE_SIZE });
});

router.get('/:id', idRule, validate, async (req, res) => {
  const device = await Device.findById(req.params.id).populate('assignedTo', 'name');
  if (!device) return res.status(404).json({ message: 'Device not found' });
  res.json(device);
});

router.post('/', requireAdmin, ...deviceRules, validate, async (req, res) => {
  // New devices start offline and unassigned; the schema creates the deviceKey.
  const device = await Device.create(req.body); // a duplicate serial throws 11000 -> 409
  emitDevice('device:created', device);
  emitStats();
  res.status(201).json(device); // toJSON drops deviceKey even though this document holds it
});

router.put('/:id', requireAdmin, idRule, ...deviceRules, validate, async (req, res) => {
  const device = await Device.findById(req.params.id);
  if (!device) return res.status(404).json({ message: 'Device not found' });
  device.set(req.body);
  await device.save(); // runs the schema validators again; duplicate serial -> 409
  await device.populate('assignedTo', 'name');
  emitDevice('device:updated', device);
  emitStats(); // the type may have changed, which moves the bar chart
  res.json(device);
});

router.delete('/:id', requireAdmin, idRule, validate, async (req, res) => {
  const device = await Device.findByIdAndDelete(req.params.id);
  if (!device) return res.status(404).json({ message: 'Device not found' });
  emitDevice('device:deleted', { id: device.id });
  emitStats();
  res.status(204).end();
});

// PATCH /api/devices/:id/assign  body { userId: "<user id>" } or { userId: null } to unassign.
// userId must be sent: a missing field is a 400, so a forgotten body can't unassign by accident.
const assignRule = body('userId')
  .custom((value) => value === null || (typeof value === 'string' && /^[a-f\d]{24}$/i.test(value)))
  .withMessage('userId must be a user id, or null to unassign');

router.patch('/:id/assign', requireAdmin, idRule, assignRule, validate, async (req, res) => {
  const { userId } = req.body;
  if (userId && !(await User.exists({ _id: userId }))) {
    return res.status(404).json({ message: 'User not found' });
  }
  const device = await Device.findByIdAndUpdate(
    req.params.id,
    { assignedTo: userId },
    { returnDocument: 'after' }, // send back the updated device, not the old one
  ).populate('assignedTo', 'name');
  if (!device) return res.status(404).json({ message: 'Device not found' });
  emitDevice('device:updated', device);
  res.json(device);
});

module.exports = router;
