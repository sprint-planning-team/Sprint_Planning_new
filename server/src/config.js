const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const dotenv = require('dotenv');

const rootDir = path.resolve(__dirname, '../..');
const envPath = path.join(rootDir, '.env');
const envLocalPath = path.join(rootDir, '.env.local');
if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
if (fs.existsSync(envLocalPath)) dotenv.config({ path: envLocalPath, override: false });

const config = {
  port: Number(process.env.PORT) || 4000,
  jwtSecret:
    process.env.JWT_SECRET ||
    crypto.createHash('sha256').update(`sprintiq-dev-${process.cwd()}`).digest('hex'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  databaseUrl: process.env.DATABASE_URL || '',
  dbPath: path.resolve(__dirname, '../..', process.env.DB_PATH || './data/sprintiq.db'),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  appUrl: (process.env.APP_URL || process.env.CORS_ORIGIN || 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, ''),
  credentialEncryptionKey: process.env.CREDENTIAL_ENCRYPTION_KEY || '',
  emailProvider: (process.env.EMAIL_PROVIDER || 'auto').toLowerCase(),
  brevoApiKey: process.env.BREVO_API_KEY || '',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || process.env.SMTP_USER || 'SprintIQ <no-reply@sprintiq.local>',
  },
  resendApiKey: process.env.RESEND_API_KEY || '',
  llm: {
    provider: (process.env.LLM_PROVIDER || 'auto').toLowerCase(),
    baseUrl: (process.env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: process.env.LLM_MODEL || 'gpt-4o-mini',
    apiKey: process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || '',
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS) || 45000,
  },
  dbKeepAlive: {
    enabled: String(process.env.DB_KEEP_ALIVE_ENABLED || 'false').toLowerCase() === 'true',
    intervalMs: Math.max(60000, Number(process.env.DB_KEEP_ALIVE_INTERVAL_MS) || 240000),
    hours: (process.env.DB_KEEP_ALIVE_HOURS || '08:00-20:00').trim(),
    timezone: (process.env.DB_KEEP_ALIVE_TZ || 'Asia/Kolkata').trim(),
  },
};

module.exports = config;
