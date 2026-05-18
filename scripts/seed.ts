import { ObjectId } from 'mongodb';
import { loadConfig } from '../src/config.js';
import { connectMongo, users, closeMongo, ensureIndexes } from '../src/db.js';
import { hashPassword } from '../src/services/auth.service.js';

async function main(): Promise<void> {
  const cfg = loadConfig();
  await connectMongo(cfg);
  await ensureIndexes();

  const existing = await users().findOne({ username: cfg.SEED_USERNAME });
  if (existing) {
    // eslint-disable-next-line no-console
    console.log(`User '${cfg.SEED_USERNAME}' already exists (id=${existing._id.toHexString()})`);
    await closeMongo();
    return;
  }

  const passwordHash = await hashPassword(cfg.SEED_PASSWORD);
  const _id = new ObjectId();
  await users().insertOne({
    _id,
    username: cfg.SEED_USERNAME,
    passwordHash,
    role: 'driver',
    createdAt: new Date()
  });
  // eslint-disable-next-line no-console
  console.log(`Seeded user '${cfg.SEED_USERNAME}' (id=${_id.toHexString()})`);
  await closeMongo();
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
