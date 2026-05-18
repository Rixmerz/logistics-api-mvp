import type { WebSocket } from '@fastify/websocket';
import { wsClientsConnected } from '../metrics.js';

const MAX_CLIENTS = 5;

interface Client {
  socket: WebSocket;
  userId: string;
}

const clients = new Set<Client>();

export function addClient(socket: WebSocket, userId: string): boolean {
  if (clients.size >= MAX_CLIENTS) return false;
  const client: Client = { socket, userId };
  clients.add(client);
  wsClientsConnected.add(1);
  socket.on('close', () => {
    clients.delete(client);
    wsClientsConnected.add(-1);
  });
  return true;
}

export function broadcastLocation(userId: string, payload: unknown): void {
  const msg = JSON.stringify({ event: 'location.update', data: payload });
  for (const c of clients) {
    if (c.userId !== userId) continue;
    if (c.socket.readyState === 1 /* OPEN */) {
      try {
        c.socket.send(msg);
      } catch {
        // drop silently — close handler will clean up
      }
    }
  }
}

export function clientCount(): number {
  return clients.size;
}

export function clearClientsForTests(): void {
  clients.clear();
}
