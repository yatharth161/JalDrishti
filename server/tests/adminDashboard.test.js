import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import { after, before, describe, it } from 'node:test';
import { createTestContext } from './helpers/testServer.js';
import { ISSUE_CATEGORIES, ISSUE_STATUSES } from '../src/utils/constants.js';

let ctx;
let Issue;
let Location;
let User;
let adminCookie;

describe('Admin dashboard overview API', () => {
  before(async () => {
    ctx = await createTestContext();
    ({ Issue } = await import('../src/models/Issue.js'));
    ({ Location } = await import('../src/models/Location.js'));
    ({ User } = await import('../src/models/User.js'));

    await User.create({
      name: 'Dashboard Admin',
      email: 'dashboard.admin@test.com',
      passwordHash: await bcrypt.hash('DashboardAdmin123!', 12),
      role: 'admin',
      isActive: true,
    });
    const login = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'dashboard.admin@test.com', password: 'DashboardAdmin123!' },
    });
    adminCookie = ctx.extractTokenCookie(login.setCookies);
  });

  after(async () => {
    await ctx.cleanup();
  });

  it('returns zero counts and empty data lists for an empty database', async () => {
    const response = await ctx.request('/api/v1/admin/dashboard/overview', {
      cookie: adminCookie,
    });

    assert.equal(response.status, 200);
    const overview = response.data.data;
    assert.equal(overview.totalComplaints, 0);
    assert.equal(overview.complaintsReceivedToday, 0);
    assert.equal(overview.complaintsReceivedThisMonth, 0);
    assert.equal(overview.totalRegisteredCitizens, 0);
    assert.equal(overview.agingComplaintsOver7Days, 0);
    assert.deepEqual(
      overview.complaintsByStatus,
      ISSUE_STATUSES.map((status) => ({ status, count: 0 }))
    );
    assert.deepEqual(
      overview.complaintsByCategory,
      ISSUE_CATEGORIES.map((category) => ({ category, count: 0 }))
    );
    assert.deepEqual(overview.complaintsByWard, []);
    assert.deepEqual(overview.recentComplaints, []);
    assert.equal(overview.monthlyTrends.length, 6);
    assert.ok(overview.monthlyTrends.every((month) => month.count === 0));
  });

  it('blocks citizens from the dashboard endpoint', async () => {
    await User.create({
      name: 'Dashboard Citizen',
      email: 'dashboard.citizen@test.com',
      passwordHash: await bcrypt.hash('DashboardCitizen123!', 12),
      role: 'citizen',
      isActive: true,
    });
    const login = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'dashboard.citizen@test.com', password: 'DashboardCitizen123!' },
    });

    const response = await ctx.request('/api/v1/admin/dashboard/overview', {
      cookie: ctx.extractTokenCookie(login.setCookies),
    });
    assert.equal(response.status, 403);
  });

  it('returns accurate dashboard counts, UTC date ranges, trends, and ten recent complaints', async () => {
    const citizens = await User.create([
      {
        name: 'Dashboard Citizen Two',
        email: 'dashboard.citizen.two@test.com',
        passwordHash: await bcrypt.hash('DashboardCitizen123!', 12),
        role: 'citizen',
        isActive: true,
      },
      {
        name: 'Dashboard Citizen Three',
        email: 'dashboard.citizen.three@test.com',
        passwordHash: await bcrypt.hash('DashboardCitizen123!', 12),
        role: 'citizen',
        isActive: true,
      },
    ]);
    const [wardA, wardB] = await Location.create([
      {
        name: 'Dashboard Ward A',
        code: 'DASH-A',
        city: 'Pune',
        centroid: { type: 'Point', coordinates: [73.85, 18.52] },
      },
      {
        name: 'Dashboard Ward B',
        code: 'DASH-B',
        city: 'Pune',
        centroid: { type: 'Point', coordinates: [73.86, 18.53] },
      },
    ]);

    const now = new Date();
    const fixtures = [];
    for (let index = 0; index < 12; index += 1) {
      fixtures.push(
        await Issue.create({
          ticketId: `JD-DASH-${String(index).padStart(3, '0')}`,
          title: `Dashboard fixture complaint ${index}`,
          category: ISSUE_CATEGORIES[index % ISSUE_CATEGORIES.length],
          severity: 'medium',
          status: ISSUE_STATUSES[index % ISSUE_STATUSES.length],
          description: 'A dashboard issue fixture for isolated API tests.',
          location: { type: 'Point', coordinates: [73.85, 18.52] },
          wardId: index % 3 === 0 ? wardA._id : index % 3 === 1 ? wardB._id : null,
          wardName: index % 3 === 0 ? wardA.name : index % 3 === 1 ? wardB.name : 'Unassigned',
          reporterId: citizens[index % citizens.length]._id,
          createdAt: new Date(now.getTime() - (index + 1) * 60 * 1000),
        })
      );
    }

    fixtures.push(
      await Issue.create({
        ticketId: 'JD-DASH-OLD',
        title: 'Dashboard older unresolved complaint',
        category: 'flooding',
        severity: 'high',
        status: 'pending',
        description: 'An older complaint to verify dashboard aging statistics.',
        location: { type: 'Point', coordinates: [73.85, 18.52] },
        wardName: 'Unassigned',
        reporterId: citizens[0]._id,
        createdAt: new Date(now.getTime() - 8 * 24 * 60 * 60 * 1000),
      })
    );

    assert.equal(await Issue.countDocuments({ isDeleted: false }), fixtures.length);
    const responseTime = new Date();
    const response = await ctx.request('/api/v1/admin/dashboard/overview', {
      cookie: adminCookie,
    });
    assert.equal(response.status, 200);
    const overview = response.data.data;
    assert.equal(overview.totalComplaints, fixtures.length);
    assert.equal(overview.totalRegisteredCitizens, 3);

    const expectedStatuses = ISSUE_STATUSES.map((status) => ({
      status,
      count: fixtures.filter((issue) => issue.status === status).length,
    }));
    assert.deepEqual(overview.complaintsByStatus, expectedStatuses);

    const expectedCategories = ISSUE_CATEGORIES.map((category) => ({
      category,
      count: fixtures.filter((issue) => issue.category === category).length,
    }));
    assert.deepEqual(overview.complaintsByCategory, expectedCategories);

    const startOfToday = new Date(
      Date.UTC(responseTime.getUTCFullYear(), responseTime.getUTCMonth(), responseTime.getUTCDate())
    );
    const startOfMonth = new Date(
      Date.UTC(responseTime.getUTCFullYear(), responseTime.getUTCMonth(), 1)
    );
    assert.equal(
      overview.complaintsReceivedToday,
      fixtures.filter((issue) => issue.createdAt >= startOfToday && issue.createdAt <= responseTime)
        .length
    );
    assert.equal(
      overview.complaintsReceivedThisMonth,
      fixtures.filter((issue) => issue.createdAt >= startOfMonth && issue.createdAt <= responseTime)
        .length
    );

    const expectedWardCounts = new Map();
    for (const issue of fixtures) {
      const wardKey = issue.wardId?.toString() || '';
      expectedWardCounts.set(wardKey, (expectedWardCounts.get(wardKey) || 0) + 1);
    }
    assert.deepEqual(
      overview.complaintsByWard.map(({ wardId, count }) => [wardId || '', count]).sort(),
      [...expectedWardCounts.entries()].sort()
    );

    const recentIds = [...fixtures]
      .sort((left, right) => right.createdAt - left.createdAt)
      .slice(0, 10)
      .map((issue) => issue._id.toString());
    assert.equal(overview.recentComplaints.length, 10);
    assert.deepEqual(
      overview.recentComplaints.map((issue) => issue.id),
      recentIds
    );
    assert.equal(overview.agingComplaintsOver7Days, 1);

    const trendStart = new Date(
      Date.UTC(responseTime.getUTCFullYear(), responseTime.getUTCMonth() - 5, 1)
    );
    const trendCounts = new Map();
    for (const issue of fixtures) {
      if (issue.createdAt < trendStart || issue.createdAt > responseTime) continue;
      const month = issue.createdAt.toISOString().slice(0, 7);
      trendCounts.set(month, (trendCounts.get(month) || 0) + 1);
    }
    const expectedTrends = [];
    for (let offset = 5; offset >= 0; offset -= 1) {
      const month = new Date(
        Date.UTC(responseTime.getUTCFullYear(), responseTime.getUTCMonth() - offset, 1)
      )
        .toISOString()
        .slice(0, 7);
      expectedTrends.push({ month, count: trendCounts.get(month) || 0 });
    }
    assert.deepEqual(overview.monthlyTrends, expectedTrends);
  });
});
