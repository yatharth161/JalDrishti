import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { ROLES } from '../src/utils/constants.js';

const BCRYPT_COST = 12;

/**
 * Idempotently bootstrap the admin account using ADMIN_EMAIL and ADMIN_PASSWORD.
 * @param {{ email?: string, password?: string }} [overrides]
 */
export async function seedAdmin(overrides = {}) {
  const email = (overrides.email ?? env.adminSeed.email ?? '').trim().toLowerCase();
  const password = overrides.password ?? env.adminSeed.password ?? '';

  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be configured to run seed-admin.');
  }

  if (password.length < (env.isProd ? 16 : 8)) {
    throw new Error(
      `ADMIN_PASSWORD must be at least ${env.isProd ? 16 : 8} characters${env.isProd ? ' in production' : ''}.`
    );
  }

  const existing = await User.findOne({ email });
  if (existing) {
    let updated = false;
    if (existing.role !== ROLES.ADMIN) {
      existing.role = ROLES.ADMIN;
      updated = true;
    }
    if (!existing.isActive) {
      existing.isActive = true;
      updated = true;
    }
    if (updated) {
      await existing.save();
    }
    return { created: false, updated, user: existing };
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const user = await User.create({
    name: 'JalDrishti Admin',
    email,
    passwordHash,
    role: ROLES.ADMIN,
    isActive: true,
  });

  return { created: true, updated: false, user };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  connectDB()
    .then(() => seedAdmin())
    .then((result) => {
      const action = result.created ? 'Created' : result.updated ? 'Updated' : 'Already exists';
      console.log(`[seed:admin] ${action} administrator.`);
    })
    .catch((err) => {
      console.error('[seed:admin] Failed:', env.isProd ? err?.name || 'Error' : err.message);
      process.exitCode = 1;
    })
    .finally(() => disconnectDB());
}
