const mysql = require('mysql2/promise');
const { Pool, Client, types } = require('pg');
const fs = require('fs');
const path = require('path');
const embeddedDb = require('./embeddedDb');

// Load local env files safely without overriding existing platform/Vercel env vars
const dotenv = require('dotenv');
[
  path.resolve(__dirname, '../../../.env.local'),
  path.resolve(__dirname, '../../../.env'),
  path.resolve(__dirname, '../../.env.local'),
  path.resolve(__dirname, '../../.env')
].forEach((envPath) => {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
});

// Return Postgres BIGINT (OID 20, e.g. COUNT(*)) as JS integer to match MySQL/embedded behaviour
types.setTypeParser(20, (val) => (val === null ? null : parseInt(val, 10)));
// Return Postgres NUMERIC/DECIMAL (OID 1700) as JS float so charts and price totals stay numeric
types.setTypeParser(1700, (val) => (val === null ? null : parseFloat(val)));

let attachDatabasePool = null;
try {
  ({ attachDatabasePool } = require('@vercel/functions'));
} catch (_) {
  attachDatabasePool = null;
}

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'mahalaxmi_novelties',
  waitForConnections: true,
  connectionLimit: 15,
  queueLimit: 0,
  multipleStatements: true,
  charset: 'utf8mb4',
  connectTimeout: 4000
};

let pool = null;
let pgPool = null;
let dbEngine = 'embedded'; // 'postgres' | 'mysql' | 'embedded'
let isConnected = false;
let usingFallback = false;
let initPromise = null;

function getPostgresConnectionString({ unpooled = false } = {}) {
  if (unpooled) {
    return (
      process.env.DATABASE_URL_UNPOOLED ||
      process.env.POSTGRES_URL_NON_POOLING ||
      process.env.DATABASE_URL ||
      process.env.POSTGRES_URL ||
      ''
    ).trim();
  }
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING ||
    ''
  ).trim();
}

function normalizePgConnectionString(connectionString) {
  return String(connectionString || '').replace(/([?&])sslmode=require\b/i, '$1sslmode=verify-full');
}

function getPgPoolConfig(connectionString) {
  const normalizedUrl = normalizePgConnectionString(connectionString);
  return {
    connectionString: normalizedUrl,
    max: process.env.VERCEL ? 5 : 15,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
    ...(normalizedUrl.includes('sslmode=disable') ? { ssl: false } : {})
  };
}

function replacePositionalPlaceholders(sql) {
  let idx = 0;
  let inSingle = false;
  let inDouble = false;
  let out = '';

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && !inDouble) {
      if (inSingle && sql[i + 1] === "'") {
        out += "''";
        i++;
        continue;
      }
      inSingle = !inSingle;
      out += ch;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      out += ch;
    } else if (ch === '?' && !inSingle && !inDouble) {
      idx += 1;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }

  return out;
}

