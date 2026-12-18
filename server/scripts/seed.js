const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const config = require('../src/config'); // also loads server/.env

const BCRYPT_COST = 10;

// Writes straight to the "users" collection until models/User.js exists (Phase 1).
async function createAccountIfMissing({ name, email, password, role }) {
  if (!email || !password) {
    throw new Error(`Seed email or password for the ${role} account is missing in server/.env`);
  }
  const bytes = Buffer.byteLength(password, 'utf8');
  if (password.length < 8 || bytes > 72) {
    throw new Error(`The ${role} seed password must be 8-72 characters`);
  }

  const users = mongoose.connection.collection('users');
  const normalizedEmail = email.trim().toLowerCase();
  if (await users.findOne({ email: normalizedEmail })) {
    console.log(`Skipped ${normalizedEmail}: already exists`);
    return;
  }

  const now = new Date();
  await users.insertOne({
    name,
    email: normalizedEmail,
    passwordHash: await bcrypt.hash(password, BCRYPT_COST),
    role,
    createdAt: now,
    updatedAt: now,
  });
  console.log(`Created ${role} ${normalizedEmail}`);
}

async function main() {
  await mongoose.connect(config.mongoUri);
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
}

main()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
