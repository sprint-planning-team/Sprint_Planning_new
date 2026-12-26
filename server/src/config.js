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
  llm: {
    provider: (process.env.LLM_PROVIDER || 'auto').toLowerCase(),
    baseUrl: (process.env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: process.env.LLM_MODEL || 'gpt-4o-mini',
    apiKey: process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || '',
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS) || 45000,
  },
};

module.exports = config;