function translateSqlForPostgres(rawSql) {
  let sql = String(rawSql || '').trim();

  // Compatibility rewrites from existing MySQL controller SQL
  sql = sql
    .replace(/DATE\(created_at\)\s*=\s*CURDATE\(\)/gi, 'created_at::date = CURRENT_DATE')
    .replace(
      /DATE_SUB\(CURDATE\(\),\s*INTERVAL\s+(\d+)\s+(DAY|MONTH|YEAR)\)/gi,
      (_, count, unit) => `(CURRENT_DATE - INTERVAL '${count} ${unit.toLowerCase()}s')`
    )
    .replace(/DATE_FORMAT\(([^,]+),\s*'%b %Y'\)/gi, "TO_CHAR($1, 'Mon YYYY')")
    .replace(/DATE_FORMAT\(([^,]+),\s*'%Y-%m'\)/gi, "TO_CHAR($1, 'YYYY-MM')")
    .replace(/DATE_FORMAT\(([^,]+),\s*'%d %b'\)/gi, "TO_CHAR($1, 'DD Mon')")
    .replace(/DATE_FORMAT\(([^,]+),\s*'%Y-%m-%d'\)/gi, "TO_CHAR($1, 'YYYY-MM-DD')")
    .replace(
      /ON DUPLICATE KEY UPDATE\s+setting_value\s*=\s*VALUES\(setting_value\)/gi,
      'ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value'
    )
    .replace(/ON DUPLICATE KEY UPDATE\s+user_id\s*=\s*user_id/gi, 'ON CONFLICT (user_id) DO NOTHING')
    .replace(
      /ON DUPLICATE KEY UPDATE\s+shop_name\s*=\s*VALUES\(shop_name\),\s*gst_number\s*=\s*VALUES\(gst_number\)/gi,
      'ON CONFLICT (user_id) DO UPDATE SET shop_name = EXCLUDED.shop_name, gst_number = EXCLUDED.gst_number'
    )
    .replace(/\bLIKE\s+\?/gi, 'ILIKE ?');

  sql = replacePositionalPlaceholders(sql);

  const isSelect = /^(SELECT|WITH|SHOW|EXPLAIN)\b/i.test(sql);
  const isInsert = /^INSERT\b/i.test(sql);

  if (isInsert && !/\bRETURNING\b/i.test(sql)) {
    sql = `${sql.replace(/;+$/, '')} RETURNING *`;
  }

  return { sql, isSelect, isInsert };
}

function normalizePgError(err) {
  if (err && err.code === '23505') {
    err.pgCode = '23505';
    err.code = 'ER_DUP_ENTRY';
  }
  return err;
}

function formatPgResult(pgRes, { isSelect }) {
  if (isSelect) {
    return pgRes.rows || [];
  }
  return {
    insertId: pgRes.rows?.[0]?.id ?? null,
    affectedRows: pgRes.rowCount ?? 0,
    rows: pgRes.rows || []
  };
}

async function seedCatalogFromJson(client) {
  const jsonPath = path.resolve(__dirname, '../../data/db.json');
  if (!fs.existsSync(jsonPath)) return;

  const prodCountRes = await client.query('SELECT COUNT(*)::int AS cnt FROM products');
  if ((prodCountRes.rows[0]?.cnt || 0) > 0) return;

  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));

  if (Array.isArray(data.categories)) {
    for (const c of data.categories) {
      await client.query(
        `INSERT INTO categories (id, name_en, name_kn, slug, description_en, description_kn, image_url, display_order, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO NOTHING`,
        [c.id, c.name_en, c.name_kn, c.slug, c.description_en || null, c.description_kn || null, c.image_url || null, c.display_order || 0, c.is_active !== false]
      );
    }
  }

  if (Array.isArray(data.products)) {
    for (const p of data.products) {
      await client.query(
        `INSERT INTO products (id, category_id, sku, name_en, name_kn, description_en, description_kn, retail_price, wholesale_price, moq, weight_grams, purity_finish, is_active, is_featured)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT (sku) DO NOTHING`,
        [
          p.id,
          p.category_id,
          p.sku,
          p.name_en,
          p.name_kn || p.name_en,
          p.description_en || null,
          p.description_kn || null,
          Number(p.retail_price),
          Number(p.wholesale_price),
          Number(p.moq || p.min_order_qty || 1),
          p.weight_grams != null ? Number(p.weight_grams) : null,
          p.purity_finish || null,
          p.is_active !== false,
          Boolean(p.is_featured)
        ]
      );
    }
  }

  if (Array.isArray(data.product_images)) {
    for (const img of data.product_images) {
      await client.query(
        `INSERT INTO product_images (id, product_id, image_url, is_primary, display_order)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO NOTHING`,
        [img.id, img.product_id, img.image_url, Boolean(img.is_primary), Number(img.display_order || 0)]
      );
    }
  }

  if (Array.isArray(data.inventory)) {
    for (const inv of data.inventory) {
      await client.query(
        `INSERT INTO inventory (id, product_id, physical_stock, reserved_stock, low_stock_threshold)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (product_id) DO NOTHING`,
        [inv.id, inv.product_id, Number(inv.physical_stock || 0), Number(inv.reserved_stock || 0), Number(inv.low_stock_threshold || 5)]
      );
    }
  }

  for (const tbl of ['categories', 'products', 'product_images', 'inventory', 'product_variants']) {
    await client.query(
      `SELECT setval(pg_get_serial_sequence('${tbl}', 'id'), COALESCE((SELECT MAX(id) FROM ${tbl}), 1), true)`
    );
  }
  console.log(`✅ Imported ${data.products?.length || 0} products & inventory into Neon PostgreSQL.`);
}

