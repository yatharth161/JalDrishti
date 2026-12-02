import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { Location } from '../src/models/Location.js';

export const PILOT_WARDS = [
  {
    code: 'W-01',
    name: 'Shivajinagar Central',
    city: 'Pune',
    centroid: { type: 'Point', coordinates: [73.8478, 18.5308] },
    boundary: {
      type: 'Polygon',
      coordinates: [
        [
          [73.838, 18.522],
          [73.858, 18.522],
          [73.858, 18.54],
          [73.838, 18.54],
          [73.838, 18.522],
        ],
      ],
    },
  },
  {
    code: 'W-02',
    name: 'Kothrud',
    city: 'Pune',
    centroid: { type: 'Point', coordinates: [73.8077, 18.5074] },
    boundary: {
      type: 'Polygon',
      coordinates: [
        [
          [73.796, 18.497],
          [73.819, 18.497],
          [73.819, 18.518],
          [73.796, 18.518],
          [73.796, 18.497],
        ],
      ],
    },
  },
  {
    code: 'W-03',
    name: 'Aundh',
    city: 'Pune',
    centroid: { type: 'Point', coordinates: [73.8072, 18.558] },
  },
  {
    code: 'W-04',
    name: 'Baner',
    city: 'Pune',
    centroid: { type: 'Point', coordinates: [73.7868, 18.559] },
  },
  {
    code: 'W-05',
    name: 'Viman Nagar',
    city: 'Pune',
    centroid: { type: 'Point', coordinates: [73.9143, 18.5679] },
  },
  {
    code: 'W-06',
    name: 'Hadapsar',
    city: 'Pune',
    centroid: { type: 'Point', coordinates: [73.9372, 18.5089] },
  },
  {
    code: 'W-07',
    name: 'Kasba Peth',
    city: 'Pune',
    centroid: { type: 'Point', coordinates: [73.8576, 18.5196] },
  },
  {
    code: 'W-08',
    name: 'Swargate',
    city: 'Pune',
    centroid: { type: 'Point', coordinates: [73.8588, 18.5018] },
  },
];

/**
 * Idempotently seed pilot city wards into the locations collection.
 */
export async function seedWards() {
  let created = 0;
  let existing = 0;

  for (const ward of PILOT_WARDS) {
    const doc = {
      name: ward.name,
      code: ward.code,
      city: ward.city,
      centroid: ward.centroid,
      isActive: true,
    };
    if (ward.boundary) {
      doc.boundary = ward.boundary;
    }

    const res = await Location.updateOne(
      { code: ward.code },
      { $setOnInsert: doc },
      { upsert: true }
    );

    if (res.upsertedCount > 0) {
      created += 1;
    } else {
      existing += 1;
    }
  }

  return { total: PILOT_WARDS.length, created, existing };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  connectDB()
    .then(() => seedWards())
    .then((summary) => {
      console.log(
        `[seed:wards] Total: ${summary.total}, Created: ${summary.created}, Existing: ${summary.existing}`
      );
    })
    .catch((err) => {
      console.error('[seed:wards] Failed:', env.isProd ? err?.name || 'Error' : err.message);
      process.exitCode = 1;
    })
    .finally(() => disconnectDB());
}
