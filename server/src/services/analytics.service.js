import { Issue } from '../models/Issue.js';
import { countByField } from './aggregationPipelines.js';
import { ISSUE_CATEGORIES, ISSUE_SEVERITIES, ISSUE_STATUSES } from '../utils/constants.js';
import { getCachedAnalytics } from '../utils/analyticsCache.js';

const ANALYTICS_TIME_ZONE = 'Asia/Kolkata';
const KOLKATA_OFFSET_MS = 330 * 60 * 1000;

function chartDistribution(groups, knownLabels, seriesName = 'Complaints') {
  const counts = new Map(groups.map((group) => [group._id, group.count]));
  const labels = [...knownLabels];
  for (const group of groups) {
    if (!labels.includes(group._id)) labels.push(group._id);
  }

  return {
    labels,
    series: [{ name: seriesName, data: labels.map((label) => counts.get(label) || 0) }],
  };
}

function getKolkataMonthRange(months, now) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: ANALYTICS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === 'year').value);
  const monthIndex = Number(parts.find((part) => part.type === 'month').value) - 1;
  const firstMonth = new Date(Date.UTC(year, monthIndex - months + 1, 1));
  const start = new Date(firstMonth.getTime() - KOLKATA_OFFSET_MS);
  const labels = Array.from({ length: months }, (_value, index) =>
    new Date(Date.UTC(year, monthIndex - months + 1 + index, 1)).toISOString().slice(0, 7)
  );

  return { start, labels };
}

export function getAnalyticsSummary() {
  return getCachedAnalytics('summary', async () => {
    const [summary = {}] = await Issue.aggregate([
      { $match: { isDeleted: false } },
      {
        $group: {
          _id: null,
          totalComplaints: { $sum: 1 },
          pendingComplaints: {
            $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] },
          },
          inProgressComplaints: {
            $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] },
          },
          resolvedComplaints: {
            $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] },
          },
          averageResolutionTimeMs: {
            $avg: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$status', 'resolved'] },
                    { $eq: [{ $type: '$createdAt' }, 'date'] },
                    { $eq: [{ $type: '$resolvedAt' }, 'date'] },
                    { $gte: ['$resolvedAt', '$createdAt'] },
                  ],
                },
                { $subtract: ['$resolvedAt', '$createdAt'] },
                null,
              ],
            },
          },
        },
      },
      {
        $addFields: {
          resolutionRate: {
            $cond: [
              { $eq: ['$totalComplaints', 0] },
              0,
              {
                $round: [
                  {
                    $multiply: [{ $divide: ['$resolvedComplaints', '$totalComplaints'] }, 100],
                  },
                  2,
                ],
              },
            ],
          },
        },
      },
    ]);

    const totalComplaints = summary.totalComplaints || 0;
    const resolvedComplaints = summary.resolvedComplaints || 0;
    const averageResolutionTimeMs = summary.averageResolutionTimeMs;

    return {
      totalComplaints,
      pendingComplaints: summary.pendingComplaints || 0,
      inProgressComplaints: summary.inProgressComplaints || 0,
      resolvedComplaints,
      resolutionRate: summary.resolutionRate || 0,
      averageResolutionTimeMs: Number.isFinite(averageResolutionTimeMs)
        ? averageResolutionTimeMs
        : null,
    };
  });
}

export function getAnalyticsBreakdown() {
  return getCachedAnalytics('breakdown', async () => {
    const [breakdown = {}] = await Issue.aggregate([
      { $match: { isDeleted: false } },
      {
        $facet: {
          categories: [countByField('category')],
          severities: [countByField('severity')],
          statuses: [countByField('status')],
        },
      },
    ]);

    return {
      category: chartDistribution(breakdown.categories || [], ISSUE_CATEGORIES),
      severity: chartDistribution(breakdown.severities || [], ISSUE_SEVERITIES),
      status: chartDistribution(breakdown.statuses || [], ISSUE_STATUSES),
    };
  });
}

export function getAnalyticsWards() {
  return getCachedAnalytics('wards', async () => {
    const wards = await Issue.aggregate([
      { $match: { isDeleted: false } },
      {
        $group: {
          _id: '$wardId',
          wardName: { $first: { $ifNull: ['$wardName', 'Unassigned'] } },
          totalComplaints: { $sum: 1 },
          resolvedComplaints: {
            $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] },
          },
          pendingComplaints: {
            $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] },
          },
          inProgressComplaints: {
            $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] },
          },
        },
      },
      {
        $addFields: {
          resolutionRate: {
            $cond: [
              { $eq: ['$totalComplaints', 0] },
              0,
              {
                $round: [
                  {
                    $multiply: [{ $divide: ['$resolvedComplaints', '$totalComplaints'] }, 100],
                  },
                  2,
                ],
              },
            ],
          },
        },
      },
      { $sort: { totalComplaints: -1, wardName: 1 } },
    ]);

    return {
      wards: wards.map((ward) => ({
        wardId: ward._id ? ward._id.toString() : null,
        wardName: ward.wardName || 'Unassigned',
        totalComplaints: ward.totalComplaints,
        resolvedComplaints: ward.resolvedComplaints,
        pendingComplaints: ward.pendingComplaints,
        inProgressComplaints: ward.inProgressComplaints,
        resolutionRate: ward.resolutionRate,
      })),
    };
  });
}

export function getAnalyticsTrends(months) {
  return getCachedAnalytics(`trends:${months}`, async () => {
    const now = new Date();
    const { start, labels } = getKolkataMonthRange(months, now);
    const [trends = {}] = await Issue.aggregate([
      { $match: { isDeleted: false } },
      {
        $facet: {
          reported: [
            { $match: { createdAt: { $type: 'date', $gte: start, $lte: now } } },
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: '%Y-%m',
                    date: {
                      $dateTrunc: {
                        date: '$createdAt',
                        unit: 'month',
                        timezone: ANALYTICS_TIME_ZONE,
                      },
                    },
                    timezone: ANALYTICS_TIME_ZONE,
                  },
                },
                count: { $sum: 1 },
              },
            },
          ],
          resolved: [
            {
              $match: {
                status: 'resolved',
                createdAt: { $type: 'date' },
                resolvedAt: { $type: 'date', $gte: start, $lte: now },
                $expr: { $gte: ['$resolvedAt', '$createdAt'] },
              },
            },
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: '%Y-%m',
                    date: {
                      $dateTrunc: {
                        date: '$resolvedAt',
                        unit: 'month',
                        timezone: ANALYTICS_TIME_ZONE,
                      },
                    },
                    timezone: ANALYTICS_TIME_ZONE,
                  },
                },
                count: { $sum: 1 },
              },
            },
          ],
        },
      },
    ]);

    const reported = new Map((trends.reported || []).map((group) => [group._id, group.count]));
    const resolved = new Map((trends.resolved || []).map((group) => [group._id, group.count]));

    return {
      labels,
      series: [
        { name: 'Reported', data: labels.map((label) => reported.get(label) || 0) },
        { name: 'Resolved', data: labels.map((label) => resolved.get(label) || 0) },
      ],
    };
  });
}
