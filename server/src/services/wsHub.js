const { WebSocketServer } = require('ws');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { getUserById } = require('../middleware/auth');

let wss = null;
const clients = new Set();

function attachWebSocket(server) {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', async (socket, req) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const token = url.searchParams.get('token');

    if (!token) {
      socket.close(4001, 'Authentication token required');
      return;
    }

    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const user = await getUserById(payload.sub);
      if (!user) {
        socket.close(4001, 'Invalid user');
        return;
      }
      socket.user = user;
      socket.isAlive = true;
      clients.add(socket);

      socket.send(
        JSON.stringify({
          type: 'connected',
          timestamp: new Date().toISOString(),
          user: { id: user.id, role: user.role },
        })
      );

      socket.on('pong', () => {
        socket.isAlive = true;
      });

      socket.on('close', () => {
        clients.delete(socket);
      });

      socket.on('error', () => {
        clients.delete(socket);
      });
    } catch {
      socket.close(4001, 'Invalid token');
    }
  });

  const interval = setInterval(() => {
    for (const socket of clients) {
      if (!socket.isAlive) {
        clients.delete(socket);
        socket.terminate();
        continue;
      }
      socket.isAlive = false;
      socket.ping();
    }
  }, 30000);

  wss.on('close', () => clearInterval(interval));
}

function broadcastEvent(type, payload = {}, filterFn = null) {
  if (!wss) return;
  const message = JSON.stringify({
    type,
    payload,
    timestamp: new Date().toISOString(),
  });

  for (const socket of clients) {
    if (socket.readyState !== 1 || !socket.user) continue;
    if (filterFn && !filterFn(socket.user)) continue;
    try {
      socket.send(message);
    } catch {
      clients.delete(socket);
    }
  }
}

function broadcastProjectSync(projectId, teamId, affectedUserIds = [], eventType = 'progress:updated', meta = {}, organizationId = null) {
  const userIdSet = new Set(affectedUserIds);
  broadcastEvent(
    eventType,
    { projectId, teamId, ...meta },
    (user) => {
      if (organizationId && Number(user.organization_id) !== Number(organizationId)) {
        return false;
      }
      return (
        user.role === 'COMPANY_HEAD' ||
        user.role === 'TEAM_LEADER' ||
        userIdSet.has(user.id)
      );
    }
  );
}

module.exports = { attachWebSocket, broadcastEvent, broadcastProjectSync };