async function runPostgresSchemaAndSeed(force = false) {
  const unpooledUrl = getPostgresConnectionString({ unpooled: true });
  if (!unpooledUrl) return;

  const client = new Client(getPgPoolConfig(unpooledUrl));
  await client.connect();
  try {
    let needsSchema = force;
    if (!needsSchema) {
      const checkRes = await client.query(`
        SELECT COUNT(*)::int AS cnt
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name IN ('users', 'categories', 'products', 'orders', 'delivery_pincodes', 'business_settings', 'notifications')
      `);
      const catCountRes = checkRes.rows[0]?.cnt >= 7
        ? await client.query('SELECT COUNT(*)::int AS cnt FROM categories').catch(() => ({ rows: [{ cnt: 0 }] }))
        : { rows: [{ cnt: 0 }] };
      const prodCountRes = checkRes.rows[0]?.cnt >= 7
        ? await client.query('SELECT COUNT(*)::int AS cnt FROM products').catch(() => ({ rows: [{ cnt: 0 }] }))
        : { rows: [{ cnt: 0 }] };

      if (checkRes.rows[0]?.cnt >= 7 && catCountRes.rows[0]?.cnt > 0 && prodCountRes.rows[0]?.cnt > 0) {
        return;
      }
      needsSchema = checkRes.rows[0]?.cnt < 7 || catCountRes.rows[0]?.cnt === 0;
    }

    const schemaPath = path.resolve(__dirname, '../../../database/schema_postgres.sql');
    const seedPath = path.resolve(__dirname, '../../../database/seed_postgres.sql');

    if (needsSchema && fs.existsSync(schemaPath)) {
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
      await client.query(schemaSql);
      console.log('✅ Neon PostgreSQL schema synchronized (19 tables).');
    }
    if (needsSchema && fs.existsSync(seedPath)) {
      const seedSql = fs.readFileSync(seedPath, 'utf8');
      await client.query(seedSql);
      console.log('✅ Neon PostgreSQL core seed data verified.');
    }

    await seedCatalogFromJson(client);
  } finally {
    await client.end().catch(() => {});
  }
}

function getPool() {
  if (dbEngine === 'postgres' && pgPool) {
    return pgPool;
  }
  if (!pool && !usingFallback) {
    try {
      pool = mysql.createPool(dbConfig);
    } catch (e) {
      console.warn('MySQL pool creation warning:', e.message);
    }
  }
  return pool;
}

/**
 * Execute parameterized query against active database (Neon Postgres, MySQL, or Embedded JSON store)
 */
async function query(sql, params = []) {
  await ensureDbInitialized();
  if (isConnected && !usingFallback) {
    if (dbEngine === 'postgres' && pgPool) {
      const translated = translateSqlForPostgres(sql);
      try {
        const res = await pgPool.query(translated.sql, params);
        return formatPgResult(res, translated);
      } catch (err) {
        throw normalizePgError(err);
      }
    }
    if (pool) {
      const [rows] = await pool.execute(sql, params);
      return rows;
    }
  }
  return embeddedDb.executeQuery(sql, params);
}

/**
 * Execute raw SQL (schema/seed scripts)
 */
async function rawQuery(sql) {
  await ensureDbInitialized();
  if (isConnected && !usingFallback) {
    if (dbEngine === 'postgres' && pgPool) {
      const res = await pgPool.query(sql);
      return res;
    }
    if (pool) {
      const [result] = await pool.query(sql);
      return result;
    }
  }
  return embeddedDb.executeQuery(sql);
}

