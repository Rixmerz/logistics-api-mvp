import bcrypt from 'bcrypt';
import { ObjectId } from 'mongodb';
import { users } from '../db.js';

export const BCRYPT_COST = 12;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export async function verifyCredentials(
  username: string,
  password: string
): Promise<ObjectId | null> {
  const user = await users().findOne({ username });
  if (!user) return null;
  const ok = await bcrypt.compare(password, user.passwordHash);
  return ok ? user._id : null;
}
