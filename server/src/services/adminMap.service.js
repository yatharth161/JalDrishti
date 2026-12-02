import mongoose from 'mongoose';
import { Issue } from '../models/Issue.js';

const MAP_RESULT_LIMIT = 500;
const NEARBY_RESULT_LIMIT = 100;

function validCoordinatesFilter() {
  return {
    'location.type': 'Point',
    'location.coordinates': { $type: 'array', $size: 2 },
    'location.coordinates.0': { $type: 'number', $gte: -180, $lte: 180 },
    'location.coordinates.1': { $type: 'number', $gte: -90, $lte: 90 },
  };
}

function getDateFilter({ startDate, endDate }) {
  const createdAt = {};

  if (startDate) createdAt.$gte = new Date(startDate);
  if (endDate) {
    const parsedEndDate = new Date(endDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      createdAt.$lt = new Date(parsedEndDate.getTime() + 24 * 60 * 60 * 1000);
    } else {
      createdAt.$lte = parsedEndDate;
    }
  }

  return Object.keys(createdAt).length > 0 ? { createdAt } : {};
}

function toMapMarker(issue, distanceMeters) {
  const coordinates = issue.location?.coordinates;
  if (
    issue.location?.type !== 'Point' ||
    !Array.isArray(coordinates) ||
    coordinates.length !== 2 ||
    !coordinates.every(Number.isFinite) ||
    coordinates[0] < -180 ||
    coordinates[0] > 180 ||
    coordinates[1] < -90 ||
    coordinates[1] > 90
  ) {
    return null;
  }

  return {
    id: issue._id.toString(),
    ticketId: issue.ticketId,
    title: issue.title,
    category: issue.category,
    status: issue.status,
    latitude: coordinates[1],
    longitude: coordinates[0],
    wardId: issue.wardId ? issue.wardId.toString() : null,
    wardName: issue.wardName || 'Unassigned',
    createdAt: issue.createdAt,
    ...(distanceMeters === undefined
      ? {}
      : { distanceKm: Number((distanceMeters / 1000).toFixed(3)) }),
  };
}

export async function listAdminMapIssues({ status, category, ward, startDate, endDate, limit }) {
  const filter = {
    isDeleted: false,
    ...validCoordinatesFilter(),
    ...getDateFilter({ startDate, endDate }),
  };

  if (status) filter.status = status;
  if (category) filter.category = category;
  if (ward) filter.wardId = new mongoose.Types.ObjectId(ward);

  const issues = await Issue.find(filter)
    .select('ticketId title category status location wardId wardName createdAt')
    .sort({ createdAt: -1, _id: -1 })
    .limit(Math.min(limit, MAP_RESULT_LIMIT))
    .lean();
  const markers = issues.map((issue) => toMapMarker(issue)).filter(Boolean);

  return {
    issues: markers,
    meta: { limit: Math.min(limit, MAP_RESULT_LIMIT), returned: markers.length },
  };
}

export async function findNearbyAdminIssues({ lat, lng, radius }) {
  const issues = await Issue.aggregate([
    {
      $geoNear: {
        near: { type: 'Point', coordinates: [lng, lat] },
        key: 'location',
        distanceField: 'distanceMeters',
        maxDistance: radius * 1000,
        spherical: true,
        query: {
          isDeleted: false,
          ...validCoordinatesFilter(),
        },
      },
    },
    { $limit: NEARBY_RESULT_LIMIT },
    {
      $project: {
        ticketId: 1,
        title: 1,
        category: 1,
        status: 1,
        location: 1,
        wardId: 1,
        wardName: 1,
        createdAt: 1,
        distanceMeters: 1,
      },
    },
  ]);
  const markers = issues.map((issue) => toMapMarker(issue, issue.distanceMeters)).filter(Boolean);

  return {
    issues: markers,
    meta: { radiusKm: radius, limit: NEARBY_RESULT_LIMIT, returned: markers.length },
  };
}
