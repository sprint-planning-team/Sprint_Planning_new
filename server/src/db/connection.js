const { AsyncLocalStorage } = require('node:async_hooks');
const { Pool, types } = require('pg');
const config = require('../config');

// Ensure PostgreSQL BIGINT (COUNT, int8) and NUMERIC/DECIMAL parse to JS Numbers
types.setTypeParser(20, (val) => (val === null ? null : Number(val)));
types.setTypeParser(1700, (val) => (val === null ? null : Number(val)));

const txStorage = new AsyncLocalStorage();

function buildPoolConfig() {
  if (!config.databaseUrl) {
    throw new Error(
      'DATABASE_URL environment variable is missing. Configure your Neon PostgreSQL connection string in .env or Render Environment Variables.'
    );
  }

  let isLocalHost = false;
  try {
    const parsed = new URL(config.databaseUrl);
    isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname);
  } catch {
    isLocalHost = false;
  }

  return {
    connectionString: config.databaseUrl,
    ssl: isLocalHost ? false : { rejectUnauthorized: true },
    max: Number(process.env.PG_POOL_MAX) || 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 30000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
  };
}

let pool = null;

function getPool() {
  if (!pool) {
    pool = new Pool(buildPoolConfig());
    pool.on('error', (err) => {
      console.error('[PostgreSQL Pool Error]', err.message);
    });
  }
  return pool;
}

function getClientOrPool() {
  const store = txStorage.getStore();
  return store?.client || getPool();
}

async function query(text, params = []) {
  const executor = getClientOrPool();
  return executor.query(text, params);
}

async function queryAll(text, params = []) {
  const result = await query(text, params);
  return result.rows;
}

async function queryOne(text, params = []) {
  const result = await query(text, params);
  return result.rows[0] || null;
}

async function execute(text, params = []) {
  const result = await query(text, params);
  return { rowCount: result.rowCount, rows: result.rows };
}

/**
 * Runs an async callback inside a PostgreSQL transaction using AsyncLocalStorage
 * so all nested query/queryOne/queryAll/execute calls automatically share the
 * same dedicated client and remain safe under concurrent requests.
 */
async function runTransaction(fn) {
  const existing = txStorage.getStore();
  if (existing?.client) {
    // Reuse active transaction context if already inside runTransaction
    return fn(existing.client);
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await txStorage.run({ client }, () => fn(client));
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback errors if connection was already broken
    }
    throw err;
  } finally {
    client.release();
  }
}

async function testConnection() {
  const row = await queryOne('SELECT NOW() AS server_time, current_database() AS database_name');
  return row;
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

function safeJsonParse(str, fallback = null) {
  if (str === null || str === undefined || str === '') return fallback;
  if (typeof str === 'object') return str;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

module.exports = {
  getPool,
  query,
  queryAll,
  queryOne,
  execute,
  runTransaction,
  testConnection,
  closePool,
  safeJsonParse,
};
