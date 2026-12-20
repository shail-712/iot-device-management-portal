const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const config = require('../config');
const User = require('../models/User');
const { getStats } = require('../services/stats.service');

const STATS_DELAY_MS = 500; // architecture.md §7: stats:update is debounced 500 ms

let io = null; // set by initSocket; the emit helpers do nothing before that (e.g. in scripts)
let statsTimer = null;

// Shares the HTTP server (and port 3000) with Express. Called once from server.js.
function initSocket(httpServer) {
  io = new Server(httpServer, { cors: { origin: config.clientOrigin } });

  // JWT handshake: the browser connects with io(url, { auth: { token } }).
  // A missing, bad or expired token, or a deleted account, is refused with connect_error.
  io.use(async (socket, next) => {
    try {
      const payload = jwt.verify(socket.handshake.auth?.token, config.jwtSecret, {
        algorithms: ['HS256'], // same pin as requireAuth: blocks "alg: none" tokens
      });
      const user = await User.findById(payload.sub);
      if (!user) return next(new Error('Unauthorized'));
      socket.data.user = user;
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });
  return io;
}

// Sends one device:* event to every logged-in browser.
// device:created / device:updated -> full device (toJSON drops deviceKey); device:deleted -> { id }
// device:status -> { id, status, lastSeen, simulatedDown }
function emitDevice(event, payload) {
  io?.emit(event, payload);
}

// A burst of changes (a sweep, "Take all offline") sends one stats:update, not one per device.
// The first call starts a 500 ms timer and later calls join it, so an update is never more
// than 500 ms late, even while changes keep coming in.
function emitStats() {
  if (!io || statsTimer) return;
  statsTimer = setTimeout(async () => {
    statsTimer = null;
    try {
      io.emit('stats:update', { ...(await getStats()), at: new Date().toISOString() });
    } catch (err) {
      console.error('stats:update failed:', err.message);
    }
  }, STATS_DELAY_MS);
}

module.exports = { initSocket, emitDevice, emitStats };