/**
 * Get connection for manual transaction handling
 */
async function getConnection() {
  await ensureDbInitialized();
  if (isConnected && !usingFallback) {
    if (dbEngine === 'postgres' && pgPool) {
      const client = await pgPool.connect();
      let inTx = false;
      return {
        beginTransaction: async () => {
          inTx = true;
          await client.query('BEGIN');
        },
        execute: async (sql, params = []) => {
          const translated = translateSqlForPostgres(sql);
          try {
            const res = await client.query(translated.sql, params);
            return [formatPgResult(res, translated)];
          } catch (err) {
            throw normalizePgError(err);
          }
        },
        query: async (sql, params = []) => {
          const translated = translateSqlForPostgres(sql);
          try {
            const res = await client.query(translated.sql, params);
            return [formatPgResult(res, translated)];
          } catch (err) {
            throw normalizePgError(err);
          }
        },
        commit: async () => {
          if (inTx) {
            inTx = false;
            await client.query('COMMIT');
          }
        },
        rollback: async () => {
          if (inTx) {
            inTx = false;
            await client.query('ROLLBACK');
          }
        },
        release: () => {
          client.release();
        }
      };
    }
    if (pool) {
      return await pool.getConnection();
    }
  }
  return embeddedDb.createEmbeddedConnection();
}

async function ensureConfiguredOwnerFromEnv() {
  const ownerEmail = String(process.env.OWNER_EMAIL || '').trim().toLowerCase();
  const ownerHashEnv = String(process.env.OWNER_PASSWORD_HASH || '').trim();
  const ownerPassEnv = String(process.env.OWNER_PASSWORD || '').trim();
  if (!ownerEmail) return;

  try {
    if (dbEngine !== 'embedded') {
      // Strictly ensure only OWNER_EMAIL holds admin privileges when configured
      await query("UPDATE users SET role = 'customer' WHERE role = 'admin' AND LOWER(email) != ?", [ownerEmail]);
    }

    const existing = await query('SELECT id, role, password_hash, is_active FROM users WHERE LOWER(email) = ?', [ownerEmail]);
    const bcrypt = require('bcryptjs');
    const crypto = require('crypto');
    const hasConfiguredPassword = Boolean(ownerHashEnv || ownerPassEnv);
    const hash = ownerHashEnv || (ownerPassEnv ? bcrypt.hashSync(ownerPassEnv, 10) : bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10));

    if (existing && existing.length > 0) {
      const userRow = existing[0];
      if (hasConfiguredPassword) {
        const passwordMatches = ownerPassEnv
          ? (userRow.password_hash ? bcrypt.compareSync(ownerPassEnv, userRow.password_hash) : false)
          : (userRow.password_hash === ownerHashEnv);
        if (userRow.role !== 'admin' || !passwordMatches || !userRow.is_active) {
          await query(
            "UPDATE users SET role = 'admin', password_hash = ?, is_active = TRUE WHERE id = ?",
            [hash, userRow.id]
          );
        }
      } else if (userRow.role !== 'admin' || !userRow.is_active) {
        if (dbEngine !== 'embedded') {
          await query("UPDATE users SET role = 'admin', is_active = TRUE WHERE id = ?", [userRow.id]);
        }
      }
    } else {
      const ownerName = String(process.env.OWNER_NAME || 'Manoharsingh P. Rathore').trim();
      const ownerPhone = String(process.env.OWNER_PHONE || '9481242188').trim();
      await query(
        `INSERT INTO users (full_name, username, email, phone, password_hash, role, account_type, is_active)
         VALUES (?, ?, ?, ?, ?, 'admin', 'wholesale', TRUE)`,
        [ownerName, 'proprietor', ownerEmail, ownerPhone, hash]
      );
    }
  } catch (ownerErr) {
    console.warn('Owner env sync notice:', ownerErr.message);
  }
}

/**
 * Initialize Database once (safe for both standalone server and Vercel serverless functions)
 */
