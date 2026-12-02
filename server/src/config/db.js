import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATES = Object.freeze({
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
});

/**
 * Return current Mongoose connection state label.
 * @returns {'disconnected' | 'connected' | 'connecting' | 'disconnecting'}
 */
export function getDbStatus() {
  return READY_STATES[mongoose.connection.readyState] || 'disconnected';
}

/**
 * Connect to MongoDB Atlas (or configured MongoDB URI) using a single shared Mongoose pool.
 * @param {string} [uri=env.mongodbUri]
 * @returns {Promise<typeof mongoose>}
 */
export async function connectDB(uri = env.mongodbUri) {
  if (!uri) {
    throw new Error('Cannot connect to MongoDB: MONGODB_URI is not configured.');
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  mongoose.set('strictQuery', true);

  const connectOptions = {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  };

  try {
    await mongoose.connect(uri, connectOptions);
  } catch (err) {
    const isLoopbackSrvFailure =
      uri.startsWith('mongodb+srv://') &&
      err?.syscall === 'querySrv' &&
      (err?.code === 'ECONNREFUSED' || err?.code === 'ETIMEOUT');

    if (!isLoopbackSrvFailure) {
      throw err;
    }

    // Fallback when Node's c-ares resolver points to a loopback DNS that drops SRV lookups
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    await mongoose.connect(uri, connectOptions);
  }

  return mongoose;
}

/**
 * Gracefully close the shared Mongoose connection.
 */
export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
