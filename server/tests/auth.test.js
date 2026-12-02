import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { createTestContext } from './helpers/testServer.js';

let ctx;
let User;
let Location;

describe('Phase 3 Authentication & Profile APIs', () => {
  before(async () => {
    ctx = await createTestContext();
    ({ User } = await import('../src/models/User.js'));
    ({ Location } = await import('../src/models/Location.js'));
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Location.deleteMany({})]);
  });

  after(async () => {
    await ctx.cleanup();
  });

  it('registers a citizen, normalizes email, hashes password with bcrypt cost 12, and sets HttpOnly cookie', async () => {
    const ward = await Location.create({
      name: 'Shivajinagar Central',
      code: 'W-01',
      city: 'Pune',
      centroid: { type: 'Point', coordinates: [73.8478, 18.5308] },
      isActive: true,
    });

    const res = await ctx.request('/api/v1/auth/register', {
      method: 'POST',
      body: {
        name: 'Aarav Kulkarni',
        email: '  Aarav.Kulkarni@Example.COM  ',
        password: 'WaterUser123',
        phone: '+91 98765 43210',
        wardId: ward._id.toString(),
      },
    });

    assert.equal(res.status, 201);
    assert.equal(res.data.success, true);
    assert.equal(res.data.data.user.email, 'aarav.kulkarni@example.com');
    assert.equal(res.data.data.user.role, 'citizen');
    assert.equal(res.data.data.user.passwordHash, undefined);
    assert.equal(res.data.data.user.wardId, ward._id.toString());

    const rawCookie = res.setCookies.find((c) => c.startsWith('token='));
    assert.ok(rawCookie, 'Expected token Set-Cookie header');
    assert.match(rawCookie, /HttpOnly/i);
    assert.match(rawCookie, /SameSite=Lax/i);

    const dbUser = await User.findOne({ email: 'aarav.kulkarni@example.com' }).select(
      '+passwordHash'
    );
    assert.ok(dbUser);
    assert.match(dbUser.passwordHash, /^\$2[aby]\$12\$/);
    assert.equal(await bcrypt.compare('WaterUser123', dbUser.passwordHash), true);
  });

  it('rejects duplicate email registration (case-insensitive) and blocks role escalation', async () => {
    await ctx.request('/api/v1/auth/register', {
      method: 'POST',
      body: {
        name: 'Meera Citizen',
        email: 'meera@example.com',
        password: 'Password123',
      },
    });

    const dupRes = await ctx.request('/api/v1/auth/register', {
      method: 'POST',
      body: {
        name: 'Meera Duplicate',
        email: 'MEERA@example.com',
        password: 'Password123',
      },
    });

    assert.equal(dupRes.status, 409);
    assert.equal(dupRes.data.success, false);
    assert.equal(dupRes.data.error.code, 'CONFLICT');

    const escalationRes = await ctx.request('/api/v1/auth/register', {
      method: 'POST',
      body: {
        name: 'Attacker',
        email: 'attacker@example.com',
        password: 'Password123',
        role: 'admin',
      },
    });

    assert.equal(escalationRes.status, 400);
    assert.equal(escalationRes.data.error.code, 'VALIDATION_ERROR');
  });

  it('logs in, returns /me, updates profile & password, and clears cookie on logout', async () => {
    const reg = await ctx.request('/api/v1/auth/register', {
      method: 'POST',
      body: {
        name: 'Rohan Patil',
        email: 'rohan@example.com',
        password: 'OldPassword1',
      },
    });
    assert.equal(reg.status, 201);

    // Wrong password -> generic invalid credentials
    const badLogin = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'rohan@example.com', password: 'WrongPassword1' },
    });
    assert.equal(badLogin.status, 401);
    assert.equal(badLogin.data.error.code, 'INVALID_CREDENTIALS');
    assert.equal(badLogin.data.error.message, 'Invalid email or password');

    // Valid login
    const loginRes = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'ROHAN@example.com', password: 'OldPassword1' },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.data.user.passwordHash, undefined);
    const cookie = ctx.extractTokenCookie(loginRes.setCookies);
    assert.ok(cookie);

    // GET /auth/me
    const meRes = await ctx.request('/api/v1/auth/me', { cookie });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.data.user.email, 'rohan@example.com');
    assert.equal(meRes.data.data.user.passwordHash, undefined);

    // Profile update + ward assignment
    const ward = await Location.create({
      name: 'Kothrud',
      code: 'W-02',
      city: 'Pune',
      centroid: { type: 'Point', coordinates: [73.8077, 18.5074] },
      isActive: true,
    });

    const patchRes = await ctx.request('/api/v1/users/me', {
      method: 'PATCH',
      cookie,
      body: {
        name: 'Rohan S. Patil',
        phone: '9876543210',
        wardId: ward._id.toString(),
      },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.data.data.user.name, 'Rohan S. Patil');
    assert.equal(patchRes.data.data.user.phone, '9876543210');
    assert.equal(patchRes.data.data.user.wardId, ward._id.toString());

    // Wrong current password rejected
    const badPwRes = await ctx.request('/api/v1/users/me/password', {
      method: 'PATCH',
      cookie,
      body: { currentPassword: 'WrongPassword1', newPassword: 'NewPassword2' },
    });
    assert.equal(badPwRes.status, 400);
    assert.equal(badPwRes.data.error.code, 'INVALID_CURRENT_PASSWORD');

    // Correct current password updates hash
    const goodPwRes = await ctx.request('/api/v1/users/me/password', {
      method: 'PATCH',
      cookie,
      body: { currentPassword: 'OldPassword1', newPassword: 'NewPassword2' },
    });
    assert.equal(goodPwRes.status, 200);

    // Old password no longer works; new password works
    const oldPwLogin = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'rohan@example.com', password: 'OldPassword1' },
    });
    assert.equal(oldPwLogin.status, 401);

    const newPwLogin = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'rohan@example.com', password: 'NewPassword2' },
    });
    assert.equal(newPwLogin.status, 200);

    // Logout clears cookie
    const logoutRes = await ctx.request('/api/v1/auth/logout', {
      method: 'POST',
      cookie,
    });
    assert.equal(logoutRes.status, 200);
    const clearedCookie = logoutRes.setCookies.find((c) => c.startsWith('token='));
    assert.ok(clearedCookie);
    assert.match(clearedCookie, /token=;/);
  });

  it('rejects invalid, expired, and missing JWTs as well as inactive accounts', async () => {
    const noTokenRes = await ctx.request('/api/v1/auth/me');
    assert.equal(noTokenRes.status, 401);

    const badTokenRes = await ctx.request('/api/v1/auth/me', {
      cookie: 'token=not-a-valid-jwt',
    });
    assert.equal(badTokenRes.status, 401);

    const passwordHash = await bcrypt.hash('InactivePass1', 12);
    const inactiveUser = await User.create({
      name: 'Disabled User',
      email: 'disabled@example.com',
      passwordHash,
      role: 'citizen',
      isActive: false,
    });

    const expiredToken = jwt.sign(
      { sub: inactiveUser._id.toString(), role: 'citizen' },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '-10s' }
    );
    const expiredRes = await ctx.request('/api/v1/auth/me', {
      cookie: `token=${expiredToken}`,
    });
    assert.equal(expiredRes.status, 401);

    // Inactive user cannot log in
    const inactiveLogin = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'disabled@example.com', password: 'InactivePass1' },
    });
    assert.equal(inactiveLogin.status, 403);
    assert.equal(inactiveLogin.data.error.code, 'ACCOUNT_INACTIVE');

    // Valid JWT for an inactive user is rejected on protected routes
    const activeToken = jwt.sign(
      { sub: inactiveUser._id.toString(), role: 'citizen' },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '24h' }
    );
    const inactiveMe = await ctx.request('/api/v1/auth/me', {
      cookie: `token=${activeToken}`,
    });
    assert.equal(inactiveMe.status, 403);
    assert.equal(inactiveMe.data.error.code, 'ACCOUNT_INACTIVE');
  });

  it('enforces same-origin and JSON-only CSRF protection on state-changing requests', async () => {
    const preflightRes = await ctx.request('/api/v1/auth/login', {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5000',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      },
    });
    assert.equal(preflightRes.status, 204);
    assert.equal(preflightRes.headers.get('access-control-allow-origin'), 'http://localhost:5000');
    assert.equal(preflightRes.headers.get('access-control-allow-credentials'), 'true');

    const localFrontendRes = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { Origin: 'http://localhost:5000' },
      body: { email: 'missing@example.com', password: 'Password123' },
    });
    assert.notEqual(localFrontendRes.status, 403);
    assert.equal(
      localFrontendRes.headers.get('access-control-allow-origin'),
      'http://localhost:5000'
    );

    const crossOriginRes = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { Origin: 'https://evil.example' },
      body: { email: 'test@example.com', password: 'Password123' },
    });
    assert.equal(crossOriginRes.status, 403);
    assert.equal(crossOriginRes.data.error.code, 'FORBIDDEN_ORIGIN');

    const formContentTypeRes = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'email=test@example.com&password=Password123',
    });
    assert.equal(formContentTypeRes.status, 415);
    assert.equal(formContentTypeRes.data.error.code, 'UNSUPPORTED_MEDIA_TYPE');
  });
});
