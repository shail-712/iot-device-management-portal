const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');
const Device = require('../models/Device');
const User = require('../models/User');

// Expects "Authorization: Bearer <token>". Sets req.user or answers 401.
async function requireAuth(req, res, next) {
  const [scheme, token] = (req.get('authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Not logged in' });
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ message: 'Session expired or invalid, please log in again' });
  }

  // Load the user fresh on every request, so a deleted account or a changed role
  // takes effect at once instead of when the 8 h token runs out.
  const user = await User.findById(payload.sub);
  if (!user) {
    return res.status(401).json({ message: 'Account no longer exists' });
  }
  req.user = user;
  next();
}

// Use after requireAuth. Read-only `user` accounts get 403 on every write (architecture.md §8).
function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Only admins can do this' });
  }
  next();
}

// For POST /api/devices/:id/heartbeat. A device has no JWT; it proves who it is with the
// 32-hex key from models/Device.js in an "x-device-key" header. Sets req.device or answers 404/401.
async function requireDeviceKey(req, res, next) {
  const key = req.get('x-device-key') || '';
  const device = await Device.findById(req.params.id).select('+deviceKey');
  if (!device) {
    return res.status(404).json({ message: 'Device not found' });
  }
  if (!safeEqual(key, device.deviceKey)) {
    return res.status(401).json({ message: 'Invalid device key' });
  }
  req.device = device;
  next();
}

// Compares in constant time, so the response speed can't reveal how many characters were right.
function safeEqual(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

// The demo switch routes exist only when DEMO_MODE=true. Otherwise they answer 404, as if
// they didn't exist, so nobody can fake device status outside a demo (architecture.md §8).
function demoOnly(req, res, next) {
  if (!config.demoMode) return res.status(404).json({ message: 'Not found' });
  next();
}

module.exports = { requireAuth, requireAdmin, requireDeviceKey, demoOnly };
