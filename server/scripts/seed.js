const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const config = require('../src/config'); // also loads server/.env
const User = require('../src/models/User');

const BCRYPT_COST = 10;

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
}

main()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
