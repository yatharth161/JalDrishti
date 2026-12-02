import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { after, before, describe, it } from 'node:test';
import { createTestContext } from './helpers/testServer.js';

let ctx;
let Issue;
let StatusHistory;
let admin;
let citizen;
let adminCookie;
let citizenCookie;
let sequence = 0;

describe('Admin complaint management APIs', () => {
  before(async () => {
    ctx = await createTestContext();
    ({ Issue } = await import('../src/models/Issue.js'));
    ({ StatusHistory } = await import('../src/models/StatusHistory.js'));
    const { User } = await import('../src/models/User.js');

    citizen = await User.create({
      name: 'Complaint Citizen',
      email: 'complaint.citizen@test.com',
      passwordHash: await bcrypt.hash('CitizenPassword123!', 12),
      role: 'citizen',
      isActive: true,
    });
    admin = await User.create({
      name: 'Complaint Admin',
      email: 'complaint.admin@test.com',
      passwordHash: await bcrypt.hash('AdminPassword123!', 12),
      role: 'admin',
      isActive: true,
    });

    const citizenLogin = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'complaint.citizen@test.com', password: 'CitizenPassword123!' },
    });
    const adminLogin = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'complaint.admin@test.com', password: 'AdminPassword123!' },
    });
    citizenCookie = ctx.extractTokenCookie(citizenLogin.setCookies);
    adminCookie = ctx.extractTokenCookie(adminLogin.setCookies);
  });

  after(async () => {
    await ctx.cleanup();
  });

  async function createIssue(overrides = {}) {
    sequence += 1;
    return Issue.create({
      ticketId: `JD-261201-AM${String(sequence).padStart(4, '0')}`,
      title: `Admin fixture complaint ${sequence}`,
      category: 'leakage',
      severity: 'high',
      status: 'pending',
      description: 'A water complaint created for isolated admin API tests.',
      location: { type: 'Point', coordinates: [73.85, 18.52] },
      reporterId: citizen._id,
      ...overrides,
    });
  }

  it('allows admins to list, filter, search, and paginate complaints', async () => {
    const wardA = new mongoose.Types.ObjectId();
    const wardB = new mongoose.Types.ObjectId();
    const first = await createIssue({
      wardId: wardA,
      ticketId: 'JD-ADMIN-LIST-01',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    await createIssue({
      wardId: wardB,
      category: 'shortage',
      status: 'pending',
      createdAt: new Date('2026-01-02T00:00:00.000Z'),
    });
    const newest = await createIssue({
      wardId: wardA,
      status: 'in_progress',
      createdAt: new Date('2026-01-03T00:00:00.000Z'),
    });

    const page = await ctx.request('/api/v1/admin/issues?q=Admin%20fixture&limit=1&page=1', {
      cookie: adminCookie,
    });
    assert.equal(page.status, 200);
    assert.equal(page.data.meta.total, 3);
    assert.equal(page.data.meta.page, 1);
    assert.equal(page.data.meta.limit, 1);
    assert.equal(page.data.meta.totalPages, 3);
    assert.equal(page.data.data.issues.length, 1);
    assert.equal(page.data.data.issues[0].id, newest._id.toString());

    const filtered = await ctx.request(
      `/api/v1/admin/issues?status=pending&ward=${wardA}&category=leakage&q=JD-ADMIN-LIST-01`,
      { cookie: adminCookie }
    );
    assert.equal(filtered.status, 200);
    assert.equal(filtered.data.meta.total, 1);
    assert.equal(filtered.data.data.issues[0].id, first._id.toString());

    const titleSearch = await ctx.request('/api/v1/admin/issues?q=fixture%20complaint%202', {
      cookie: adminCookie,
    });
    assert.equal(titleSearch.status, 200);
    assert.equal(titleSearch.data.meta.total, 1);
  });

  it('returns issue details, reporter data, images, and status history to admins', async () => {
    const issue = await createIssue({
      images: [
        {
          url: 'https://res.cloudinary.com/test-cloud/image/upload/v1/jaldrishti/issues/test.jpg',
          publicId: 'jaldrishti/issues/test',
          width: 640,
          height: 480,
        },
      ],
    });
    await StatusHistory.create({
      issueId: issue._id,
      fromStatus: null,
      toStatus: 'pending',
      changedBy: citizen._id,
      note: 'Issue created',
    });

    const response = await ctx.request(`/api/v1/admin/issues/${issue._id}`, {
      cookie: adminCookie,
    });
    assert.equal(response.status, 200);
    assert.equal(response.data.data.issue.reporter.id, citizen._id.toString());
    assert.equal(response.data.data.issue.reporter.email, citizen.email);
    assert.equal(response.data.data.issue.reporter.passwordHash, undefined);
    assert.equal(response.data.data.issue.images.length, 1);
    assert.equal(response.data.data.history[0].toStatus, 'pending');
    assert.equal(response.data.data.history[0].changedBy.email, citizen.email);
    assert.equal(response.data.data.history[0].changedBy.passwordHash, undefined);
  });

  it('lets admins transition status and records the actor and timestamp', async () => {
    const issue = await createIssue();
    const response = await ctx.request(`/api/v1/admin/issues/${issue._id}/status`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'in_progress', note: 'Field team assigned' },
    });

    assert.equal(response.status, 200);
    assert.equal(response.data.data.issue.status, 'in_progress');

    const history = await StatusHistory.find({ issueId: issue._id }).lean();
    assert.equal(history.length, 1);
    assert.equal(history[0].fromStatus, 'pending');
    assert.equal(history[0].toStatus, 'in_progress');
    assert.equal(history[0].changedBy.toString(), admin._id.toString());
    assert.ok(history[0].createdAt instanceof Date);
  });

  it('rejects invalid status, invalid IDs, missing issues, and forbidden transitions', async () => {
    const issue = await createIssue();

    const invalidStatus = await ctx.request(`/api/v1/admin/issues/${issue._id}/status`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'closed' },
    });
    assert.equal(invalidStatus.status, 400);

    const invalidId = await ctx.request('/api/v1/admin/issues/not-an-id', {
      cookie: adminCookie,
    });
    assert.equal(invalidId.status, 400);

    const invalidStatusId = await ctx.request('/api/v1/admin/issues/not-an-id/status', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'in_progress' },
    });
    assert.equal(invalidStatusId.status, 400);

    const missing = await ctx.request('/api/v1/admin/issues/000000000000000000000001', {
      cookie: adminCookie,
    });
    assert.equal(missing.status, 404);
    const missingStatus = await ctx.request(
      '/api/v1/admin/issues/000000000000000000000001/status',
      {
        method: 'PATCH',
        cookie: adminCookie,
        body: { status: 'in_progress' },
      }
    );
    assert.equal(missingStatus.status, 404);

    const invalidTransition = await ctx.request(`/api/v1/admin/issues/${issue._id}/status`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'resolved', note: 'Resolved directly' },
    });
    assert.equal(invalidTransition.status, 422);
    assert.equal(await StatusHistory.countDocuments({ issueId: issue._id }), 0);
    assert.equal((await Issue.findById(issue._id)).status, 'pending');
  });

  it('rolls back a status change if history persistence fails on standalone MongoDB', async () => {
    const issue = await createIssue();
    const originalCreate = StatusHistory.create;
    StatusHistory.create = async () => {
      throw new Error('test history write failure');
    };

    let response;
    try {
      response = await ctx.request(`/api/v1/admin/issues/${issue._id}/status`, {
        method: 'PATCH',
        cookie: adminCookie,
        body: { status: 'in_progress', note: 'Field team assigned' },
      });
    } finally {
      StatusHistory.create = originalCreate;
    }

    assert.equal(response.status, 500);
    assert.equal((await Issue.findById(issue._id)).status, 'pending');
    assert.equal(await StatusHistory.countDocuments({ issueId: issue._id }), 0);
  });

  it('blocks citizens from every admin complaint endpoint', async () => {
    const issue = await createIssue();
    const list = await ctx.request('/api/v1/admin/issues', { cookie: citizenCookie });
    const detail = await ctx.request(`/api/v1/admin/issues/${issue._id}`, {
      cookie: citizenCookie,
    });
    const status = await ctx.request(`/api/v1/admin/issues/${issue._id}/status`, {
      method: 'PATCH',
      cookie: citizenCookie,
      body: { status: 'in_progress' },
    });

    assert.equal(list.status, 403);
    assert.equal(detail.status, 403);
    assert.equal(status.status, 403);
  });
});
