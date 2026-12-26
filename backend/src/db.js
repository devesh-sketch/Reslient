const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const { DELIVERY_OPTIONS, findBlockInfo } = require('./data/ruralAreas');

const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'rural_edelivery.db');
const db = new DatabaseSync(dbPath);

db.exec(`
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
`);

function ensureTableColumns(tableName, cols) {
  const existingCols = db
    .prepare(`PRAGMA table_info('${tableName}')`)
    .all()
    .map((c) => c.name);
  for (const [col, def] of cols) {
    if (!existingCols.includes(col)) {
      db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${col} ${def};`);
    }
  }
}

ensureTableColumns('partners', [['active_session_id', "TEXT NOT NULL DEFAULT ''"]]);
ensureTableColumns('sender_accounts', [['active_session_id', "TEXT NOT NULL DEFAULT ''"]]);
ensureTableColumns('deliveries', [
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

function randomDigits(len) {
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += Math.floor(Math.random() * 10);
  }
  return out;
}

function cleanupDefaultSeededOrders() {
  db.prepare(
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
  ).run();
}

function seedDemoPartner() {
  const demoPhone = '9876543210';
  const existing = db.prepare('SELECT id FROM partners WHERE phone = ?').get(demoPhone);
  if (existing) {
    return;
  }

  const hash = bcrypt.hashSync('demo1234', 10);
  const allOptionIds = JSON.stringify(DELIVERY_OPTIONS.map((o) => o.id));
  const result = db
    .prepare(
      `INSERT INTO partners (partner_code, full_name, phone, password_hash, vehicle_type, vehicle_number, id_last4, is_verified, enabled_options_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
    )
    .run('RDP-1001', 'Ramesh Kumar', demoPhone, hash, 'Two-Wheeler / Bike', 'UP-65-AB-4821', '4912', allOptionIds);

  const partnerId = result.lastInsertRowid;
  db.prepare(
    `INSERT INTO partner_areas (partner_id, state, district, block, pincode, villages_json, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 1)`
  ).run(
    partnerId,
    'Uttar Pradesh',
    'Varanasi',
    'Pindra',
    '221206',
    JSON.stringify(['Pindra Bazar', 'Phoolpur', 'Sindhora', 'Mangari'])
  );
}

function seedDemoDealer() {
  const demoPhone = '9811223344';
  const existing = db.prepare('SELECT id FROM sender_accounts WHERE phone = ?').get(demoPhone);
  if (existing) return;

  const hash = bcrypt.hashSync('dealer1234', 10);
  db.prepare(
    `INSERT INTO sender_accounts (
      user_code, account_type, full_name, shop_name, phone, password_hash,
      pickup_address, default_state, default_district, default_block
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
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

seedDemoPartner();
seedDemoDealer();
cleanupDefaultSeededOrders();

module.exports = {
  db,
  normalizePhone,
  randomDigits,
};
