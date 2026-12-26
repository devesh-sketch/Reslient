const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const { DELIVERY_OPTIONS } = require('./data/ruralAreas');

const databaseUrl = String(process.env.DATABASE_URL || '').trim();
const isPostgres = Boolean(databaseUrl);

let sqliteDb = null;
let pgPool = null;
let initPromise = null;

if (isPostgres) {
  const isLocalPg = /localhost|127\.0\.0\.1/i.test(databaseUrl);
  const disableSsl = /sslmode=disable/i.test(databaseUrl) || process.env.PGSSLMODE === 'disable';
  pgPool = new Pool({
    connectionString: databaseUrl,
    ssl: isLocalPg || disableSsl ? false : { rejectUnauthorized: false },
  });
} else {
  const dataDir = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(__dirname, '..', 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, 'rural_edelivery.db');
  sqliteDb = new DatabaseSync(dbPath);
}

/**
 * Convert `?` placeholders and SQLite `datetime('now')` calls to PostgreSQL syntax.
 */
function toPgSql(sql) {
  let out = '';
  let inSingleQuote = false;
  let paramIndex = 1;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== '\\') {
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === '?' && !inSingleQuote) {
      out += `$${paramIndex}`;
      paramIndex += 1;
    } else {
      out += ch;
    }
  }

  return out.replace(/datetime\(\s*'now'\s*\)/gi, 'CURRENT_TIMESTAMP');
}

async function queryOne(sql, ...params) {
  if (isPostgres) {
    const res = await pgPool.query(toPgSql(sql), params);
    return res.rows[0] || null;
  }
  return sqliteDb.prepare(sql).get(...params) || null;
}

async function queryAll(sql, ...params) {
  if (isPostgres) {
    const res = await pgPool.query(toPgSql(sql), params);
    return res.rows;
  }
  return sqliteDb.prepare(sql).all(...params);
}

async function execute(sql, ...params) {
  if (isPostgres) {
    let pgSql = toPgSql(sql).trim().replace(/;+$/, '');
    const isInsert = /^\s*INSERT\s+/i.test(pgSql);
    if (isInsert && !/\bRETURNING\b/i.test(pgSql)) {
      pgSql += ' RETURNING id';
    }
    const res = await pgPool.query(pgSql, params);
    return {
      lastInsertRowid: isInsert ? res.rows[0]?.id ?? null : null,
      changes: res.rowCount ?? 0,
    };
  }
  const res = sqliteDb.prepare(sql).run(...params);
  return {
    lastInsertRowid: res.lastInsertRowid !== undefined ? Number(res.lastInsertRowid) : null,
    changes: res.changes ?? 0,
  };
}

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function ensureSqliteColumns(tableName, cols) {
  const existingCols = sqliteDb
    .prepare(`PRAGMA table_info('${tableName}')`)
    .all()
    .map((c) => c.name);
  for (const [col, def] of cols) {
    if (!existingCols.includes(col)) {
      sqliteDb.exec(`ALTER TABLE ${tableName} ADD COLUMN ${col} ${def};`);
    }
  }
}

