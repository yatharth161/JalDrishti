import { Issue } from '../models/Issue.js';
import { User } from '../models/User.js';
import { countByField } from './aggregationPipelines.js';
import { ISSUE_CATEGORIES, ISSUE_STATUSES, ROLES } from '../utils/constants.js';

const RECENT_COMPLAINT_LIMIT = 10;
const TREND_MONTH_COUNT = 6;
const AGING_THRESHOLD_DAYS = 7;

function getUtcMonthKey(date) {
  return date.toISOString().slice(0, 7);
}

function completeGroups(knownValues, groups, keyName) {
  const counts = new Map(groups.map((group) => [group._id, group.count]));
  const result = knownValues.map((value) => ({
    [keyName]: value,
    count: counts.get(value) || 0,
  }));
  const known = new Set(knownValues);

  for (const group of groups) {
    if (!known.has(group._id)) {
      result.push({ [keyName]: group._id, count: group.count });
    }
  }

  return result;
}

export async function getAdminDashboardOverview() {
  const now = new Date();
  const startOfToday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const trendStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - TREND_MONTH_COUNT + 1, 1)
  );
  const agingCutoff = new Date(now.getTime() - AGING_THRESHOLD_DAYS * 24 * 60 * 60 * 1000);

  const [[aggregation = {}], totalRegisteredCitizens] = await Promise.all([
    Issue.aggregate([
      { $match: { isDeleted: false } },
      {
        $facet: {
          total: [{ $count: 'count' }],
          byStatus: [countByField('status')],
          receivedToday: [
            { $match: { createdAt: { $gte: startOfToday, $lte: now } } },
            { $count: 'count' },
          ],
          receivedThisMonth: [
            { $match: { createdAt: { $gte: startOfMonth, $lte: now } } },
            { $count: 'count' },
          ],
          byCategory: [countByField('category')],
          byWard: [
            {
              $group: {
                _id: '$wardId',
                wardName: { $first: { $ifNull: ['$wardName', 'Unassigned'] } },
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1, wardName: 1 } },
          ],
          monthlyTrends: [
            { $match: { createdAt: { $gte: trendStart, $lte: now } } },
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: '%Y-%m',
                    date: '$createdAt',
                    timezone: 'UTC',
                  },
                },
                count: { $sum: 1 },
              },
            },
          ],
          aging: [
            {
              $match: {
                status: { $in: ['pending', 'in_progress'] },
                createdAt: { $lt: agingCutoff },
              },
            },
            { $count: 'count' },
          ],
          recentComplaints: [
            { $sort: { createdAt: -1, _id: -1 } },
            { $limit: RECENT_COMPLAINT_LIMIT },
            {
              $project: {
                _id: 0,
                id: { $toString: '$_id' },
                ticketId: 1,
                title: 1,
                category: 1,
                status: 1,
                wardId: 1,
                wardName: 1,
                createdAt: 1,
              },
            },
          ],
        },
      },
    ]),
    User.countDocuments({ role: ROLES.CITIZEN }),
  ]);

  const trendCounts = new Map(
    (aggregation.monthlyTrends || []).map((group) => [group._id, group.count])
  );
  const monthlyTrends = [];
  for (let offset = TREND_MONTH_COUNT - 1; offset >= 0; offset -= 1) {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const monthKey = getUtcMonthKey(month);
    monthlyTrends.push({ month: monthKey, count: trendCounts.get(monthKey) || 0 });
  }

  const wardGroups = aggregation.byWard || [];
  return {
    totalComplaints: aggregation.total?.[0]?.count || 0,
    complaintsByStatus: completeGroups(ISSUE_STATUSES, aggregation.byStatus || [], 'status'),
    complaintsReceivedToday: aggregation.receivedToday?.[0]?.count || 0,
    complaintsReceivedThisMonth: aggregation.receivedThisMonth?.[0]?.count || 0,
    totalRegisteredCitizens,
    complaintsByCategory: completeGroups(
      ISSUE_CATEGORIES,
      aggregation.byCategory || [],
      'category'
    ),
    complaintsByWard: wardGroups.map((group) => ({
      wardId: group._id ? group._id.toString() : null,
      wardName: group.wardName || 'Unassigned',
      count: group.count,
    })),
    monthlyTrends,
    agingComplaintsOver7Days: aggregation.aging?.[0]?.count || 0,
    recentComplaints: aggregation.recentComplaints || [],
  };
}
