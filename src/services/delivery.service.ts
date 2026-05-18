import { ObjectId } from 'mongodb';
import { deliveries, type DeliveryDoc, type DeliveryStatus } from '../db.js';
import type { DeliveryCreate } from '../schemas/index.js';
import { AppError, errCodes } from '../errors.js';

export interface DeliveryView {
  id: string;
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  status: DeliveryStatus;
  createdAt: string;
  completedAt: string | null;
}

export async function createDelivery(
  userId: ObjectId,
  input: DeliveryCreate
): Promise<DeliveryView> {
  const doc: DeliveryDoc = {
    _id: new ObjectId(),
    userId,
    origin: { type: 'Point', coordinates: [input.origin.lng, input.origin.lat] },
    destination: {
      type: 'Point',
      coordinates: [input.destination.lng, input.destination.lat]
    },
    status: 'pending',
    createdAt: new Date(),
    completedAt: null
  };
  await deliveries().insertOne(doc);
  return docToView(doc);
}

export async function listDeliveries(userId: ObjectId): Promise<DeliveryView[]> {
  const docs = await deliveries().find({ userId }).sort({ createdAt: -1 }).toArray();
  return docs.map(docToView);
}

export async function patchStatus(
  userId: ObjectId,
  id: string,
  status: DeliveryStatus
): Promise<DeliveryView> {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, errCodes.VALIDATION, 'invalid delivery id');
  }
  const _id = new ObjectId(id);
  const update: Partial<DeliveryDoc> = { status };
  if (status === 'delivered' || status === 'cancelled') {
    update.completedAt = new Date();
  }
  const res = await deliveries().findOneAndUpdate(
    { _id, userId },
    { $set: update },
    { returnDocument: 'after' }
  );
  if (!res) throw new AppError(404, errCodes.NOT_FOUND, 'delivery not found');
  return docToView(res);
}

function docToView(doc: DeliveryDoc): DeliveryView {
  return {
    id: doc._id.toHexString(),
    origin: { lng: doc.origin.coordinates[0], lat: doc.origin.coordinates[1] },
    destination: {
      lng: doc.destination.coordinates[0],
      lat: doc.destination.coordinates[1]
    },
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
    completedAt: doc.completedAt ? doc.completedAt.toISOString() : null
  };
}
