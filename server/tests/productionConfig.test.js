import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.NODE_ENV = 'test';
const { parseEnv } = await import('../src/config/env.js');

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const validProductionEnv = {
  NODE_ENV: 'production',
  PORT: '10000',
  CLIENT_ORIGIN: 'https://frontend.example.test',
  COOKIE_SECURE: 'true',
  MONGODB_URI: 'mongodb+srv://cluster.example.test/jaldrishti',
  JWT_SECRET: 's'.repeat(48),
  JWT_EXPIRES_IN: '24h',
};

function runProductionScript(source) {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', source], {
    cwd: serverRoot,
    env: {
      PATH: process.env.PATH || '',
      SystemRoot: process.env.SystemRoot || '',
      NODE_ENV: 'production',
      PORT: '10000',
      CLIENT_ORIGIN: 'https://frontend.example.test',
      COOKIE_SECURE: 'true',
      MONGODB_URI: 'mongodb+srv://cluster.example.test/jaldrishti',
      JWT_SECRET: 's'.repeat(48),
      JWT_EXPIRES_IN: '24h',
      CLOUDINARY_CLOUD_NAME: '',
      CLOUDINARY_API_KEY: '',
      CLOUDINARY_API_SECRET: '',
      ADMIN_EMAIL: '',
      ADMIN_PASSWORD: '',
    },
    encoding: 'utf8',
  });

  assert.equal(result.status, 0, result.stderr);
  return result;
}

describe('production configuration', () => {
  it('accepts a secure production configuration and rejects unsafe values', () => {
    assert.equal(parseEnv(validProductionEnv).clientOrigin, validProductionEnv.CLIENT_ORIGIN);

    assert.throws(
      () => parseEnv({ ...validProductionEnv, CLIENT_ORIGIN: undefined }),
      /CLIENT_ORIGIN is required in production/
    );
    assert.throws(
      () => parseEnv({ ...validProductionEnv, CLIENT_ORIGIN: 'http://frontend.example.test' }),
      /CLIENT_ORIGIN must be an HTTPS origin/
    );
    assert.throws(
      () => parseEnv({ ...validProductionEnv, CLIENT_ORIGIN: 'https://frontend.example.test/app' }),
      /without credentials, path, query, or fragment/
    );
    assert.throws(
      () => parseEnv({ ...validProductionEnv, COOKIE_SECURE: 'false' }),
      /COOKIE_SECURE must be true/
    );
    assert.throws(
      () =>
        parseEnv({ ...validProductionEnv, JWT_SECRET: 'replace-with-a-long-random-secret-value' }),
      /must not be a placeholder or test secret/
    );
    assert.throws(
      () =>
        parseEnv({
          ...validProductionEnv,
          MONGODB_URI: 'mongodb+srv://<user>:<password>@<cluster>',
        }),
      /valid MongoDB connection URI/
    );
    assert.throws(
      () => parseEnv({ ...validProductionEnv, CLOUDINARY_API_KEY: 'placeholder-key' }),
      /Configure all three Cloudinary credentials/
    );
    assert.throws(
      () => parseEnv({ ...validProductionEnv, ADMIN_EMAIL: 'admin@example.test' }),
      /must be configured together/
    );
    assert.throws(
      () =>
        parseEnv({
          ...validProductionEnv,
          ADMIN_EMAIL: 'admin@example.test',
          ADMIN_PASSWORD: 'ReplaceWithWeakPassword',
        }),
      /at least 16 characters and must not be a placeholder/
    );
  });

  it('uses cross-site secure cookies, blocks demo seeding, and sanitizes production errors', () => {
    const result = runProductionScript(`
      import { getAuthCookieBaseOptions } from './src/utils/cookies.js';
      import { errorHandler } from './src/middleware/error.js';
      import { AppError } from './src/utils/AppError.js';
      import { seedDemo } from './scripts/seed-demo.js';

      const response = {
        statusCode: 0,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
      };
      errorHandler(
        new AppError(503, 'UPSTREAM_FAILURE', 'PRIVATE_URI_SHOULD_NOT_APPEAR', [
          { field: 'config', message: 'PRIVATE_SECRET_SHOULD_NOT_APPEAR' },
        ]),
        {},
        response,
        () => {}
      );
      let demoSeedBlocked = false;
      try {
        await seedDemo();
      } catch (error) {
        demoSeedBlocked = error.message === 'Demo data seeding is disabled in production.';
      }

      process.stdout.write(JSON.stringify({
        cookie: getAuthCookieBaseOptions(),
        statusCode: response.statusCode,
        body: response.body,
        demoSeedBlocked,
      }));
    `);

    const resultBody = JSON.parse(result.stdout);
    assert.equal(resultBody.cookie.sameSite, 'none');
    assert.equal(resultBody.cookie.secure, true);
    assert.equal(resultBody.statusCode, 503);
    assert.equal(resultBody.body.error.message, 'An unexpected internal error occurred.');
    assert.equal(resultBody.body.error.details, undefined);
    assert.equal(resultBody.demoSeedBlocked, true);
    assert.doesNotMatch(result.stdout + result.stderr, /PRIVATE_(URI|SECRET)_SHOULD_NOT_APPEAR/);
  });
});
