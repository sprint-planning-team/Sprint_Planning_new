const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const cors = require('cors');
const config = require('./config');
const { queryOne, testConnection, closePool } = require('./db/connection');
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

const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

const corsOptions = {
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
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400,
  optionsSuccessStatus: 204,
};

const app = express();
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Health check
app.get('/api/health', async (_req, res) => {
  try {
    const userRow = await queryOne(`SELECT COUNT(*) AS count FROM users`);
    const userCount = Number(userRow?.count || 0);
    res.json({
      status: 'ok',
      service: 'SprintIQ API',
      database: 'postgresql',
      timestamp: new Date().toISOString(),
      initialized: userCount > 0,
    });
  } catch (err) {
    console.error('[Health Check Error]', err.message);
    res.status(503).json({
      status: 'error',
      service: 'SprintIQ API',
      database: 'postgresql',
      error: 'Database unavailable',
      timestamp: new Date().toISOString(),
    });
  }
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

async function start() {
  const connInfo = await testConnection();
  console.log(`Connected to PostgreSQL database "${connInfo.database_name}"`);

  await initSchema();

  // Auto-seed idempotently when starting against an empty database
  const userRow = await queryOne(`SELECT COUNT(*) AS count FROM users`);
  if (Number(userRow?.count || 0) === 0) {
    console.log('Database is empty — running automatic initial seed...');
    await seed();
  }

  server.listen(config.port, '0.0.0.0', () => {
    const corsMode =
      allowedOrigins.length === 0 || allowedOrigins.includes('*')
        ? 'all origins (*)'
        : allowedOrigins.join(', ');
    console.log(`SprintIQ Server listening on http://localhost:${config.port} (CORS: ${corsMode})`);
  });
}

const shutdown = async () => {
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

start().catch(async (err) => {
  console.error('Failed to start SprintIQ Server:', err.message);
  await closePool();
  process.exit(1);
});
