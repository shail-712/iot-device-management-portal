const express = require('express');
const bcrypt = require('bcrypt');
const { body, param } = require('express-validator');
const User = require('../models/User');
const Device = require('../models/Device');
const validate = require('../middleware/validate');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { emitDevice, emitStats } = require('../socket');

const router = express.Router();
const BCRYPT_COST = 10;

// Same limits as models/User.js (architecture.md §5).
const userRules = [
  body('name')
    .isString()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be 2-50 characters'),
  body('email')
    .isString()
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage('Enter a valid email')
    .isLength({ max: 100 })
    .withMessage('Email must be at most 100 characters'),
  body('role').isIn(['admin', 'user']).withMessage('Role must be admin or user'),
];
// bcrypt only reads the first 72 bytes, so the upper limit is checked in bytes, not characters.
const passwordRule = () =>
  body('password')
    .isString()
    .isLength({ min: 8 })
    .custom((value) => Buffer.byteLength(value, 'utf8') <= 72)
    .withMessage('Password must be 8-72 characters');
const idRule = param('id').isMongoId().withMessage('Invalid user id');

const isLastAdmin = async (user) =>
  user.role === 'admin' && (await User.countDocuments({ role: 'admin' })) === 1;

router.use(requireAuth); // every route below needs a logged-in account

// Any role may read the list: the `user` role is read-only, not blind.
router.get('/', async (req, res) => {
  res.json(await User.find().sort({ createdAt: -1 }));
});

router.post('/', requireAdmin, ...userRules, passwordRule(), validate, async (req, res) => {
  const { password, ...fields } = req.body;
  const user = await User.create({
    ...fields,
    passwordHash: await bcrypt.hash(password, BCRYPT_COST),
  });
  emitStats(); // FR10: Total Users changes on every open dashboard
  res.status(201).json(user); // a duplicate email throws 11000 -> 409 in error.js
});

router.put(
  '/:id',
  requireAdmin,
  idRule,
  ...userRules,
  passwordRule().optional({ values: 'falsy' }), // blank = keep the current password
  validate,
  async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const { password, ...fields } = req.body;
    if (fields.role === 'user' && (await isLastAdmin(user))) {
      return res.status(409).json({ message: 'You cannot demote the last admin' });
    }
    user.set(fields);
    if (password) user.passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    await user.save(); // runs the schema validators again
    res.json(user);
  },
);

router.delete('/:id', requireAdmin, idRule, validate, async (req, res) => {
  if (req.params.id === req.user.id) {
    return res.status(400).json({ message: 'You cannot delete your own account' });
  }
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: 'User not found' });
  if (await isLastAdmin(user)) {
    return res.status(409).json({ message: 'You cannot delete the last admin' });
  }
  await user.deleteOne();
  // FR6: their devices become unassigned instead of pointing at a user that no longer exists,
  // and every open Devices page hears about each one (PRD §6 edge case).
  const ids = await Device.find({ assignedTo: user._id }).distinct('_id');
  await Device.updateMany({ _id: { $in: ids } }, { assignedTo: null });
  const devices = await Device.find({ _id: { $in: ids } });
  devices.forEach((d) => emitDevice('device:updated', d)); // assignedTo is now null
  emitStats(); // FR10: Total Users changes on every open dashboard
  res.status(204).end();
});

module.exports = router;
