const Device = require('../models/Device');
const User = require('../models/User');

const { DEVICE_TYPES } = Device;

// The counts for the dashboard and the stats:update event (architecture.md §6 and §7).
// The server computes them; the client only shows them ("server decides, client obeys").
async function getStats() {
  const [byStatus, byTypeRows, totalUsers] = await Promise.all([
    Device.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Device.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
    User.countDocuments(),
  ]);

  const countOf = (rows, key) => rows.find((r) => r._id === key)?.count ?? 0;
  const online = countOf(byStatus, 'online');
  const offline = countOf(byStatus, 'offline');
  // Every type is present, even with 0, so the bar chart always has the same four bars.
  const byType = Object.fromEntries(DEVICE_TYPES.map((t) => [t, countOf(byTypeRows, t)]));

  return { total: online + offline, online, offline, byType, totalUsers };
}

module.exports = { getStats };
