import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createTestContext } from './helpers/testServer.js';
import { parseEnv } from '../src/config/env.js';

describe('Phase 4 Issue Reporting APIs', () => {
  let ctx, citizenCookie, adminCookie, citizenId, otherCitizenCookie;

  before(async () => {
    ctx = await createTestContext();

    // Register citizen
    const regRes = await ctx.request('/api/v1/auth/register', {
      method: 'POST',
      body: { name: 'Issue Citizen', email: 'issue.citizen@test.com', password: 'Password123!' },
    });
    assert.equal(regRes.status, 201);
    citizenCookie = ctx.extractTokenCookie(regRes.setCookies);
    citizenId = regRes.data.data.user.id;

    // Register second citizen
    const regRes2 = await ctx.request('/api/v1/auth/register', {
      method: 'POST',
      body: { name: 'Other Citizen', email: 'other.citizen@test.com', password: 'Password123!' },
    });
    assert.equal(regRes2.status, 201);
    otherCitizenCookie = ctx.extractTokenCookie(regRes2.setCookies);

    // Create admin directly via DB
    const { User } = await import('../src/models/User.js');
    const bcrypt = await import('bcrypt');
    const adminUser = await User.create({
      name: 'Admin',
      email: 'admin.issue@test.com',
      passwordHash: await bcrypt.hash('Admin123!', 12),
      role: 'admin',
      isActive: true,
    });
    const adminLogin = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'admin.issue@test.com', password: 'Admin123!' },
    });
    adminCookie = ctx.extractTokenCookie(adminLogin.setCookies);
    assert.ok(adminCookie, 'Admin cookie required');
  });

  after(async () => {
    await ctx.cleanup();
  });

  const validIssueBody = {
    title: 'Water pipe leaking badly',
    category: 'leakage',
    severity: 'high',
    description: 'There is a major water pipe leak on the main road near the market.',
    lat: 18.52,
    lng: 73.85,
    address: '1 Market Road',
  };

  it('unauthenticated user cannot submit a report', async () => {
    const res = await ctx.request('/api/v1/issues', {
      method: 'POST',
      body: validIssueBody,
    });
    assert.equal(res.status, 401);
  });

  it('authenticated citizen can submit a valid issue', async () => {
    const res = await ctx.request('/api/v1/issues', {
      method: 'POST',
      body: validIssueBody,
      cookie: citizenCookie,
    });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    const issue = res.data.data.issue;
    assert.ok(issue.ticketId.startsWith('JD-'), 'Ticket ID format is JD-YYMMDD-XXXX');
    assert.equal(issue.status, 'pending');
    assert.equal(issue.category, 'leakage');
    assert.equal(issue.severity, 'high');
    assert.equal(issue.location.type, 'Point');
    assert.deepEqual(issue.location.coordinates, [73.85, 18.52]);
    assert.equal(issue.reporterId, undefined);
  });

  it('does not save an issue when selected image verification fails', async () => {
    const { Issue } = await import('../src/models/Issue.js');
    const before = await Issue.countDocuments({ reporterId: citizenId });
    const res = await ctx.request('/api/v1/issues', {
      method: 'POST',
      body: {
        ...validIssueBody,
        images: [
          {
            url: 'https://res.cloudinary.com/test-cloud/image/upload/v1/jaldrishti/issues/test.jpg',
            publicId: 'jaldrishti/issues/test',
            width: 100,
            height: 100,
            format: 'jpg',
            bytes: 1024,
          },
        ],
      },
      cookie: citizenCookie,
    });

    assert.equal(res.status, 503);
    assert.equal(await Issue.countDocuments({ reporterId: citizenId }), before);
  });

  it('invalid category is rejected', async () => {
    const res = await ctx.request('/api/v1/issues', {
      method: 'POST',
      body: { ...validIssueBody, category: 'flood_damage' },
      cookie: citizenCookie,
    });
    assert.equal(res.status, 400);
    assert.equal(res.data.error.code, 'VALIDATION_ERROR');
  });

  it('invalid severity is rejected', async () => {
    const res = await ctx.request('/api/v1/issues', {
      method: 'POST',
      body: { ...validIssueBody, severity: 'critical' },
      cookie: citizenCookie,
    });
    assert.equal(res.status, 400);
  });

  it('invalid coordinates are rejected', async () => {
    const res = await ctx.request('/api/v1/issues', {
      method: 'POST',
      body: { ...validIssueBody, lat: 999, lng: 999 },
      cookie: citizenCookie,
    });
    assert.equal(res.status, 400);
  });

  it('image count limit (>3) is enforced', async () => {
    const fakeImg = {
      url: 'https://res.cloudinary.com/test/image/upload/v1/x.jpg',
      publicId: 'x1',
    };
    const res = await ctx.request('/api/v1/issues', {
      method: 'POST',
      body: { ...validIssueBody, images: [fakeImg, fakeImg, fakeImg, fakeImg] },
      cookie: citizenCookie,
    });
    assert.equal(res.status, 400);
  });

  it('invalid ward ID is rejected', async () => {
    const res = await ctx.request('/api/v1/issues', {
      method: 'POST',
      body: { ...validIssueBody, wardId: 'notanobjectid' },
      cookie: citizenCookie,
    });
    assert.equal(res.status, 400);
  });

  it('nonexistent ward ObjectId is rejected', async () => {
    const res = await ctx.request('/api/v1/issues', {
      method: 'POST',
      body: { ...validIssueBody, wardId: '000000000000000000000001' },
      cookie: citizenCookie,
    });
    assert.equal(res.status, 400);
  });

  it('ticket IDs are unique across two submissions', async () => {
    const r1 = await ctx.request('/api/v1/issues', {
      method: 'POST',
      body: { ...validIssueBody, title: 'Unique test issue one AB' },
      cookie: citizenCookie,
    });
    const r2 = await ctx.request('/api/v1/issues', {
      method: 'POST',
      body: { ...validIssueBody, title: 'Unique test issue two BC' },
      cookie: citizenCookie,
    });
    assert.equal(r1.status, 201);
    assert.equal(r2.status, 201);
    assert.notEqual(r1.data.data.issue.ticketId, r2.data.data.issue.ticketId);
  });

  it('reporter association is correct and status history is created', async () => {
    const createRes = await ctx.request('/api/v1/issues', {
      method: 'POST',
      body: { ...validIssueBody, title: 'Reporter association test xx' },
      cookie: citizenCookie,
    });
    assert.equal(createRes.status, 201);
    const issueId = createRes.data.data.issue.id;

    // History accessible by reporter
    const histRes = await ctx.request(`/api/v1/issues/${issueId}/history`, {
      cookie: citizenCookie,
    });
    assert.equal(histRes.status, 200);
    const history = histRes.data.data.history;
    assert.ok(Array.isArray(history) && history.length === 1);
    assert.equal(history[0].fromStatus, null);
    assert.equal(history[0].toStatus, 'pending');

    // Check via DB that reporterId matches
    const { Issue } = await import('../src/models/Issue.js');
    const dbIssue = await Issue.findById(issueId).lean();
    assert.equal(dbIssue.reporterId.toString(), citizenId);
  });

  it('public issue list does not expose reporter PII', async () => {
    const res = await ctx.request('/api/v1/issues');
    assert.equal(res.status, 200);
    for (const issue of res.data.data.issues) {
      assert.equal(issue.reporterId, undefined, 'reporterId must not be in public response');
    }
    assert.ok(typeof res.data.meta.total === 'number');
  });

  it('citizen can view their own reports via /issues/my/reports', async () => {
    const res = await ctx.request('/api/v1/issues/my/reports', { cookie: citizenCookie });
    assert.equal(res.status, 200);
    const issues = res.data.data.issues;
    assert.ok(Array.isArray(issues) && issues.length >= 1);
  });

  it('another citizen cannot view issue history of another reporter', async () => {
    // First create an issue as main citizen
    const createRes = await ctx.request('/api/v1/issues', {
      method: 'POST',
      body: { ...validIssueBody, title: 'Private history issue yz' },
      cookie: citizenCookie,
    });
    const issueId = createRes.data.data.issue.id;

    // Try to access history as other citizen
    const histRes = await ctx.request(`/api/v1/issues/${issueId}/history`, {
      cookie: otherCitizenCookie,
    });
    assert.equal(histRes.status, 403);
  });

  it('admin can access issue history of any reporter', async () => {
    const createRes = await ctx.request('/api/v1/issues', {
      method: 'POST',
      body: { ...validIssueBody, title: 'Admin can see history zz' },
      cookie: citizenCookie,
    });
    const issueId = createRes.data.data.issue.id;

    const histRes = await ctx.request(`/api/v1/issues/${issueId}/history`, {
      cookie: adminCookie,
    });
    assert.equal(histRes.status, 200);
  });

  it('upload signature endpoint requires auth', async () => {
    const res = await ctx.request('/api/v1/uploads/signature');
    assert.equal(res.status, 401);
  });

  it('upload signature endpoint returns 503 when Cloudinary not configured', async () => {
    const res = await ctx.request('/api/v1/uploads/signature', { cookie: citizenCookie });
    assert.equal(res.status, 503);
    assert.ok(
      res.data.error.message.includes('CLOUDINARY') ||
        res.data.error.message.includes('not configured')
    );
  });

  it('does not treat missing Cloudinary credentials as configured', () => {
    const config = parseEnv({ NODE_ENV: 'test' });

    assert.equal(config.cloudinary.isConfigured, false);
  });

  it('does not treat placeholder Cloudinary credentials as configured', () => {
    const config = parseEnv({
      NODE_ENV: 'test',
      CLOUDINARY_CLOUD_NAME: 'your_cloud_name',
      CLOUDINARY_API_KEY: 'your_api_key',
      CLOUDINARY_API_SECRET: 'your_api_secret',
    });

    assert.equal(config.cloudinary.isConfigured, false);
  });
});
