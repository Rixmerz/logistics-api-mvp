import { MongoClient, Db, type Collection, ObjectId } from 'mongodb';
import type { AppConfig } from './config.js';

export interface UserDoc {
  _id: ObjectId;
  username: string;
  passwordHash: string;
  role: 'driver';
  createdAt: Date;
}

export interface LocationDoc {
  _id: ObjectId;
  userId: ObjectId;
  location: { type: 'Point'; coordinates: [number, number] };
  accuracy: number;
  speed?: number;
  heading?: number;
  battery?: number;
  recordedAt: Date;
  receivedAt: Date;
}

export type DeliveryStatus = 'pending' | 'in_progress' | 'delivered' | 'cancelled';

export interface DeliveryDoc {
  _id: ObjectId;
  userId: ObjectId;
  origin: { type: 'Point'; coordinates: [number, number] };
  destination: { type: 'Point'; coordinates: [number, number] };
  status: DeliveryStatus;
  createdAt: Date;
  completedAt: Date | null;
}

let client: MongoClient | null = null;
let db: Db | null = null;

export async function connectMongo(cfg: AppConfig): Promise<Db> {
  if (db) return db;
  client = new MongoClient(cfg.MONGO_URI, { maxPoolSize: 10 });
  await client.connect();
  db = client.db(cfg.MONGO_DB_NAME);
  return db;
}

export function getDb(): Db {
  if (!db) throw new Error('Mongo not connected. Call connectMongo() first.');
  return db;
}

export function getClient(): MongoClient {
  if (!client) throw new Error('Mongo client not initialized');
  return client;
}

export async function closeMongo(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
    db = null;
  }
}

export function users(): Collection<UserDoc> {
  return getDb().collection<UserDoc>('users');
}

export function locations(): Collection<LocationDoc> {
  return getDb().collection<LocationDoc>('locations');
}

export function deliveries(): Collection<DeliveryDoc> {
  return getDb().collection<DeliveryDoc>('deliveries');
}

export async function ensureIndexes(): Promise<void> {
  await Promise.all([
    users().createIndex({ username: 1 }, { unique: true }),
    locations().createIndex({ location: '2dsphere' }),
    locations().createIndex({ userId: 1, recordedAt: -1 }),
    locations().createIndex(
      { recordedAt: 1 },
      { expireAfterSeconds: 60 * 60 * 24 * 30, name: 'locations_ttl_30d' }
    ),
    deliveries().createIndex({ userId: 1, createdAt: -1 })
  ]);
}

export async function pingMongo(): Promise<boolean> {
  try {
    await getDb().command({ ping: 1 });
    return true;
  } catch {
    return false;
  }
}
