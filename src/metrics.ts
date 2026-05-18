import { metrics } from '@opentelemetry/api';

const meter = metrics.getMeter('logistics-api', '0.1.0');

export const locationsIngestedTotal = meter.createCounter('locations_ingested_total', {
  description: 'Total location pings ingested'
});

export const locationsIngestDurationMs = meter.createHistogram('locations_ingest_duration_ms', {
  description: 'Latency of /locations POST handler in ms',
  unit: 'ms'
});

export const wsClientsConnected = meter.createUpDownCounter('ws_clients_connected', {
  description: 'Active WebSocket clients'
});
