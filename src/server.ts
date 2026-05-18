import './telemetry.js';
import { buildApp } from './app.js';
import { connectMongo, ensureIndexes, closeMongo } from './db.js';
import { loadConfig } from './config.js';

async function main(): Promise<void> {
  const cfg = loadConfig();
  await connectMongo(cfg);
  await ensureIndexes();

  const app = await buildApp();

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, 'shutting down');
    try {
      await app.close();
      await closeMongo();
    } catch (err) {
      app.log.error({ err }, 'shutdown error');
    } finally {
      process.exit(0);
    }
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  try {
    await app.listen({ host: '0.0.0.0', port: cfg.PORT });
    app.log.info(`logistics-api listening on :${cfg.PORT}`);
  } catch (err) {
    app.log.error({ err }, 'failed to start');
    process.exit(1);
  }
}

void main();
