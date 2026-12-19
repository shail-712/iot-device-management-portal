const express = require('express');
const { body, param } = require('express-validator');
const Device = require('../models/Device');
const User = require('../models/User');
const validate = require('../middleware/validate');
const { requireAuth, requireAdmin } = require('../middleware/auth');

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

router.use(requireAuth); // every route below needs a logged-in account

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
  res.status(201).json(device); // toJSON drops deviceKey even though this document holds it
});

router.put('/:id', requireAdmin, idRule, ...deviceRules, validate, async (req, res) => {
  const device = await Device.findById(req.params.id);
  if (!device) return res.status(404).json({ message: 'Device not found' });
  device.set(req.body);
  await device.save(); // runs the schema validators again; duplicate serial -> 409
  await device.populate('assignedTo', 'name');
  res.json(device);
});

router.delete('/:id', requireAdmin, idRule, validate, async (req, res) => {
  const device = await Device.findByIdAndDelete(req.params.id);
  if (!device) return res.status(404).json({ message: 'Device not found' });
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
  res.json(device);
});

module.exports = router;
