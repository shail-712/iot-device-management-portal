// Pretends to be every device in scripts/devices.json: each one sends
// POST /api/devices/:id/heartbeat with its x-device-key every HEARTBEAT_MS.
// Run it in server/ with `npm run simulate`; stop it with Ctrl+C (all devices then go offline).
const fs = require('fs');
const path = require('path');
const config = require('../src/config'); // also loads server/.env

const DEVICES_FILE = path.join(__dirname, 'devices.json');
const API_URL = `http://localhost:${config.port}/api`;

function loadDevices() {
  if (!fs.existsSync(DEVICES_FILE)) {
    console.error('scripts/devices.json not found: run `npm run seed` first');
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(DEVICES_FILE, 'utf8'));
}

async function heartbeat(device) {
  const res = await fetch(`${API_URL}/devices/${device.id}/heartbeat`, {
    method: 'POST',
    headers: { 'x-device-key': device.key },
  });
  return res.status; // 204 ok; 401 wrong key; 404 device deleted
}

// One heartbeat per device, all at once. Prints one line per round, plus any device that failed.
async function round(devices) {
  const results = await Promise.allSettled(devices.map(heartbeat));
  let ok = 0;
  results.forEach((r, i) => {
    if (r.status === 'fulfilled' && r.value === 204) ok += 1;
    else {
      const why = r.status === 'fulfilled' ? `HTTP ${r.value}` : r.reason.cause?.code || 'error';
      console.warn(`  ${devices[i].serial}: ${why}`);
    }
  });
  console.log(`${new Date().toLocaleTimeString()}  ${ok}/${devices.length} heartbeats accepted`);
}

const devices = loadDevices();
console.log(
  `Simulating ${devices.length} devices against ${API_URL}, every ${config.heartbeatMs} ms`,
);
round(devices);
setInterval(() => round(devices), config.heartbeatMs);
