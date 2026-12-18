const path = require('path');

// Load server/.env no matter which folder the server is started from.
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
// reads the .env file (using an absolute path, so it works regardless of where you run `node` from) and loads its values into process.env

function toInt(value, fallback) {
  // converts a string env variable to a number, or uses a fallback if invalid
  const n = Number.parseInt(value, 10);
  return Number.isNaN(n) ? fallback : n;
}

const config = {
  port: toInt(process.env.PORT, 3000), // which port the server listens on

  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/iot-portal', // MongoDB connection string

  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:4200', // allowed frontend URL (used by CORS)

  jwtSecret: process.env.JWT_SECRET, // secret key for signing/verifying login tokens

  heartbeatMs: toInt(process.env.HEARTBEAT_MS, 5000),       // how often devices should "check in"
  offlineAfterMs: toInt(process.env.OFFLINE_AFTER_MS, 30000), // mark device offline if silent this long
  sweepMs: toInt(process.env.SWEEP_MS, 10000),               // how often to scan for offline devices

  demoMode: process.env.DEMO_MODE === 'true', // true/false flag for demo mode
};

// Fail fast: a short or missing secret would let anyone forge login tokens.
if (!config.jwtSecret || config.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be set in server/.env and be at least 32 characters');
  // ^ stops the server immediately on startup if the secret is missing/weak
}

module.exports = config; // export this settings object for use elsewhere (e.g., app.js)