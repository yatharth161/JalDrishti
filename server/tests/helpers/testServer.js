import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'jaldrishti-test-jwt-secret-key-minimum-32-chars';
process.env.JWT_EXPIRES_IN = '24h';
process.env.COOKIE_SECURE = 'false';
process.env.CLOUDINARY_CLOUD_NAME = 'your_cloud_name';
process.env.CLOUDINARY_API_KEY = 'your_api_key';
process.env.CLOUDINARY_API_SECRET = 'your_api_secret';

/**
 * Start an isolated MongoMemoryServer + Express HTTP server on an ephemeral port.
 */
export async function createTestContext() {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();

  const [{ default: app }, { connectDB, disconnectDB }] = await Promise.all([
    import('../../src/app.js'),
    import('../../src/config/db.js'),
  ]);

  await connectDB(uri);

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function request(path, { method = 'GET', body, cookie, headers = {} } = {}) {
    const reqHeaders = {
      Accept: 'application/json',
      ...headers,
    };

    if (cookie) {
      reqHeaders.Cookie = cookie;
    }

    let payload;
    if (body !== undefined) {
      if (!reqHeaders['Content-Type']) {
        reqHeaders['Content-Type'] = 'application/json';
      }
      payload = typeof body === 'string' ? body : JSON.stringify(body);
    }

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: reqHeaders,
      body: payload,
    });

    const rawSetCookie = res.headers.getSetCookie?.() || [];
    const data = await res.json().catch(() => null);

    return {
      status: res.status,
      headers: res.headers,
      setCookies: rawSetCookie,
      data,
    };
  }

  function extractTokenCookie(setCookies) {
    const match = (setCookies || []).find((entry) => entry.startsWith('token='));
    if (!match) return null;
    return match.split(';')[0];
  }

  async function cleanup() {
    await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
    await mongod.stop();
  }

  return { baseUrl, request, extractTokenCookie, cleanup };
}
