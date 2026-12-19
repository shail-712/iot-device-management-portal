const jwt = require('jsonwebtoken');
const config = require('../config');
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

module.exports = { requireAuth, requireAdmin };
