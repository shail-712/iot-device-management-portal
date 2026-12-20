const config = require('../config');
const Device = require('../models/Device');
const { emitDevice, emitStats } = require('../socket');

let running = false; // skip a tick if the previous sweep is still busy

// Marks online devices offline when no heartbeat arrived for OFFLINE_AFTER_MS.
// Worst case: OFFLINE_AFTER_MS + SWEEP_MS (30 + 10 = 40 s, or 6 + 2 = 8 s with demo timings).
async function sweep() {
  const cutoff = new Date(Date.now() - config.offlineAfterMs);
  const stale = { status: 'online', lastSeen: { $lt: cutoff } };
  const ids = await Device.find(stale).distinct('_id');

  const changed = await Promise.all(
    // The condition is checked again per device, so a heartbeat that arrives between the
    // find and this update wins, and we never send "offline" for a device that just checked in.
    ids.map((_id) =>
      Device.findOneAndUpdate(
        { _id, ...stale },
        { status: 'offline' },
        { returnDocument: 'after' },
      ),
    ),
  );

  for (const d of changed.filter(Boolean)) {
    emitDevice('device:status', {
      id: d.id,
      status: d.status,
      lastSeen: d.lastSeen,
      simulatedDown: d.simulatedDown,
    });
  }
  if (changed.some(Boolean)) emitStats();
}

function startStatusSweeper() {
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await sweep();
    } catch (err) {
      console.error('Status sweep failed:', err.message); // try again next tick
    } finally {
      running = false;
    }
  }, config.sweepMs);
  console.log(
    `Status sweeper: every ${config.sweepMs} ms, offline after ${config.offlineAfterMs} ms`,
  );
}

module.exports = { startStatusSweeper };