async function initDatabase(options = {}) {
  const { forceMigrations = false } = options;
  if (initPromise && !forceMigrations) return initPromise;

  initPromise = (async () => {
    // 1. Prefer Neon Lakebase PostgreSQL when DATABASE_URL is configured
    const pgUrl = getPostgresConnectionString({ unpooled: false });
    if (pgUrl) {
      try {
        await runPostgresSchemaAndSeed(forceMigrations || process.env.FORCE_SCHEMA_SYNC === 'true');
        if (!pgPool) {
          pgPool = new Pool(getPgPoolConfig(pgUrl));
          if (attachDatabasePool) {
            attachDatabasePool(pgPool);
          }
        }
        await pgPool.query('SELECT 1');
        dbEngine = 'postgres';
        isConnected = true;
        usingFallback = false;
        console.log('🟢 Connected to Neon PostgreSQL (Lakebase Postgres) via DATABASE_URL.');
        await ensureConfiguredOwnerFromEnv();
        return true;
      } catch (pgErr) {
        console.warn('⚠️ Neon PostgreSQL connection failed, checking fallbacks:', pgErr.message);
        if (pgPool) {
          await pgPool.end().catch(() => {});
          pgPool = null;
        }
      }
    }

    // 2. On Vercel serverless without MySQL or Postgres available, activate embedded JSON store
    if (process.env.VERCEL && (!process.env.DB_HOST || process.env.DB_HOST === 'localhost')) {
      dbEngine = 'embedded';
      isConnected = false;
      usingFallback = true;
      embeddedDb.loadDb();
      return true;
    }

    // 3. Fallback to local MySQL when configured
    try {
      const rootConnection = await mysql.createConnection({
        host: dbConfig.host,
        port: dbConfig.port,
        user: dbConfig.user,
        password: dbConfig.password,
        multipleStatements: true,
        connectTimeout: 4000
      });

      await rootConnection.query(
        `CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
      );
      await rootConnection.end();

      pool = mysql.createPool(dbConfig);
      dbEngine = 'mysql';
      isConnected = true;
      usingFallback = false;

      const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
      const seedPath = path.resolve(__dirname, '../../../database/seed.sql');

      if (fs.existsSync(schemaPath)) {
        const schemaSql = fs.readFileSync(schemaPath, 'utf8');
        await pool.query(schemaSql);
        console.log('✅ MySQL schema executed.');
      }

      const safeAlterStatements = [
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(60) NULL UNIQUE AFTER full_name`,
        `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS channel VARCHAR(30) DEFAULT 'in_app' AFTER type`,
        `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS recipient VARCHAR(191) NULL AFTER channel`,
        `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS status VARCHAR(40) DEFAULT 'logged' AFTER recipient`,
        `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS provider VARCHAR(80) NULL AFTER status`,
        `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS preview_url TEXT NULL AFTER provider`
      ];
      for (const stmt of safeAlterStatements) {
        try {
          await pool.query(stmt);
        } catch (_) {}
      }

      if (fs.existsSync(seedPath)) {
        const seedSql = fs.readFileSync(seedPath, 'utf8');
        await pool.query(seedSql);
        console.log('✅ MySQL seed data verified.');
      }

      await ensureConfiguredOwnerFromEnv();
      return true;
    } catch (error) {
      dbEngine = 'embedded';
      isConnected = false;
      usingFallback = true;
      embeddedDb.loadDb();
      console.warn('⚠️ External SQL DB unavailable (' + error.message + '). Activated zero-config embedded persistent database.');
      return true;
    }
  })();

  return initPromise;
}

async function ensureDbInitialized() {
  if (!isConnected && !usingFallback) {
    await initDatabase();
  }
}

module.exports = {
  getPool,
  query,
  rawQuery,
  getConnection,
  initDatabase,
  ensureDbInitialized,
  runPostgresSchemaAndSeed,
  getDbEngine: () => dbEngine,
  isDbConnected: () => isConnected,
  isUsingFallback: () => usingFallback,
  isUsingEmbeddedDb: () => usingFallback
};
