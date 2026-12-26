const express = require('express');
const bcrypt = require('bcryptjs');
const { db, normalizePhone, randomDigits } = require('../db');
const { DELIVERY_OPTIONS, findBlockInfo } = require('../data/ruralAreas');
const { requireAuth, issuePartnerSession, clearPartnerSession } = require('../middleware/auth');

const router = express.Router();

function formatPartner(row) {
  if (!row) return null;
  let enabledOptions = [];
  try {
    enabledOptions = JSON.parse(row.enabled_options_json || '[]');
  } catch {
    enabledOptions = [];
  }
  return {
    id: row.id,
    partnerCode: row.partner_code,
    fullName: row.full_name,
    phone: row.phone,
    vehicleType: row.vehicle_type,
    vehicleNumber: row.vehicle_number,
    idLast4: row.id_last4,
    isVerified: Boolean(row.is_verified),
    enabledOptions,
    createdAt: row.created_at,
  };
}

function getPartnerAreas(partnerId) {
  const rows = db
    .prepare('SELECT * FROM partner_areas WHERE partner_id = ? ORDER BY is_active DESC, id DESC')
    .all(partnerId);
  return rows.map((r) => ({
    id: r.id,
    state: r.state,
    district: r.district,
    block: r.block,
    pincode: r.pincode,
    villages: (() => {
      try {
        return JSON.parse(r.villages_json || '[]');
      } catch {
        return [];
      }
    })(),
    isActive: Boolean(r.is_active),
  }));
}

router.post('/register', (req, res) => {
  const {
    fullName,
    phone,
    password,
    vehicleType = 'Two-Wheeler / Bike',
    vehicleNumber = '',
    idLast4 = '',
    state,
    district,
    block,
  } = req.body || {};

  const cleanPhone = normalizePhone(phone);
  if (!fullName || String(fullName).trim().length < 2) {
    return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
  }
  if (cleanPhone.length < 10) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
  }
  if (!password || String(password).length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters.' });
  }

  const existing = db.prepare('SELECT id FROM partners WHERE phone = ?').get(cleanPhone);
  if (existing) {
    return res.status(409).json({ error: 'An account with this mobile number already exists. Please log in.' });
  }

  const passwordHash = bcrypt.hashSync(String(password), 10);
  const partnerCode = `RDP-${randomDigits(4)}`;
  const allOptionIds = JSON.stringify(DELIVERY_OPTIONS.map((o) => o.id));

  const result = db
    .prepare(
      `INSERT INTO partners (partner_code, full_name, phone, password_hash, vehicle_type, vehicle_number, id_last4, is_verified, enabled_options_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
    )
    .run(
      partnerCode,
      String(fullName).trim(),
      cleanPhone,
      passwordHash,
      String(vehicleType || 'Two-Wheeler / Bike'),
      String(vehicleNumber || '').trim().toUpperCase(),
      String(idLast4 || '').replace(/\D/g, '').slice(-4),
      allOptionIds
    );

  const partnerId = result.lastInsertRowid;

  if (state && district && block) {
    const blockInfo = findBlockInfo(state, district, block);
    db.prepare(
      `INSERT INTO partner_areas (partner_id, state, district, block, pincode, villages_json, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    ).run(
      partnerId,
      blockInfo ? blockInfo.state : String(state).trim(),
      blockInfo ? blockInfo.district : String(district).trim(),
      blockInfo ? blockInfo.block : String(block).trim(),
      blockInfo ? blockInfo.pincode : '',
      JSON.stringify(blockInfo ? blockInfo.villages : [])
    );
  }

  const partnerRow = db.prepare('SELECT * FROM partners WHERE id = ?').get(partnerId);
  const token = issuePartnerSession(partnerRow);

  return res.status(201).json({
    token,
    partner: formatPartner(partnerRow),
    areas: getPartnerAreas(partnerId),
  });
});

router.post('/login', (req, res) => {
  const { identifier, phone, password } = req.body || {};
  const rawIdentifier = String(identifier || phone || '').trim();
  const cleanPhone = normalizePhone(rawIdentifier);

  if (!rawIdentifier || !password) {
    return res.status(400).json({ error: 'Mobile number (or Partner ID) and password are required.' });
  }

  const partnerRow = db
    .prepare(
      `SELECT * FROM partners
       WHERE upper(partner_code) = upper(?) OR (phone = ? AND ? != '')`
    )
    .get(rawIdentifier, cleanPhone, cleanPhone);
  if (!partnerRow || !bcrypt.compareSync(String(password), partnerRow.password_hash)) {
    return res.status(401).json({ error: 'Invalid mobile number / Partner ID or password.' });
  }

  const token = issuePartnerSession(partnerRow);
  return res.json({
    token,
    partner: formatPartner(partnerRow),
    areas: getPartnerAreas(partnerRow.id),
  });
});

router.post('/demo', (_req, res) => {
  const partnerRow = db.prepare('SELECT * FROM partners WHERE phone = ?').get('9876543210');
  if (!partnerRow) {
    return res.status(404).json({ error: 'Demo partner account unavailable.' });
  }
  const token = issuePartnerSession(partnerRow);
  return res.json({
    token,
    partner: formatPartner(partnerRow),
    areas: getPartnerAreas(partnerRow.id),
  });
});

router.get('/me', requireAuth, (req, res) => {
  const partnerRow = db.prepare('SELECT * FROM partners WHERE id = ?').get(req.partner.id);
  if (!partnerRow) {
    return res.status(404).json({ error: 'Partner account not found.' });
  }
  return res.json({
    partner: formatPartner(partnerRow),
    areas: getPartnerAreas(partnerRow.id),
  });
});

router.patch('/options', requireAuth, (req, res) => {
  const { enabledOptions } = req.body || {};
  if (!Array.isArray(enabledOptions)) {
    return res.status(400).json({ error: 'enabledOptions must be an array.' });
  }

  const validIds = new Set(DELIVERY_OPTIONS.map((o) => o.id));
  const filtered = enabledOptions.filter((id) => validIds.has(id));

  db.prepare('UPDATE partners SET enabled_options_json = ? WHERE id = ?').run(
    JSON.stringify(filtered),
    req.partner.id
  );

  const partnerRow = db.prepare('SELECT * FROM partners WHERE id = ?').get(req.partner.id);
  return res.json({ partner: formatPartner(partnerRow) });
});

router.post('/logout', requireAuth, (req, res) => {
  clearPartnerSession(req.partner.id);
  return res.json({ ok: true });
});

module.exports = router;
