import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Location } from '../src/models/Location.js';
import { Issue } from '../src/models/Issue.js';
import { Comment } from '../src/models/Comment.js';
import { StatusHistory } from '../src/models/StatusHistory.js';
import { ROLES } from '../src/utils/constants.js';
import { env } from '../src/config/env.js';
import { seedWards } from './seed-wards.js';

const BCRYPT_COST = 12;

/**
 * Idempotently seed demo citizens, issues, comments, and status history entries.
 */
export async function seedDemo() {
  if (env.isProd) {
    throw new Error('Demo data seeding is disabled in production.');
  }

  await seedWards();
  const wards = await Location.find({ isActive: true }).sort({ code: 1 });
  const wardByCode = new Map(wards.map((ward) => [ward.code, ward]));

  const demoPasswordHash = await bcrypt.hash('CitizenDemo123', BCRYPT_COST);

  const citizenSpecs = [
    {
      name: 'Aarav Kulkarni',
      email: 'aarav.citizen@jaldrishti.demo',
      wardCode: 'W-01',
    },
    {
      name: 'Meera Deshmukh',
      email: 'meera.citizen@jaldrishti.demo',
      wardCode: 'W-02',
    },
  ];

  const citizens = [];
  for (const spec of citizenSpecs) {
    let user = await User.findOne({ email: spec.email });
    if (!user) {
      user = await User.create({
        name: spec.name,
        email: spec.email,
        passwordHash: demoPasswordHash,
        role: ROLES.CITIZEN,
        wardId: wardByCode.get(spec.wardCode)?._id || null,
        isActive: true,
      });
    }
    citizens.push(user);
  }

  const demoAdminEmail = 'triage.admin@jaldrishti.demo';
  let demoAdmin = await User.findOne({ email: demoAdminEmail });
  if (!demoAdmin) {
    demoAdmin = await User.create({
      name: 'Ward Officer',
      email: demoAdminEmail,
      passwordHash: demoPasswordHash,
      role: ROLES.ADMIN,
      isActive: true,
    });
  }

  const issueSpecs = [
    {
      ticketId: 'JD-DEMO-0001',
      title: 'Main distribution pipe leakage near JM Road',
      category: 'leakage',
      severity: 'high',
      status: 'in_progress',
      description:
        'Continuous pressurized water leakage from an underground valve chamber causing road puddle.',
      coordinates: [73.8465, 18.5285],
      address: 'Near Balgandharva Chowk, Shivajinagar',
      wardCode: 'W-01',
      reporter: citizens[0],
      comment: 'Crew dispatched to isolate the valve and inspect the joint.',
    },
    {
      ticketId: 'JD-DEMO-0002',
      title: 'Turbid tap water reported in Lane 4',
      category: 'contamination',
      severity: 'high',
      status: 'pending',
      description:
        'Morning municipal supply has noticeable brown sediment and metallic odor across 6 homes.',
      coordinates: [73.8065, 18.5082],
      address: 'Paud Road Lane 4, Kothrud',
      wardCode: 'W-02',
      reporter: citizens[1],
    },
    {
      ticketId: 'JD-DEMO-0003',
      title: 'Low water pressure during evening supply window',
      category: 'shortage',
      severity: 'medium',
      status: 'resolved',
      description:
        'Upper floor overhead tanks are not filling due to drop in supply pressure since Tuesday.',
      coordinates: [73.808, 18.5572],
      address: 'ITI Road, Aundh',
      wardCode: 'W-03',
      reporter: citizens[0],
      resolutionNote: 'Pressure-reducing valve recalibrated and airlock cleared.',
      resolvedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      comment: 'Supply pressure restored to normal levels after valve servicing.',
    },
    {
      ticketId: 'JD-DEMO-0004',
      title: 'Stormwater drain overflow flooding junction',
      category: 'flooding',
      severity: 'medium',
      status: 'pending',
      description:
        'Blocked roadside grate causing standing water across pedestrian crossing after rain.',
      coordinates: [73.9135, 18.567],
      address: 'Datta Mandir Chowk, Viman Nagar',
      wardCode: 'W-05',
      reporter: citizens[1],
    },
  ];

  let issuesCreated = 0;
  let issuesExisting = 0;

  for (const spec of issueSpecs) {
    const existingIssue = await Issue.findOne({ ticketId: spec.ticketId });
    if (existingIssue) {
      issuesExisting += 1;
      continue;
    }

    const ward = wardByCode.get(spec.wardCode) || null;
    const issue = await Issue.create({
      ticketId: spec.ticketId,
      title: spec.title,
      category: spec.category,
      severity: spec.severity,
      status: spec.status,
      description: spec.description,
      location: { type: 'Point', coordinates: spec.coordinates },
      address: spec.address,
      wardId: ward?._id || null,
      wardName: ward?.name || 'Unassigned',
      reporterId: spec.reporter._id,
      upvotedBy: [citizens[0]._id],
      upvoteCount: 1,
      resolutionNote: spec.resolutionNote || '',
      resolvedAt: spec.resolvedAt || null,
    });

    await StatusHistory.create({
      issueId: issue._id,
      fromStatus: null,
      toStatus: 'pending',
      changedBy: spec.reporter._id,
      note: 'Issue submitted by citizen',
    });

    if (spec.status === 'in_progress' || spec.status === 'resolved') {
      await StatusHistory.create({
        issueId: issue._id,
        fromStatus: 'pending',
        toStatus: 'in_progress',
        changedBy: demoAdmin._id,
        note: 'Assigned to ward maintenance team',
      });
    }

    if (spec.status === 'resolved') {
      await StatusHistory.create({
        issueId: issue._id,
        fromStatus: 'in_progress',
        toStatus: 'resolved',
        changedBy: demoAdmin._id,
        note: spec.resolutionNote || 'Issue resolved',
      });
    }

    if (spec.comment) {
      await Comment.create({
        issueId: issue._id,
        authorId: demoAdmin._id,
        body: spec.comment,
        isAdminReply: true,
      });
    }

    issuesCreated += 1;
  }

  return {
    wardsCount: wards.length,
    issuesCreated,
    issuesExisting,
  };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  if (env.isProd) {
    console.error('[seed:demo] Demo data seeding is disabled in production.');
    process.exitCode = 1;
  } else {
    connectDB()
      .then(() => seedDemo())
      .then((summary) => {
        console.log(
          `[seed:demo] Wards: ${summary.wardsCount}, Issues created: ${summary.issuesCreated}, Existing: ${summary.issuesExisting}`
        );
      })
      .catch((err) => {
        console.error('[seed:demo] Failed:', err.message);
        process.exitCode = 1;
      })
      .finally(() => disconnectDB());
  }
}
