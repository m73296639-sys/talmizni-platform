import { WebSocketServer, WebSocket } from 'ws';
import jwt from 'jsonwebtoken';
import { JWT_SECRET, AuthUser } from './auth.js';

interface ClientSocket {
  ws: WebSocket;
  user: AuthUser;
}

const clients = new Set<ClientSocket>();

export function setupWebSocket(wss: WebSocketServer) {
  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const token = url.searchParams.get('token');
    if (!token) {
      ws.close(4001, 'Unauthorized');
      return;
    }

    try {
      const user = jwt.verify(token, JWT_SECRET) as AuthUser;
      const client: ClientSocket = { ws, user };
      clients.add(client);

      ws.send(JSON.stringify({ type: 'connected', message: 'متصل بالتحديثات المباشرة' }));

      ws.on('close', () => {
        clients.delete(client);
      });
    } catch {
      ws.close(4001, 'Invalid token');
    }
  });
}

export function broadcastToGroup(groupId: string, event: { type: string; payload?: unknown }) {
  const data = JSON.stringify(event);
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN && client.user.group_id === groupId) {
      client.ws.send(data);
    }
  }
}

export function sendToUser(userId: string, event: { type: string; payload?: unknown }) {
  const data = JSON.stringify(event);
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN && client.user.id === userId) {
      client.ws.send(data);
    }
  }
}
