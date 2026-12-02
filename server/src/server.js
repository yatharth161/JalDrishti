import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';

let server;

async function start() {
  await connectDB();
  console.log('[jaldrishti] Connected to MongoDB');

  server = app.listen(env.port, () => {
    console.log(`[jaldrishti] Server listening on port ${env.port} (${env.nodeEnv})`);
  });
}

async function shutdown(signal) {
  console.log(`[jaldrishti] Received ${signal}. Shutting down gracefully...`);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start().catch((err) => {
  if (env.isProd) {
    console.error('[jaldrishti] Failed to start server:', err?.name || 'Error');
  } else {
    console.error('[jaldrishti] Failed to start server:', err.message);
  }
  process.exit(1);
});