async function initPostgresSchema() {
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS partners (
      id SERIAL PRIMARY KEY,
      partner_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      vehicle_type TEXT NOT NULL DEFAULT 'Two-Wheeler / Bike',
      vehicle_number TEXT DEFAULT '',
      id_last4 TEXT DEFAULT '',
      is_verified INTEGER NOT NULL DEFAULT 1,
      enabled_options_json TEXT NOT NULL DEFAULT '[]',
      active_session_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
    );

    CREATE TABLE IF NOT EXISTS partner_areas (
      id SERIAL PRIMARY KEY,
      partner_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
      state TEXT NOT NULL,
      district TEXT NOT NULL,
      block TEXT NOT NULL,
      pincode TEXT DEFAULT '',
      villages_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')),
      UNIQUE(partner_id, state, district, block)
    );

    CREATE TABLE IF NOT EXISTS deliveries (
      id SERIAL PRIMARY KEY,
      tracking_code TEXT NOT NULL UNIQUE,
      state TEXT NOT NULL,
      district TEXT NOT NULL,
      block TEXT NOT NULL,
      village TEXT NOT NULL,
      pincode TEXT DEFAULT '',
      delivery_option_id TEXT NOT NULL,
      item_title TEXT NOT NULL,
      pickup_hub TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      distance_km DOUBLE PRECISION NOT NULL DEFAULT 4.5,
      weight_kg DOUBLE PRECISION NOT NULL DEFAULT 2.0,
      road_note TEXT NOT NULL DEFAULT 'Paved village link road',
      payment_mode TEXT NOT NULL DEFAULT 'COD',
      cod_amount INTEGER NOT NULL DEFAULT 0,
      payout_inr INTEGER NOT NULL DEFAULT 45,
      otp_code TEXT NOT NULL DEFAULT '4829',
      status TEXT NOT NULL DEFAULT 'AVAILABLE',
      partner_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
      accepted_at TEXT,
      delivered_at TEXT,
      created_at TEXT NOT NULL DEFAULT (to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')),
      sender_type TEXT NOT NULL DEFAULT 'PARTNER_HUB',
      sender_name TEXT NOT NULL DEFAULT '',
      sender_phone TEXT NOT NULL DEFAULT '',
      product_category TEXT NOT NULL DEFAULT 'General Parcel',
      quantity INTEGER NOT NULL DEFAULT 1,
      package_notes TEXT NOT NULL DEFAULT '',
      app_fee_inr INTEGER NOT NULL DEFAULT 0,
      total_service_fee_inr INTEGER NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT 'COD_CASH',
      payment_ref TEXT NOT NULL DEFAULT '',
      current_location TEXT NOT NULL DEFAULT '',
      location_updated_at TEXT,
      sender_account_id INTEGER,
      sender_user_code TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS sender_accounts (
      id SERIAL PRIMARY KEY,
      user_code TEXT NOT NULL UNIQUE,
      account_type TEXT NOT NULL DEFAULT 'DEALER',
      full_name TEXT NOT NULL,
      shop_name TEXT DEFAULT '',
      phone TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      pickup_address TEXT DEFAULT '',
      default_state TEXT DEFAULT '',
      default_district TEXT DEFAULT '',
      default_block TEXT DEFAULT '',
      active_session_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
    );

    CREATE TABLE IF NOT EXISTS app_migrations (
      id SERIAL PRIMARY KEY,
      key TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL DEFAULT (to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
    );
  `);

  await pgPool.query(`
    ALTER TABLE partners ADD COLUMN IF NOT EXISTS active_session_id TEXT NOT NULL DEFAULT '';
    ALTER TABLE sender_accounts ADD COLUMN IF NOT EXISTS active_session_id TEXT NOT NULL DEFAULT '';
  `);
}

function initSqliteSchema() {
  sqliteDb.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS partners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      vehicle_type TEXT NOT NULL DEFAULT 'Two-Wheeler / Bike',
      vehicle_number TEXT DEFAULT '',
      id_last4 TEXT DEFAULT '',
      is_verified INTEGER NOT NULL DEFAULT 1,
      enabled_options_json TEXT NOT NULL DEFAULT '[]',
      active_session_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS partner_areas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_id INTEGER NOT NULL,
      state TEXT NOT NULL,
      district TEXT NOT NULL,
      block TEXT NOT NULL,
      pincode TEXT DEFAULT '',
      villages_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE CASCADE,
      UNIQUE(partner_id, state, district, block)
    );

    CREATE TABLE IF NOT EXISTS deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tracking_code TEXT NOT NULL UNIQUE,
      state TEXT NOT NULL,
      district TEXT NOT NULL,
      block TEXT NOT NULL,
      village TEXT NOT NULL,
      pincode TEXT DEFAULT '',
      delivery_option_id TEXT NOT NULL,
      item_title TEXT NOT NULL,
      pickup_hub TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      distance_km REAL NOT NULL DEFAULT 4.5,
      weight_kg REAL NOT NULL DEFAULT 2.0,
      road_note TEXT NOT NULL DEFAULT 'Paved village link road',
      payment_mode TEXT NOT NULL DEFAULT 'COD',
      cod_amount INTEGER NOT NULL DEFAULT 0,
      payout_inr INTEGER NOT NULL DEFAULT 45,
      otp_code TEXT NOT NULL DEFAULT '4829',
      status TEXT NOT NULL DEFAULT 'AVAILABLE',
      partner_id INTEGER,
      accepted_at TEXT,
      delivered_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sender_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_code TEXT NOT NULL UNIQUE,
      account_type TEXT NOT NULL DEFAULT 'DEALER',
      full_name TEXT NOT NULL,
      shop_name TEXT DEFAULT '',
      phone TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      pickup_address TEXT DEFAULT '',
      default_state TEXT DEFAULT '',
      default_district TEXT DEFAULT '',
      default_block TEXT DEFAULT '',
      active_session_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  ensureSqliteColumns('partners', [['active_session_id', "TEXT NOT NULL DEFAULT ''"]]);
  ensureSqliteColumns('sender_accounts', [['active_session_id', "TEXT NOT NULL DEFAULT ''"]]);
  ensureSqliteColumns('deliveries', [
    ['sender_type', "TEXT NOT NULL DEFAULT 'PARTNER_HUB'"],
    ['sender_name', "TEXT NOT NULL DEFAULT ''"],
    ['sender_phone', "TEXT NOT NULL DEFAULT ''"],
    ['product_category', "TEXT NOT NULL DEFAULT 'General Parcel'"],
    ['quantity', 'INTEGER NOT NULL DEFAULT 1'],
    ['package_notes', "TEXT NOT NULL DEFAULT ''"],
    ['app_fee_inr', 'INTEGER NOT NULL DEFAULT 0'],
    ['total_service_fee_inr', 'INTEGER NOT NULL DEFAULT 0'],
    ['payment_method', "TEXT NOT NULL DEFAULT 'COD_CASH'"],
    ['payment_ref', "TEXT NOT NULL DEFAULT ''"],
    ['current_location', "TEXT NOT NULL DEFAULT ''"],
    ['location_updated_at', 'TEXT'],
    ['sender_account_id', 'INTEGER'],
    ['sender_user_code', "TEXT NOT NULL DEFAULT ''"],
  ]);
}

function randomDigits(len) {
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += Math.floor(Math.random() * 10);
  }
  return out;
}

/**
 * Strip formatting and optional +91 / 0 country-code prefixes from Indian mobile numbers.
 */
function normalizePhone(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length > 10) {
    if (digits.startsWith('0091') && digits.length === 14) {
      digits = digits.slice(4);
    } else if (digits.startsWith('91') && digits.length === 12) {
      digits = digits.slice(2);
    } else if (digits.startsWith('0') && digits.length === 11) {
      digits = digits.slice(1);
    }
  }
  return digits;
}

async function cleanupDefaultSeededOrders() {
  await execute(
    `DELETE FROM deliveries
     WHERE status = 'AVAILABLE'
       AND sender_type = 'PARTNER_HUB'
       AND item_title IN (
         'Solar Rechargeable LED Lantern & Phone Bank',
         'Urgent Tractor Fan Belt & Hardware Kit',
         'Hybrid Paddy Seed Pack (20 kg) & Micronutrient',
         'Essential Diabetes & BP Medicine Kit (Priority)',
         'Batch of 4 E-Commerce Parcels (CSC Sahayata Point)',
         'SHG Handmade Pickle Crates -> Block Hub'
       )`
  );
}

async function migrateClearDefaultOptionsOnce() {
  const key = 'default_options_cleared_v1';
  const done = await queryOne('SELECT id FROM app_migrations WHERE key = ?', key);
  if (done) return;

  await execute("UPDATE partners SET enabled_options_json = '[]'");
  await execute('INSERT INTO app_migrations (key) VALUES (?)', key);
}

async function seedDemoPartner() {
  const demoPhone = '9876543210';
  const existing = await queryOne('SELECT id FROM partners WHERE phone = ?', demoPhone);
  if (existing) return;

  const hash = bcrypt.hashSync('demo1234', 10);
  const defaultOptionIds = JSON.stringify([]);
  const result = await execute(
    `INSERT INTO partners (partner_code, full_name, phone, password_hash, vehicle_type, vehicle_number, id_last4, is_verified, enabled_options_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    'RDP-1001',
    'Ramesh Kumar',
    demoPhone,
    hash,
    'Two-Wheeler / Bike',
    'UP-65-AB-4821',
    '4912',
    defaultOptionIds
  );

  const partnerId = result.lastInsertRowid;
  await execute(
    `INSERT INTO partner_areas (partner_id, state, district, block, pincode, villages_json, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 1)`,
    partnerId,
    'Uttar Pradesh',
    'Varanasi',
    'Pindra',
    '221206',
    JSON.stringify(['Pindra Bazar', 'Phoolpur', 'Sindhora', 'Mangari'])
  );
}

async function seedDemoDealer() {
  const demoPhone = '9811223344';
  const existing = await queryOne('SELECT id FROM sender_accounts WHERE phone = ?', demoPhone);
  if (existing) return;

  const hash = bcrypt.hashSync('dealer1234', 10);
  await execute(
    `INSERT INTO sender_accounts (
      user_code, account_type, full_name, shop_name, phone, password_hash,
      pickup_address, default_state, default_district, default_block
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    'DLR-1001',
    'DEALER',
    'Mohan Gupta',
    'Kisan Agro Center',
    demoPhone,
    hash,
    'Main Mandi Road, Near Bus Stand, Pindra Bazar',
    'Uttar Pradesh',
    'Varanasi',
    'Pindra'
  );
}

async function initDb() {
  if (!initPromise) {
    initPromise = (async () => {
      if (isPostgres) {
        await initPostgresSchema();
      } else {
        initSqliteSchema();
      }
      await seedDemoPartner();
      await seedDemoDealer();
      await cleanupDefaultSeededOrders();
      await migrateClearDefaultOptionsOnce();
    })();
  }
  return initPromise;
}

module.exports = {
  isPostgres,
  initDb,
  queryOne,
  queryAll,
  execute,
  asyncHandler,
  normalizePhone,
  randomDigits,
};
