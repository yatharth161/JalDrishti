import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { after, before, describe, it } from 'node:test';
import { createTestContext } from './helpers/testServer.js';

let ctx;
let Issue;
let Location;
let User;
let adminCookie;
let citizenCookie;
let wardA;
let wardB;
let fixtures;

describe('Admin live complaint map APIs', () => {
  before(async () => {
    ctx = await createTestContext();
    ({ Issue } = await import('../src/models/Issue.js'));
    ({ Location } = await import('../src/models/Location.js'));
    ({ User } = await import('../src/models/User.js'));

    const admin = await User.create({
      name: 'Map Admin',
      email: 'map.admin@test.com',
      passwordHash: await bcrypt.hash('MapAdminPassword123!', 12),
      role: 'admin',
      isActive: true,
    });
    const citizen = await User.create({
      name: 'Map Citizen',
      email: 'map.citizen@test.com',
      passwordHash: await bcrypt.hash('MapCitizenPassword123!', 12),
      role: 'citizen',
      isActive: true,
    });
    const [adminLogin, citizenLogin] = await Promise.all([
      ctx.request('/api/v1/auth/login', {
        method: 'POST',
        body: { email: admin.email, password: 'MapAdminPassword123!' },
      }),
      ctx.request('/api/v1/auth/login', {
        method: 'POST',
        body: { email: citizen.email, password: 'MapCitizenPassword123!' },
      }),
    ]);
    adminCookie = ctx.extractTokenCookie(adminLogin.setCookies);
    citizenCookie = ctx.extractTokenCookie(citizenLogin.setCookies);

    [wardA, wardB] = await Location.create([
      {
        name: 'Map Ward A',
        code: 'MAP-A',
        city: 'Pune',
        centroid: { type: 'Point', coordinates: [73.85, 18.52] },
      },
      {
        name: 'Map Ward B',
        code: 'MAP-B',
        city: 'Pune',
        centroid: { type: 'Point', coordinates: [73.86, 18.53] },
      },
    ]);
    fixtures = [
      await createIssue({
        ticketId: 'JD-MAP-A',
        title: 'Map fixture leakage A',
        category: 'leakage',
        status: 'pending',
        coordinates: [73.85, 18.52],
        wardId: wardA._id,
        wardName: wardA.name,
        createdAt: new Date('2026-01-15T12:00:00.000Z'),
      }),
      await createIssue({
        ticketId: 'JD-MAP-B',
        title: 'Map fixture shortage B',
        category: 'shortage',
        status: 'resolved',
        coordinates: [73.851, 18.521],
        wardId: wardB._id,
        wardName: wardB.name,
        createdAt: new Date('2026-01-15T23:59:00.000Z'),
      }),
      await createIssue({
        ticketId: 'JD-MAP-C',
        title: 'Map fixture leakage C',
        category: 'leakage',
        status: 'in_progress',
        coordinates: [73.87, 18.54],
        wardId: wardA._id,
        wardName: wardA.name,
        createdAt: new Date('2026-02-01T00:00:00.000Z'),
      }),
    ];

    const missingCoordinates = fixtures[0].toObject();
    missingCoordinates._id = new mongoose.Types.ObjectId();
    missingCoordinates.ticketId = 'JD-MAP-MISSING';
    delete missingCoordinates.location;
    await Issue.collection.insertOne(missingCoordinates);
  });

  after(async () => {
    await ctx.cleanup();
  });

  async function createIssue({
    ticketId,
    title,
    category,
    status,
    coordinates,
    wardId = null,
    wardName = 'Unassigned',
    createdAt,
  }) {
    return Issue.create({
      ticketId,
      title,
      category,
      severity: 'medium',
      status,
      description: 'A complaint fixture for isolated admin map API tests.',
      location: { type: 'Point', coordinates },
      wardId,
      wardName,
      reporterId: (await User.findOne({ email: 'map.citizen@test.com' }))._id,
      createdAt,
    });
  }

  it('allows admins to retrieve only marker fields with valid coordinates', async () => {
    const response = await ctx.request('/api/v1/admin/issues/map', { cookie: adminCookie });

    assert.equal(response.status, 200);
    assert.equal(response.data.data.issues.length, 3);
    const marker = response.data.data.issues.find((issue) => issue.ticketId === 'JD-MAP-A');
    assert.equal(marker.latitude, 18.52);
    assert.equal(marker.longitude, 73.85);
    assert.equal(marker.wardId, wardA._id.toString());
    assert.equal(marker.wardName, wardA.name);
    assert.equal(marker.title, 'Map fixture leakage A');
    assert.equal(marker.reporterId, undefined);
    assert.equal(marker.email, undefined);
  });

  it('blocks citizens from both admin map endpoints', async () => {
    const map = await ctx.request('/api/v1/admin/issues/map', { cookie: citizenCookie });
    const nearby = await ctx.request('/api/v1/admin/issues/nearby?lat=18.52&lng=73.85&radius=1', {
      cookie: citizenCookie,
    });

    assert.equal(map.status, 403);
    assert.equal(nearby.status, 403);
  });

  it('applies status, category, ward, and inclusive date-range filters', async () => {
    const status = await ctx.request('/api/v1/admin/issues/map?status=resolved', {
      cookie: adminCookie,
    });
    assert.deepEqual(
      status.data.data.issues.map((issue) => issue.ticketId),
      ['JD-MAP-B']
    );

    const category = await ctx.request('/api/v1/admin/issues/map?category=leakage', {
      cookie: adminCookie,
    });
    assert.deepEqual(category.data.data.issues.map((issue) => issue.ticketId).sort(), [
      'JD-MAP-A',
      'JD-MAP-C',
    ]);

    const ward = await ctx.request(`/api/v1/admin/issues/map?ward=${wardA._id}`, {
      cookie: adminCookie,
    });
    assert.deepEqual(ward.data.data.issues.map((issue) => issue.ticketId).sort(), [
      'JD-MAP-A',
      'JD-MAP-C',
    ]);

    const dateRange = await ctx.request(
      '/api/v1/admin/issues/map?startDate=2026-01-15&endDate=2026-01-15',
      { cookie: adminCookie }
    );
    assert.deepEqual(dateRange.data.data.issues.map((issue) => issue.ticketId).sort(), [
      'JD-MAP-A',
      'JD-MAP-B',
    ]);
  });

  it('returns nearby complaints by GeoJSON coordinates and includes distance in kilometres', async () => {
    const response = await ctx.request('/api/v1/admin/issues/nearby?lat=18.52&lng=73.85&radius=1', {
      cookie: adminCookie,
    });

    assert.equal(response.status, 200);
    assert.deepEqual(response.data.data.issues.map((issue) => issue.ticketId).sort(), [
      'JD-MAP-A',
      'JD-MAP-B',
    ]);
    assert.ok(response.data.data.issues.every((issue) => issue.distanceKm <= 1));
    assert.ok(response.data.data.issues.every((issue) => issue.distanceKm >= 0));
  });

  it('rejects invalid coordinates and invalid or excessive radii', async () => {
    const invalidLatitude = await ctx.request(
      '/api/v1/admin/issues/nearby?lat=90.1&lng=73.85&radius=1',
      { cookie: adminCookie }
    );
    const invalidLongitude = await ctx.request(
      '/api/v1/admin/issues/nearby?lat=18.52&lng=-180.1&radius=1',
      { cookie: adminCookie }
    );
    const zeroRadius = await ctx.request(
      '/api/v1/admin/issues/nearby?lat=18.52&lng=73.85&radius=0',
      { cookie: adminCookie }
    );
    const excessiveRadius = await ctx.request(
      '/api/v1/admin/issues/nearby?lat=18.52&lng=73.85&radius=50.1',
      { cookie: adminCookie }
    );

    assert.equal(invalidLatitude.status, 400);
    assert.equal(invalidLongitude.status, 400);
    assert.equal(zeroRadius.status, 400);
    assert.equal(excessiveRadius.status, 400);
  });

  it('returns valid empty responses and enforces the map result limit', async () => {
    const emptyMap = await ctx.request(
      '/api/v1/admin/issues/map?startDate=1990-01-01&endDate=1990-01-02',
      { cookie: adminCookie }
    );
    const emptyNearby = await ctx.request('/api/v1/admin/issues/nearby?lat=0&lng=0&radius=0.1', {
      cookie: adminCookie,
    });
    const excessiveLimit = await ctx.request('/api/v1/admin/issues/map?limit=501', {
      cookie: adminCookie,
    });
    const maximumLimit = await ctx.request('/api/v1/admin/issues/map?limit=500', {
      cookie: adminCookie,
    });

    assert.equal(emptyMap.status, 200);
    assert.deepEqual(emptyMap.data.data.issues, []);
    assert.equal(emptyNearby.status, 200);
    assert.deepEqual(emptyNearby.data.data.issues, []);
    assert.equal(excessiveLimit.status, 400);
    assert.equal(maximumLimit.status, 200);
    assert.ok(maximumLimit.data.data.issues.length <= 500);
    assert.equal(maximumLimit.data.meta.limit, 500);
  });
});
