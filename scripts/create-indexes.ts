import { loadConfig } from '../src/config.js';
import { connectMongo, ensureIndexes, closeMongo } from '../src/db.js';

async function main(): Promise<void> {
  const cfg = loadConfig();
  await connectMongo(cfg);
  await ensureIndexes();
  // eslint-disable-next-line no-console
  console.log('Indexes created/verified.');
  await closeMongo();
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
