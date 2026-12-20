const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { getStats } = require('../services/stats.service');

const router = express.Router();

// GET /api/stats -> { total, online, offline, byType, totalUsers } (architecture.md §6).
// Any role may read it: the dashboard, Total Users included, is shown to everyone.
// After this first load, the dashboard stays current through the stats:update socket event.
router.get('/', requireAuth, async (req, res) => {
  res.json(await getStats());
});

module.exports = router;
