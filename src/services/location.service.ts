import { ObjectId } from 'mongodb';
import { locations, type LocationDoc } from '../db.js';
import type { LocationPost } from '../schemas/index.js';

export interface CurrentLocation {
  lat: number;
  lng: number;
  accuracy: number;
  speed?: number;
  heading?: number;
  battery?: number;
  recordedAt: string;
  receivedAt: string;
}

export async function insertLocation(
  userId: ObjectId,
  input: LocationPost
): Promise<{ id: string; receivedAt: Date }> {
  const receivedAt = new Date();
  const doc: LocationDoc = {
    _id: new ObjectId(),
    userId,
    location: { type: 'Point', coordinates: [input.lng, input.lat] },
    accuracy: input.accuracy,
    speed: input.speed,
    heading: input.heading,
    battery: input.battery,
    recordedAt: new Date(input.recordedAt),
    receivedAt
  };
  await locations().insertOne(doc);
  return { id: doc._id.toHexString(), receivedAt };
}

export async function getCurrent(userId: ObjectId): Promise<CurrentLocation | null> {
  const doc = await locations()
    .find({ userId })
    .sort({ recordedAt: -1 })
    .limit(1)
    .next();
  if (!doc) return null;
  return docToCurrent(doc);
}

export async function getHistory(
  userId: ObjectId,
  from: Date,
  to: Date,
  limit: number
): Promise<CurrentLocation[]> {
  const cursor = locations()
    .find({ userId, recordedAt: { $gte: from, $lte: to } })
    .sort({ recordedAt: 1 })
    .limit(limit);
  const out: CurrentLocation[] = [];
  for await (const doc of cursor) {
    out.push(docToCurrent(doc));
  }
  return out;
}

export interface TrackResult {
  coordinates: [number, number][];
  distanceMeters: number;
  durationSec: number;
}

export async function getTrack(
  userId: ObjectId,
  from: Date,
  to: Date
): Promise<TrackResult> {
  const docs = await locations()
    .find({ userId, recordedAt: { $gte: from, $lte: to } })
    .sort({ recordedAt: 1 })
    .toArray();
  const coordinates = docs.map((d) => d.location.coordinates);
  let distance = 0;
  for (let i = 1; i < docs.length; i++) {
    distance += haversineMeters(
      docs[i - 1]!.location.coordinates,
      docs[i]!.location.coordinates
    );
  }
  const durationSec =
    docs.length >= 2
      ? Math.max(
          0,
          (docs[docs.length - 1]!.recordedAt.getTime() - docs[0]!.recordedAt.getTime()) / 1000
        )
      : 0;
  return { coordinates, distanceMeters: Math.round(distance), durationSec };
}

function docToCurrent(doc: LocationDoc): CurrentLocation {
  return {
    lat: doc.location.coordinates[1],
    lng: doc.location.coordinates[0],
    accuracy: doc.accuracy,
    speed: doc.speed,
    heading: doc.heading,
    battery: doc.battery,
    recordedAt: doc.recordedAt.toISOString(),
    receivedAt: doc.receivedAt.toISOString()
  };
}

export function haversineMeters(a: [number, number], b: [number, number]): number {
  const R = 6_371_000;
  const toRad = (n: number): number => (n * Math.PI) / 180;
  const [lng1, lat1] = a;
  const [lng2, lat2] = b;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
