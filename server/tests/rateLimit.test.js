import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

process.env.ENABLE_RATE_LIMIT_IN_TEST = 'true';

const { createTestContext } = await import('./helpers/testServer.js');

let ctx;

describe('Phase 3 Authentication Rate Limiting', () => {
  before(async () => {
    ctx = await createTestContext();
  });

  after(async () => {
    delete process.env.ENABLE_RATE_LIMIT_IN_TEST;
    await ctx.cleanup();
  });

  it('enforces 10 requests per 15 minutes on /api/v1/auth/login', async () => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const res = await ctx.request('/api/v1/auth/login', {
        method: 'POST',
        body: { email: 'ratelimit@example.com', password: 'WrongPassword1' },
      });
      assert.equal(res.status, 401, `Attempt ${attempt} should return 401`);
    }

    const blocked = await ctx.request('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'ratelimit@example.com', password: 'WrongPassword1' },
    });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.data.success, false);
    assert.equal(blocked.data.error.code, 'RATE_LIMITED');
  });
});
