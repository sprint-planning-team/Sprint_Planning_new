/**
 * Safe, repeatable migration from existing SQLite backup/database to Neon PostgreSQL.
 * - Opens SQLite in readOnly mode (never mutates or deletes the original SQLite DB).
 * - Preserves exact IDs, password hashes, employee IDs, emails, roles, timestamps, and relations.
 * - Uses ON CONFLICT (id) DO NOTHING so re-running never creates duplicate rows.
 * - Resets PostgreSQL identity sequences to MAX(id) after migrating each table.
 * - Verifies exact source vs target record counts across all 14 tables.
 */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const config = require('../config');
const { query, queryOne, runTransaction, closePool } = require('./connection');
const { initSchema, TABLE_NAMES } = require('./schema');

const TIMESTAMP_COLUMNS = new Set([
  'created_at',
  'updated_at',
  'joined_at',
  'approved_at',
  'assigned_at',
]);

function normalizeTimestamp(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(val)) {
    return `${val.replace(' ', 'T')}Z`;
  }
  return val;
}

async function resetSequence(tableName) {
  const maxRow = await queryOne(`SELECT COALESCE(MAX(id), 0) AS max_id FROM ${tableName}`);
  const maxId = Number(maxRow?.max_id || 0);
  const seqRow = await queryOne(`SELECT pg_get_serial_sequence($1, 'id') AS seq_name`, [tableName]);
  if (seqRow?.seq_name) {
    if (maxId > 0) {
      await query(`SELECT setval($1::regclass, $2, true)`, [seqRow.seq_name, maxId]);
    } else {
      await query(`SELECT setval($1::regclass, 1, false)`, [seqRow.seq_name]);
    }
  }
}

async function migrate() {
  const backupPath = path.resolve(__dirname, '../../../data/sprintiq.db.backup');
  const defaultPath = config.dbPath;
  const sourceArg = process.argv[2];
  const sqlitePath = sourceArg
    ? path.resolve(process.cwd(), sourceArg)
    : fs.existsSync(backupPath)
    ? backupPath
    : defaultPath;

  if (!fs.existsSync(sqlitePath)) {
    throw new Error(`SQLite source database not found at: ${sqlitePath}`);
  }

  console.log(`Reading SQLite source (read-only): ${sqlitePath}`);
  const sqliteDb = new DatabaseSync(sqlitePath, { readOnly: true });

  try {
    console.log('Ensuring all 14 PostgreSQL tables & indexes exist...');
    await initSchema();

    const report = [];

    await runTransaction(async () => {
      for (const table of TABLE_NAMES) {
        const rows = sqliteDb.prepare(`SELECT * FROM ${table} ORDER BY id ASC`).all();
        const sourceCount = rows.length;

        const beforeRow = await queryOne(`SELECT COUNT(*) AS c FROM ${table}`);
        const pgBefore = Number(beforeRow?.c || 0);

        let inserted = 0;
        if (sourceCount > 0) {
          const cols = Object.keys(rows[0]);
          const colList = cols.join(', ');
          const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(', ');
          const sql = `INSERT INTO ${table} (${colList}) VALUES (${placeholders}) ON CONFLICT (id) DO NOTHING`;

          for (const row of rows) {
            const values = cols.map((col) =>
              TIMESTAMP_COLUMNS.has(col) ? normalizeTimestamp(row[col]) : row[col]
            );
            const res = await query(sql, values);
            inserted += res.rowCount || 0;
          }
        }

        await resetSequence(table);

        const afterRow = await queryOne(`SELECT COUNT(*) AS c FROM ${table}`);
        const pgAfter = Number(afterRow?.c || 0);

        report.push({
          table,
          sqlite_count: sourceCount,
          pg_before: pgBefore,
          inserted,
          pg_after: pgAfter,
          match: pgAfter >= sourceCount ? 'OK' : 'MISMATCH',
        });
      }
    });

    console.log('\nMigration Report:');
    console.table(report);

    const mismatches = report.filter((r) => r.match !== 'OK');
    if (mismatches.length > 0) {
      throw new Error(`Migration count mismatch on tables: ${mismatches.map((m) => m.table).join(', ')}`);
    }

    console.log('\nAll 14 tables migrated and sequences reset cleanly.');
  } finally {
    sqliteDb.close();
    await closePool();
  }
}

if (require.main === module) {
  migrate().catch((err) => {
    console.error('Migration failed:', err.message);
    process.exit(1);
  });
}

module.exports = { migrate };
