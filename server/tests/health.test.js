import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createTestContext } from './helpers/testServer.js';
import { disconnectDB } from '../src/config/db.js';

describe('health and readiness endpoints', () => {
  let ctx;

  before(async () => {
    ctx = await createTestContext();
  });

  after(async () => {
    await ctx.cleanup();
  });

  it('reports liveness separately from database readiness', async () => {
    const ready = await ctx.request('/readyz');
    assert.equal(ready.status, 200);
    assert.equal(ready.data.data.status, 'ready');
    assert.equal(ready.data.data.db, 'connected');

    await disconnectDB();

    const notReady = await ctx.request('/readyz');
    assert.equal(notReady.status, 503);
    assert.equal(notReady.data.error.code, 'SERVICE_UNAVAILABLE');

    const live = await ctx.request('/healthz');
    assert.equal(live.status, 200);
    assert.equal(live.data.data.status, 'ok');
    assert.equal(live.data.data.db, 'disconnected');
  });
});
