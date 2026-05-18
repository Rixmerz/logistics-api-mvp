import fp from 'fastify-plugin';
import fastifyWs from '@fastify/websocket';
import type { FastifyInstance } from 'fastify';
import { addClient } from '../ws/broadcaster.js';

export default fp(async function wsPlugin(app: FastifyInstance) {
  await app.register(fastifyWs);

  app.get('/ws/location', { websocket: true }, async (socket, req) => {
    const token = (req.query as { token?: string })?.token;
    if (!token) {
      socket.close(1008, 'missing token');
      return;
    }
    let userId: string;
    try {
      const payload = app.jwt.verify(token) as { sub?: string };
      if (!payload?.sub) {
        socket.close(1008, 'invalid token');
        return;
      }
      userId = payload.sub;
    } catch {
      socket.close(1008, 'invalid token');
      return;
    }
    const accepted = addClient(socket, userId);
    if (!accepted) {
      socket.close(1013, 'max clients reached');
      return;
    }
    socket.send(JSON.stringify({ event: 'connected' }));
    socket.on('message', (raw: Buffer) => {
      const msg = raw.toString();
      if (msg === 'ping') socket.send('pong');
    });
  });
});
