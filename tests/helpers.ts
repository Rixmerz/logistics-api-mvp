import { ObjectId } from 'mongodb';

export function makeObjectId(): ObjectId {
  return new ObjectId();
}

export function isoMinutesAgo(min: number): string {
  return new Date(Date.now() - min * 60_000).toISOString();
}
