import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import bcrypt from 'bcrypt';
import { createTestContext } from './helpers/testServer.js';

let ctx;
let User;
let Issue;

describe('Phase 3 RBAC & Admin User Management APIs', () => {
  before(async () => {
    ctx = await createTestContext();
    ({ User } = await import('../src/models/User.js'));
    ({ Issue } = await import('../src/models/Issue.js'));
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Issue.deleteMany({})]);
  });

  after(async () => {
    await ctx.cleanup();
  });

  async function createAndLoginUser({ name, email, password, role = 'citizen' }) {
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      email,
      passwordHash,
      role,
      isActive: true,
    });

    const loginRes = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    assert.equal(loginRes.status, 200);
    return { user, cookie: ctx.extractTokenCookie(loginRes.setCookies) };
  }

  it('blocks citizens from accessing admin user management endpoints', async () => {
    const citizen = await createAndLoginUser({
      name: 'Citizen One',
      email: 'citizen1@example.com',
      password: 'Password123',
      role: 'citizen',
    });

    const listRes = await ctx.request('/api/v1/admin/users', {
      cookie: citizen.cookie,
    });
    assert.equal(listRes.status, 403);
    assert.equal(listRes.data.error.code, 'FORBIDDEN');

    const patchRes = await ctx.request(`/api/v1/admin/users/${citizen.user._id}`, {
      method: 'PATCH',
      cookie: citizen.cookie,
      body: { role: 'admin' },
    });
    assert.equal(patchRes.status, 403);
    assert.equal(patchRes.data.error.code, 'FORBIDDEN');
  });

  it('allows admins to list, search, filter users with report counts, and toggle role/status', async () => {
    const admin = await createAndLoginUser({
      name: 'Admin Officer',
      email: 'admin@example.com',
      password: 'AdminPassword123',
      role: 'admin',
    });

    const citizenA = await createAndLoginUser({
      name: 'Ananya Verma',
      email: 'ananya@example.com',
      password: 'Password123',
      role: 'citizen',
    });

    const citizenB = await createAndLoginUser({
      name: 'Vikram Joshi',
      email: 'vikram@example.com',
      password: 'Password123',
      role: 'citizen',
    });

    // Create 2 active issues and 1 soft-deleted issue for Ananya to verify reportCount
    await Issue.create([
      {
        ticketId: 'JD-261130-A1B1',
        title: 'Pipe leak near main road',
        category: 'leakage',
        severity: 'high',
        description: 'Continuous clean water leakage near junction.',
        location: { type: 'Point', coordinates: [73.8478, 18.5308] },
        reporterId: citizenA.user._id,
        isDeleted: false,
      },
      {
        ticketId: 'JD-261130-A1B2',
        title: 'Low pressure in ward 2',
        category: 'shortage',
        severity: 'medium',
        description: 'Morning supply pressure is very low today.',
        location: { type: 'Point', coordinates: [73.8077, 18.5074] },
        reporterId: citizenA.user._id,
        isDeleted: false,
      },
      {
        ticketId: 'JD-261130-A1B3',
        title: 'Deleted duplicate report',
        category: 'leakage',
        severity: 'low',
        description: 'Soft deleted report should not be counted.',
        location: { type: 'Point', coordinates: [73.8077, 18.5074] },
        reporterId: citizenA.user._id,
        isDeleted: true,
      },
    ]);

    const listAll = await ctx.request('/api/v1/admin/users', { cookie: admin.cookie });
    assert.equal(listAll.status, 200);
    assert.equal(listAll.data.meta.total, 3);
    for (const u of listAll.data.data.users) {
      assert.equal(u.passwordHash, undefined);
    }

    const searchRes = await ctx.request('/api/v1/admin/users?q=Ananya', { cookie: admin.cookie });
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.data.data.users.length, 1);
    assert.equal(searchRes.data.data.users[0].reportCount, 2);

    // Deactivate Vikram and confirm Vikram's existing session is blocked
    const deactivateRes = await ctx.request(`/api/v1/admin/users/${citizenB.user._id}`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: { isActive: false },
    });
    assert.equal(deactivateRes.status, 200);
    assert.equal(deactivateRes.data.data.user.isActive, false);

    const vikramMe = await ctx.request('/api/v1/auth/me', { cookie: citizenB.cookie });
    assert.equal(vikramMe.status, 403);
    assert.equal(vikramMe.data.error.code, 'ACCOUNT_INACTIVE');

    // Filter inactive users
    const inactiveList = await ctx.request('/api/v1/admin/users?isActive=false', {
      cookie: admin.cookie,
    });
    assert.equal(inactiveList.status, 200);
    assert.equal(inactiveList.data.data.users.length, 1);
    assert.equal(inactiveList.data.data.users[0].email, 'vikram@example.com');

    // Promote Ananya to admin and verify she can immediately access admin endpoint with existing cookie
    const promoteRes = await ctx.request(`/api/v1/admin/users/${citizenA.user._id}`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: { role: 'admin' },
    });
    assert.equal(promoteRes.status, 200);
    assert.equal(promoteRes.data.data.user.role, 'admin');

    const ananyaAdminAccess = await ctx.request('/api/v1/admin/users', {
      cookie: citizenA.cookie,
    });
    assert.equal(ananyaAdminAccess.status, 200);
  });

  it('prevents an admin from deactivating or demoting their own account', async () => {
    const admin = await createAndLoginUser({
      name: 'Self Guard Admin',
      email: 'selfadmin@example.com',
      password: 'AdminPassword123',
      role: 'admin',
    });

    const selfDeactivate = await ctx.request(`/api/v1/admin/users/${admin.user._id}`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: { isActive: false },
    });
    assert.equal(selfDeactivate.status, 400);
    assert.equal(selfDeactivate.data.error.code, 'SELF_DEACTIVATION_FORBIDDEN');

    const selfDemote = await ctx.request(`/api/v1/admin/users/${admin.user._id}`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: { role: 'citizen' },
    });
    assert.equal(selfDemote.status, 400);
    assert.equal(selfDemote.data.error.code, 'SELF_DEMOTION_FORBIDDEN');
  });
});
