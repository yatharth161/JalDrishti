import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { createTestContext } from './helpers/testServer.js';
import { ISSUE_CATEGORIES, ISSUE_SEVERITIES, ISSUE_STATUSES } from '../src/utils/constants.js';

let ctx;
let Issue;
let Location;
let User;
let analyticsService;
let issueService;
let invalidateAnalyticsCache;
let reporter;
let admin;
let ward;
let seededIssues = [];
let sequence = 0;

const timeZone = 'Asia/Kolkata';

describe('Public analytics APIs', () => {
  before(async () => {
    ctx = await createTestContext();
    ({ Issue } = await import('../src/models/Issue.js'));
    ({ Location } = await import('../src/models/Location.js'));
    ({ User } = await import('../src/models/User.js'));
    analyticsService = await import('../src/services/analytics.service.js');
    issueService = await import('../src/services/issue.service.js');
    ({ invalidateAnalyticsCache } = await import('../src/utils/analyticsCache.js'));

    reporter = await User.create({
      name: 'Analytics Reporter',
      email: 'analytics.reporter@test.com',
      passwordHash: 'isolated-test-hash',
      role: 'citizen',
      isActive: true,
    });
    admin = await User.create({
      name: 'Analytics Admin',
      email: 'analytics.admin@test.com',
      passwordHash: 'isolated-test-hash',
      role: 'admin',
      isActive: true,
    });
    ward = await Location.create({
      name: 'Analytics Ward',
      code: 'ANALYTICS-WARD',
      city: 'Pune',
      centroid: { type: 'Point', coordinates: [73.85, 18.52] },
      isActive: true,
    });
  });

  beforeEach(() => {
    invalidateAnalyticsCache();
  });

  after(async () => {
    await ctx.cleanup();
  });

  async function createIssue(overrides = {}) {
    sequence += 1;
    return Issue.create({
      ticketId: `JD-ANALYTICS-${String(sequence).padStart(4, '0')}`,
      title: `Analytics fixture complaint ${sequence}`,
      category: 'leakage',
      severity: 'medium',
      status: 'pending',
      description: 'A complaint fixture for isolated analytics API tests.',
      location: { type: 'Point', coordinates: [73.85, 18.52] },
      reporterId: reporter._id,
      createdAt: new Date(),
      ...overrides,
    });
  }

  function getIstMonthKey(date) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(date);
    const year = parts.find((part) => part.type === 'year').value;
    const month = parts.find((part) => part.type === 'month').value;
    return `${year}-${month}`;
  }

  function getIstCurrentMonthStart(date) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(date);
    const year = Number(parts.find((part) => part.type === 'year').value);
    const monthIndex = Number(parts.find((part) => part.type === 'month').value) - 1;
    return new Date(Date.UTC(year, monthIndex, 1) - 330 * 60 * 1000);
  }

  it('serves all four endpoints publicly and returns valid empty values', async () => {
    const [summary, breakdown, wards, trends] = await Promise.all([
      ctx.request('/api/v1/analytics/summary'),
      ctx.request('/api/v1/analytics/breakdown'),
      ctx.request('/api/v1/analytics/wards'),
      ctx.request('/api/v1/analytics/trends'),
    ]);

    for (const response of [summary, breakdown, wards, trends]) {
      assert.equal(response.status, 200, JSON.stringify(response.data));
      assert.equal(response.data.success, true);
    }

    assert.deepEqual(summary.data.data, {
      totalComplaints: 0,
      pendingComplaints: 0,
      inProgressComplaints: 0,
      resolvedComplaints: 0,
      resolutionRate: 0,
      averageResolutionTimeMs: null,
    });
    assert.deepEqual(breakdown.data.data.category.labels, ISSUE_CATEGORIES);
    assert.deepEqual(breakdown.data.data.severity.labels, ISSUE_SEVERITIES);
    assert.deepEqual(breakdown.data.data.status.labels, ISSUE_STATUSES);
    assert.ok(
      [
        breakdown.data.data.category,
        breakdown.data.data.severity,
        breakdown.data.data.status,
      ].every((chart) => chart.series[0].data.every((count) => count === 0))
    );
    assert.deepEqual(wards.data.data.wards, []);
    assert.equal(trends.data.data.labels.length, 6);
    assert.deepEqual(
      trends.data.data.series.map((series) => series.name),
      ['Reported', 'Resolved']
    );
    assert.ok(trends.data.data.series.every((series) => series.data.every((count) => count === 0)));
  });

  it('aggregates summary, breakdown, ward counts, and Asia/Kolkata monthly trends', async () => {
    const now = new Date();
    const currentMonthStart = getIstCurrentMonthStart(now);
    const fixtures = [
      await createIssue({
        category: 'leakage',
        severity: 'low',
        status: 'pending',
        wardId: ward._id,
        wardName: ward.name,
        createdAt: currentMonthStart,
      }),
      await createIssue({
        category: 'shortage',
        severity: 'medium',
        status: 'in_progress',
        wardName: 'Unassigned',
        createdAt: new Date(currentMonthStart.getTime() - 1),
      }),
      await createIssue({
        category: 'contamination',
        severity: 'high',
        status: 'resolved',
        wardId: ward._id,
        wardName: ward.name,
        createdAt: new Date(currentMonthStart.getTime() - 24 * 60 * 60 * 1000),
        resolvedAt: currentMonthStart,
      }),
      await createIssue({
        category: 'flooding',
        severity: 'low',
        status: 'resolved',
        wardName: 'Unassigned',
        createdAt: new Date(now.getTime() - 24 * 60 * 60 * 1000),
        resolvedAt: new Date(now.getTime() - 48 * 60 * 60 * 1000),
      }),
      await createIssue({
        category: 'leakage',
        severity: 'medium',
        status: 'resolved',
        wardId: ward._id,
        wardName: ward.name,
        createdAt: new Date(now.getTime() - 36 * 60 * 60 * 1000),
        resolvedAt: new Date(now.getTime() - 12 * 60 * 60 * 1000),
      }),
      await createIssue({
        status: 'pending',
        isDeleted: true,
      }),
    ];
    seededIssues = fixtures.filter((issue) => !issue.isDeleted);

    const [summary, breakdown, wards, trends] = await Promise.all([
      ctx.request('/api/v1/analytics/summary'),
      ctx.request('/api/v1/analytics/breakdown'),
      ctx.request('/api/v1/analytics/wards'),
      ctx.request('/api/v1/analytics/trends?months=6'),
    ]);

    assert.deepEqual(summary.data.data, {
      totalComplaints: 5,
      pendingComplaints: 1,
      inProgressComplaints: 1,
      resolvedComplaints: 3,
      resolutionRate: 60,
      averageResolutionTimeMs: 24 * 60 * 60 * 1000,
    });

    assert.deepEqual(breakdown.data.data.category.series[0].data, [2, 1, 1, 1]);
    assert.deepEqual(breakdown.data.data.severity.series[0].data, [2, 2, 1]);
    assert.deepEqual(breakdown.data.data.status.series[0].data, [1, 1, 3]);

    const wardCounts = new Map(
      wards.data.data.wards.map((item) => [item.wardId || 'unassigned', item])
    );
    const assigned = wardCounts.get(ward._id.toString());
    const unassigned = wardCounts.get('unassigned');
    assert.deepEqual(
      {
        total: assigned.totalComplaints,
        resolved: assigned.resolvedComplaints,
        pending: assigned.pendingComplaints,
        inProgress: assigned.inProgressComplaints,
        rate: assigned.resolutionRate,
      },
      { total: 3, resolved: 2, pending: 1, inProgress: 0, rate: 66.67 }
    );
    assert.deepEqual(
      {
        total: unassigned.totalComplaints,
        resolved: unassigned.resolvedComplaints,
        pending: unassigned.pendingComplaints,
        inProgress: unassigned.inProgressComplaints,
        rate: unassigned.resolutionRate,
      },
      { total: 2, resolved: 1, pending: 0, inProgress: 1, rate: 50 }
    );

    const trend = trends.data.data;
    assert.equal(trend.labels.length, 6);
    assert.ok(trend.labels.includes(getIstMonthKey(currentMonthStart)));
    assert.ok(trend.labels.includes(getIstMonthKey(new Date(currentMonthStart.getTime() - 1))));
    assert.deepEqual(
      trend.series[0].data,
      trend.labels.map(
        (label) => seededIssues.filter((issue) => getIstMonthKey(issue.createdAt) === label).length
      )
    );
    assert.deepEqual(
      trend.series[1].data,
      trend.labels.map(
        (label) =>
          seededIssues.filter(
            (issue) =>
              issue.status === 'resolved' &&
              issue.resolvedAt >= issue.createdAt &&
              getIstMonthKey(issue.resolvedAt) === label
          ).length
      )
    );
    assert.ok(trend.series.some((series) => series.data.includes(0)));
  });

  it('validates months and returns up to 24 trend buckets', async () => {
    for (const months of ['0', '25', '1.5', 'invalid']) {
      const response = await ctx.request(`/api/v1/analytics/trends?months=${months}`);
      assert.equal(response.status, 400);
    }

    const response = await ctx.request('/api/v1/analytics/trends?months=24');
    assert.equal(response.status, 200);
    assert.equal(response.data.data.labels.length, 24);
  });

  it('caches responses by endpoint parameters and invalidates after service mutations', async () => {
    const beforeMutation = await ctx.request('/api/v1/analytics/summary');
    const bypassedMutation = await createIssue({ category: 'shortage' });
    const cachedResponse = await ctx.request('/api/v1/analytics/summary');
    assert.deepEqual(cachedResponse.data.data, beforeMutation.data.data);

    const oneMonth = await ctx.request('/api/v1/analytics/trends?months=1');
    const twoMonths = await ctx.request('/api/v1/analytics/trends?months=2');
    assert.equal(oneMonth.data.data.labels.length, 1);
    assert.equal(twoMonths.data.data.labels.length, 2);

    await issueService.updateAdminIssueStatus(
      bypassedMutation._id.toString(),
      admin._id.toString(),
      {
        status: 'in_progress',
      }
    );
    const afterStatusChange = await ctx.request('/api/v1/analytics/summary');
    assert.equal(
      afterStatusChange.data.data.inProgressComplaints,
      beforeMutation.data.data.inProgressComplaints + 1
    );
    assert.equal(
      afterStatusChange.data.data.totalComplaints,
      beforeMutation.data.data.totalComplaints + 1
    );

    await issueService.createIssue(
      {
        title: 'Complaint created through service',
        category: 'leakage',
        severity: 'low',
        description: 'Creation service cache invalidation fixture.',
        lat: 18.52,
        lng: 73.85,
        wardId: ward._id.toString(),
        images: [],
      },
      reporter._id.toString()
    );
    const afterCreation = await ctx.request('/api/v1/analytics/summary');
    assert.equal(
      afterCreation.data.data.totalComplaints,
      afterStatusChange.data.data.totalComplaints + 1
    );
  });
});
