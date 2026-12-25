const path = require('node:path');
const crypto = require('node:crypto');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const config = {
  port: Number(process.env.PORT) || 4000,
  jwtSecret:
    process.env.JWT_SECRET ||
    crypto.createHash('sha256').update(`sprintiq-dev-${process.cwd()}`).digest('hex'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  dbPath: path.resolve(__dirname, '../..', process.env.DB_PATH || './data/sprintiq.db'),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  llm: {
    provider: (process.env.LLM_PROVIDER || 'auto').toLowerCase(),
    baseUrl: (process.env.LLM_BASE_URL || 'http://localhost:11434').replace(/\/$/, ''),
    model: process.env.LLM_MODEL || 'llama3.1',
    apiKey: process.env.LLM_API_KEY || '',
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS) || 45000,
  },
};

module.exports = config;
