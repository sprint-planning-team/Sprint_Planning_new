const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const cors = require('cors');
const config = require('./config');
const { queryOne, testConnection, closePool } = require('./db/connection');
const { initSchema } = require('./db/schema');
const { attachWebSocket } = require('./services/wsHub');
const { getEmailProviderStatus } = require('./services/emailService');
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

function isOriginAllowed(origin) {
  if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes('*')) {
    return true;
  }
  const normalized = origin.replace(/\/$/, '');
  if (allowedOrigins.includes(normalized)) return true;

  // Support explicit wildcard subdomain entries such as https://*.vercel.app
  return allowedOrigins.some((pattern) => {
    if (!pattern.includes('*')) return false;
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-zA-Z0-9-]+');
    return new RegExp(`^${escaped}$`, 'i').test(normalized);
  });
}

const corsOptions = {
  origin: (origin, cb) => {
    if (isOriginAllowed(origin)) {
      return cb(null, true);
    }
    console.warn(`Blocked CORS request from origin: ${origin}`);
    return cb(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Project-Unlock-Token', 'x-project-unlock-token'],
  maxAge: 86400,
  optionsSuccessStatus: 204,
};

let dbReady = false;
let dbInitError = null;
let dbInitPromise = null;

async function initializeDatabaseOnce() {
  const connInfo = await testConnection();
  console.log(`Connected to PostgreSQL database "${connInfo.database_name}"`);

  await initSchema();

  // Auto-seed idempotently when starting against an empty database
  const userRow = await queryOne(`SELECT COUNT(*) AS count FROM users`);
  if (Number(userRow?.count || 0) === 0) {
    console.log('Database is empty — running automatic initial seed...');
    await seed();
  }

  dbReady = true;
  dbInitError = null;
}

function startDatabaseInitialization() {
  if (dbReady) return Promise.resolve(true);
  if (dbInitPromise) return dbInitPromise;

  const retryDelays = [2000, 4000, 6000, 10000, 15000];
  dbInitPromise = (async () => {
    for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
      try {
        await initializeDatabaseOnce();
        return true;
      } catch (err) {
        dbInitError = err.message || 'Database initialization failed';
        console.error(`[DB Startup Attempt ${attempt + 1}]`, dbInitError);
        if (attempt < retryDelays.length) {
          await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
        }
      }
    }
    dbInitPromise = null;
    return false;
  })();

  return dbInitPromise;
}

async function waitForDatabase(timeoutMs = 10000) {
  if (dbReady) return true;
  const initPromise = startDatabaseInitialization();
  await Promise.race([
    initPromise,
    new Promise((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
  return dbReady;
}

const app = express();
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Lightweight liveness endpoint (keeps web server awake without querying PostgreSQL)
app.get('/api/live', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'SprintIQ API',
    dbReady,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Health check (verifies PostgreSQL connectivity & warms database)
app.get('/api/health', async (_req, res) => {
  try {
    const ready = await waitForDatabase(8000);
    if (!ready) {
      return res.status(503).json({
        status: 'warming',
        service: 'SprintIQ API',
        database: 'postgresql',
        error: dbInitError || 'Database initializing',
        timestamp: new Date().toISOString(),
      });
    }
    const userRow = await queryOne(`SELECT COUNT(*) AS count FROM users`);
    const userCount = Number(userRow?.count || 0);
    const emailStatus = getEmailProviderStatus();
    res.json({
      status: 'ok',
      service: 'SprintIQ API',
      database: 'postgresql',
      timestamp: new Date().toISOString(),
      initialized: userCount > 0,
      emailConfigured: emailStatus.configured,
      emailMode: emailStatus.mode,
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

// Ensure API routes wait briefly for DB warm-up instead of failing during cold boot
app.use('/api', async (req, res, next) => {
  if (req.path === '/health' || req.path === '/live') return next();
  const ready = await waitForDatabase(20000);
  if (!ready) {
    return res.status(503).json({
      error: 'Database is still initializing. Please retry in a few seconds.',
    });
  }
  return next();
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

function parseMinutes(hhmm) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 24 || m < 0 || m > 59 || (h === 24 && m !== 0)) return null;
  return h * 60 + m;
}

function getCurrentMinutesInZone(timeZone, now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    return hour * 60 + minute;
  } catch {
    return now.getUTCHours() * 60 + now.getUTCMinutes();
  }
}

function isWithinKeepAliveWindow(hoursSpec, timeZone, now = new Date()) {
  const normalized = String(hoursSpec || '').trim().toLowerCase();
  if (!normalized || normalized === 'always' || normalized === '24/7' || normalized === '00:00-24:00') {
    return true;
  }
  const [startRaw, endRaw] = normalized.split('-');
  const startMin = parseMinutes(startRaw);
  const endMin = parseMinutes(endRaw);
  if (startMin === null || endMin === null) return true;
  if (startMin === endMin) return true;

  const currentMin = getCurrentMinutesInZone(timeZone, now);
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  return currentMin >= startMin || currentMin < endMin;
}

let dbKeepAliveTimer = null;

function startDbKeepAlive() {
  if (!config.dbKeepAlive.enabled) return;
  if (dbKeepAliveTimer) return;

  console.log(
    `[DB Keep-Alive] Enabled: pinging every ${Math.round(config.dbKeepAlive.intervalMs / 1000)}s during ${config.dbKeepAlive.hours} (${config.dbKeepAlive.timezone})`
  );

  dbKeepAliveTimer = setInterval(async () => {
    if (!isWithinKeepAliveWindow(config.dbKeepAlive.hours, config.dbKeepAlive.timezone)) {
      return;
    }
    try {
      if (!dbReady) {
        await startDatabaseInitialization();
        return;
      }
      await queryOne('SELECT 1 AS ok');
    } catch (err) {
      console.warn('[DB Keep-Alive Ping Failed]', err.message);
    }
  }, config.dbKeepAlive.intervalMs);

  if (typeof dbKeepAliveTimer.unref === 'function') {
    dbKeepAliveTimer.unref();
  }
}

async function start() {
  // Bind HTTP port immediately so reverse proxies (Render) & CORS middleware are active during DB warm-up
  server.listen(config.port, '0.0.0.0', () => {
    const corsMode =
      allowedOrigins.length === 0 || allowedOrigins.includes('*')
        ? 'all origins (*)'
        : allowedOrigins.join(', ');
    const emailStatus = getEmailProviderStatus();
    console.log(
      `SprintIQ Server listening on http://localhost:${config.port} (CORS: ${corsMode}, Email: ${emailStatus.mode})`
    );
    if (!emailStatus.configured) {
      console.warn(
        '[Email Warning] No email provider configured (BREVO_API_KEY, SMTP_*, or RESEND_API_KEY). Emails will be logged in email_notifications instead of delivered to inboxes.'
      );
    }
  });

  startDbKeepAlive();

  const ok = await startDatabaseInitialization();
  if (!ok) {
    console.error('Initial PostgreSQL connection/schema setup did not succeed yet; retrying on incoming health checks.');
  }
}

const shutdown = async () => {
  if (dbKeepAliveTimer) {
    clearInterval(dbKeepAliveTimer);
    dbKeepAliveTimer = null;
  }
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
