const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const config = require('../src/config'); // also loads server/.env
const Device = require('../src/models/Device');
const User = require('../src/models/User');

const BCRYPT_COST = 10;
const DEVICE_COUNT = 50;
const LOCATIONS = ['Floor 1', 'Floor 2', 'Floor 3', 'Warehouse', 'Lobby'];
// Holds every device's secret key, for simulator.js. Kept out of git (server/.gitignore).
const DEVICES_FILE = path.join(__dirname, 'devices.json');

async function createAccountIfMissing({ name, email, password, role }) {
  if (!email || !password) {
    throw new Error(`Seed email or password for the ${role} account is missing in server/.env`);
  }
  const bytes = Buffer.byteLength(password, 'utf8');
  if (password.length < 8 || bytes > 72) {
    throw new Error(`The ${role} seed password must be 8-72 characters`);
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (await User.exists({ email: normalizedEmail })) {
    console.log(`Skipped ${normalizedEmail}: already exists`);
    return;
  }

  // create() runs the schema validators and fills in createdAt/updatedAt.
  await User.create({
    name,
    email: normalizedEmail,
    passwordHash: await bcrypt.hash(password, BCRYPT_COST),
    role,
  });
  console.log(`Created ${role} ${normalizedEmail}`);
}

// SIM-0001 ... SIM-0050, the four types in turn. Safe to re-run: existing serials are skipped.
async function createDevicesIfMissing() {
  const wanted = Array.from({ length: DEVICE_COUNT }, (_, i) => {
    const n = String(i + 1).padStart(4, '0');
    const type = Device.DEVICE_TYPES[i % Device.DEVICE_TYPES.length];
    return {
      name: `${type[0].toUpperCase()}${type.slice(1)} ${n}`, // "Sensor 0001"
      serialNumber: `SIM-${n}`,
      type,
      location: LOCATIONS[i % LOCATIONS.length],
    };
  });
  const existing = await Device.find({ serialNumber: { $in: wanted.map((d) => d.serialNumber) } })
    .select('serialNumber')
    .lean();
  const taken = new Set(existing.map((d) => d.serialNumber));
  const missing = wanted.filter((d) => !taken.has(d.serialNumber));
  await Device.insertMany(missing); // runs the schema validators; each gets its own deviceKey
  console.log(`Devices: created ${missing.length}, skipped ${taken.size} that already existed`);
}

// Every device in the database (seeded or added in the UI), so the simulator can keep all
// of them online. Rewritten on each run, so new devices are picked up.
async function writeDevicesFile() {
  const devices = await Device.find().select({ serialNumber: 1, deviceKey: 1 }).lean();
  const rows = devices.map((d) => ({
    id: String(d._id),
    key: d.deviceKey,
    serial: d.serialNumber,
  }));
  fs.writeFileSync(DEVICES_FILE, `${JSON.stringify(rows, null, 2)}\n`);
  console.log(`Wrote ${rows.length} devices to scripts/devices.json (secret: never commit it)`);
}

async function main() {
  await mongoose.connect(config.mongoUri);
  await User.init(); // wait until the unique email index exists before inserting
  await createAccountIfMissing({
    name: 'Admin',
    email: process.env.SEED_ADMIN_EMAIL,
    password: process.env.SEED_ADMIN_PASSWORD,
    role: 'admin',
  });
  await createAccountIfMissing({
    name: 'Demo User',
    email: process.env.SEED_USER_EMAIL,
    password: process.env.SEED_USER_PASSWORD,
    role: 'user',
  });
  await Device.init(); // wait for the unique serialNumber index too
  await createDevicesIfMissing();
  await writeDevicesFile();
}

main()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
