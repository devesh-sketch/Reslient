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

const SAMPLE_TEMPLATES = [
  {
    delivery_option_id: 'doorstep_parcel',
    item_title: 'Solar Rechargeable LED Lantern & Phone Bank',
    pickup_hub_suffix: 'Block Parcel Hub',
    customer_name: 'Sunita Devi',
    distance_km: 5.4,
    weight_kg: 1.8,
    road_note: 'Paved Panchayat road up to village chauk',
    payment_mode: 'COD',
    cod_amount: 899,
    payout_inr: 52,
  },
  {
    delivery_option_id: 'block_express',
    item_title: 'Urgent Tractor Fan Belt & Hardware Kit',
    pickup_hub_suffix: 'Block Bazaar Dispatch',
    customer_name: 'Mahendra Singh',
    distance_km: 3.8,
    weight_kg: 3.2,
    road_note: 'Main Block road, fast handover',
    payment_mode: 'PREPAID',
    cod_amount: 0,
    payout_inr: 80,
  },
  {
    delivery_option_id: 'agri_supply',
    item_title: 'Hybrid Paddy Seed Pack (20 kg) & Micronutrient',
    pickup_hub_suffix: 'Block Krishi Kendra',
    customer_name: 'Harishchandra Patel',
    distance_km: 8.6,
    weight_kg: 22.0,
    road_note: 'Last 600m kachcha farm track (bike/e-rickshaw ok)',
    payment_mode: 'COD',
    cod_amount: 1650,
    payout_inr: 135,
  },
  {
    delivery_option_id: 'rural_pharmacy',
    item_title: 'Essential Diabetes & BP Medicine Kit (Priority)',
    pickup_hub_suffix: 'Block CHC Medical Counter',
    customer_name: 'Kamla Verma',
    distance_km: 4.2,
    weight_kg: 0.6,
    road_note: 'Priority medical drop near Primary School',
    payment_mode: 'PREPAID',
    cod_amount: 0,
    payout_inr: 70,
  },
  {
    delivery_option_id: 'hub_pickup',
    item_title: 'Batch of 4 E-Commerce Parcels (CSC Sahayata Point)',
    pickup_hub_suffix: 'Block Consolidation Center',
    customer_name: 'Gram CSC - Rajesh Kirana',
    distance_km: 6.9,
    weight_kg: 9.5,
    road_note: 'Single drop at Panchayat CSC / Kirana store',
    payment_mode: 'PREPAID',
    cod_amount: 0,
    payout_inr: 112,
  },
  {
    delivery_option_id: 'mandi_reverse',
    item_title: 'SHG Handmade Pickle Crates -> Block Hub',
    pickup_hub_suffix: 'Village Mahila SHG Center',
    customer_name: 'Block Mandi Dispatch Desk',
    distance_km: 7.3,
    weight_kg: 15.0,
    road_note: 'Pickup from village SHG & drop at Block Hub',
    payment_mode: 'PREPAID',
    cod_amount: 0,
    payout_inr: 95,
  },
];

function ensureBlockOrdersSeeded(state, district, block) {
  if (!state || !district || !block) return;

  const existing = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM deliveries
       WHERE lower(state) = lower(?) AND lower(district) = lower(?) AND lower(block) = lower(?) AND status = 'AVAILABLE'`
    )
    .get(state, district, block);

  if (existing && existing.cnt >= 4) return;

  const blockInfo = findBlockInfo(state, district, block);
  const villages = blockInfo?.villages?.length ? blockInfo.villages : [`${block} Khas`, `${block} Purwa`, `${block} Bazar`, `${block} Colony`];
  const pincode = blockInfo?.pincode || '221001';

  const insertStmt = db.prepare(`
    INSERT INTO deliveries (
      tracking_code, state, district, block, village, pincode,
      delivery_option_id, item_title, pickup_hub, customer_name, customer_phone,
      distance_km, weight_kg, road_note, payment_mode, cod_amount, payout_inr, otp_code, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'AVAILABLE')
  `);

  SAMPLE_TEMPLATES.forEach((tpl, idx) => {
    const village = villages[idx % villages.length];
    const trackingCode = `RDL-${randomDigits(6)}`;
    const pickupHub =
      tpl.delivery_option_id === 'mandi_reverse'
        ? `${village} SHG Collection Point`
        : `${block} ${tpl.pickup_hub_suffix}`;
    const phone = `98${randomDigits(8)}`;
    const otp = String(1000 + Math.floor(Math.random() * 9000));

    insertStmt.run(
      trackingCode,
      blockInfo ? blockInfo.state : state,
      blockInfo ? blockInfo.district : district,
      blockInfo ? blockInfo.block : block,
      village,
      pincode,
      tpl.delivery_option_id,
      tpl.item_title,
      pickupHub,
      tpl.customer_name,
      phone,
      tpl.distance_km,
      tpl.weight_kg,
      tpl.road_note,
      tpl.payment_mode,
      tpl.cod_amount,
      tpl.payout_inr,
      otp
    );
  });
}

function seedDemoPartner() {
  const demoPhone = '9876543210';
  const existing = db.prepare('SELECT id FROM partners WHERE phone = ?').get(demoPhone);
  if (existing) {
    ensureBlockOrdersSeeded('Uttar Pradesh', 'Varanasi', 'Pindra');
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

  ensureBlockOrdersSeeded('Uttar Pradesh', 'Varanasi', 'Pindra');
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

module.exports = {
  db,
  ensureBlockOrdersSeeded,
  normalizePhone,
  randomDigits,
};
