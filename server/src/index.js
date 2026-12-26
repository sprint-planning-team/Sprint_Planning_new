const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const cors = require('cors');
const config = require('./config');
const { db } = require('./db/connection');
const { initSchema } = require('./db/schema');
const { attachWebSocket } = require('./services/wsHub');
const { errorHandler } = require('./middleware/validate');
const { seed } = require('./db/seed');

const authRoutes = require('./routes/auth');
const companyRoutes = require('./routes/company');
const teamRoutes = require('./routes/teams');
const projectRoutes = require('./routes/projects');
const taskRoutes = require('./routes/tasks');
const progressRoutes = require('./routes/progress');
const aiRoutes = require('./routes/ai');

initSchema();

// Auto-seed idempotently when starting against an empty database (e.g. fresh container)
const initialUserCount = db.prepare(`SELECT COUNT(*) AS count FROM users`).get().count;
if (initialUserCount === 0) {
  console.log('Database is empty — running automatic initial seed...');
  seed();
}

const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

const app = express();
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes('*')) {
        return cb(null, true);
      }
      const normalized = origin.replace(/\/$/, '');
      if (allowedOrigins.includes(normalized)) return cb(null, true);
      console.warn(`Blocked CORS request from origin: ${origin}`);
      return cb(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  const userCount = db.prepare(`SELECT COUNT(*) AS count FROM users`).get().count;
  res.json({
    status: 'ok',
    service: 'SprintIQ API',
    timestamp: new Date().toISOString(),
    initialized: userCount > 0,
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/company', companyRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/progress', progressRoutes);
app.use('/api/ai', aiRoutes);

// Serve built frontend in production
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
});
app.use(errorHandler);

const server = http.createServer(app);
attachWebSocket(server);

server.listen(config.port, '0.0.0.0', () => {
  const userCount = db.prepare(`SELECT COUNT(*) AS count FROM users`).get().count;
  console.log(`SprintIQ Server listening on http://localhost:${config.port}`);
  if (userCount === 0) {
    console.log('Database is empty. Run "npm run seed" to initialize organization accounts and sample projects.');
  }
});
