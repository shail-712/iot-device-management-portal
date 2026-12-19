const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { body } = require('express-validator');
const config = require('../config');
const User = require('../models/User');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// 5 failed logins per IP per 15 min, then 429 (architecture.md §8).
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true, // only wrong passwords count
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many login attempts, try again in 15 minutes' },
});

router.post(
  '/login',
  loginLimiter,
  body('email').isString().trim().toLowerCase().isEmail().isLength({ max: 100 }),
  body('password').isString().notEmpty(),
  validate,
  async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select('+passwordHash');
    // One message for "no such email" and "wrong password", so nobody can probe which emails exist.
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    const token = jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
      algorithm: 'HS256',
      expiresIn: '8h',
    });
    res.json({ token, user });
  },
);

router.get('/me', requireAuth, (req, res) => res.json(req.user));

module.exports = router;
