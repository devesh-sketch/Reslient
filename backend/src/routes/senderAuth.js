const express = require('express');
const bcrypt = require('bcryptjs');
const { queryOne, queryAll, execute, asyncHandler, normalizePhone, randomDigits } = require('../db');
const { DELIVERY_OPTIONS } = require('../data/ruralAreas');
const { requireSenderAuth, issueSenderSession, clearSenderSession } = require('../middleware/auth');

const router = express.Router();

function formatSenderAccount(row) {
  if (!row) return null;
  return {
    id: row.id,
    userCode: row.user_code,
    accountType: row.account_type,
    fullName: row.full_name,
    shopName: row.shop_name || '',
    phone: row.phone,
    pickupAddress: row.pickup_address || '',
    defaultState: row.default_state || '',
    defaultDistrict: row.default_district || '',
    defaultBlock: row.default_block || '',
    createdAt: row.created_at,
  };
}

async function formatHistoryRow(row) {
  const option = DELIVERY_OPTIONS.find((o) => o.id === row.delivery_option_id);
  const partnerRow = row.partner_id
    ? await queryOne('SELECT partner_code, full_name, vehicle_type FROM partners WHERE id = ?', row.partner_id)
    : null;

  let currentLocation = row.current_location;
  if (!currentLocation || !String(currentLocation).trim()) {
    switch (row.status) {
      case 'ACCEPTED':
        currentLocation = `Partner heading to pickup at ${row.pickup_hub}`;
        break;
      case 'PICKED_UP':
        currentLocation = `Picked up — at ${row.block} Transit Hub`;
        break;
      case 'OUT_FOR_DELIVERY':
        currentLocation = `In transit on ${row.block} → ${row.village} route`;
        break;
      case 'DELIVERED':
        currentLocation = `Delivered at ${row.village}, ${row.block}, ${row.district}`;
        break;
      default:
        currentLocation = `Waiting for pickup at ${row.pickup_hub}`;
    }
  }

  return {
    id: row.id,
    trackingCode: row.tracking_code,
    state: row.state,
    district: row.district,
    block: row.block,
    village: row.village,
    pincode: row.pincode,
    deliveryOptionId: row.delivery_option_id,
    deliveryOptionName: option ? option.name : row.delivery_option_id,
    itemTitle: row.item_title,
    productCategory: row.product_category || 'General Parcel',
    quantity: row.quantity || 1,
    weightKg: row.weight_kg,
    pickupHub: row.pickup_hub,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    paymentMode: row.payment_mode,
    paymentMethod: row.payment_method || (row.payment_mode === 'COD' ? 'COD_CASH' : 'UPI'),
    paymentRef: row.payment_ref || '',
    codAmount: row.cod_amount,
    payoutInr: row.payout_inr,
    appFeeInr: row.app_fee_inr || 0,
    totalServiceFeeInr: row.total_service_fee_inr || row.payout_inr,
    otpCode: row.otp_code,
    status: row.status,
    currentLocation,
    locationUpdatedAt: row.location_updated_at || row.delivered_at || row.accepted_at || row.created_at,
    senderUserCode: row.sender_user_code || '',
    assignedPartner: partnerRow
      ? {
          partnerCode: partnerRow.partner_code,
          fullName: partnerRow.full_name,
          vehicleType: partnerRow.vehicle_type,
        }
      : null,
    createdAt: row.created_at,
  };
}

async function getSenderHistory(account) {
  const rows = account.phone
    ? await queryAll(
        'SELECT * FROM deliveries WHERE sender_account_id = ? OR sender_phone = ? ORDER BY id DESC LIMIT 50',
        account.id,
        account.phone
      )
    : await queryAll(
        'SELECT * FROM deliveries WHERE sender_account_id = ? ORDER BY id DESC LIMIT 50',
        account.id
      );
  return Promise.all(rows.map(formatHistoryRow));
}

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const {
      accountType = 'DEALER',
      fullName,
      shopName = '',
      phone,
      password,
      pickupAddress = '',
      defaultState = '',
      defaultDistrict = '',
      defaultBlock = '',
    } = req.body || {};

    const cleanType = String(accountType).toUpperCase() === 'CUSTOMER' ? 'CUSTOMER' : 'DEALER';
    const cleanPhone = normalizePhone(phone);

    if (!fullName || String(fullName).trim().length < 2) {
      return res.status(400).json({ error: 'Please enter your full name.' });
    }
    if (cleanType === 'DEALER' && (!shopName || String(shopName).trim().length < 2)) {
      return res.status(400).json({ error: 'Please enter your Dealer / Shop name.' });
    }
    if (cleanPhone.length < 10) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    }
    if (!password || String(password).length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters.' });
    }

    const existing = await queryOne('SELECT id FROM sender_accounts WHERE phone = ?', cleanPhone);
    if (existing) {
      return res.status(409).json({
        error: 'An account with this mobile number already exists. Please log in using your User ID or mobile number.',
      });
    }

    const prefix = cleanType === 'DEALER' ? 'DLR' : 'USR';
    const userCode = `${prefix}-${randomDigits(4)}`;
    const passwordHash = bcrypt.hashSync(String(password), 10);

    const result = await execute(
      `INSERT INTO sender_accounts (
        user_code, account_type, full_name, shop_name, phone, password_hash,
        pickup_address, default_state, default_district, default_block
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      userCode,
      cleanType,
      String(fullName).trim(),
      String(shopName || '').trim(),
      cleanPhone,
      passwordHash,
      String(pickupAddress || '').trim(),
      String(defaultState || '').trim(),
      String(defaultDistrict || '').trim(),
      String(defaultBlock || '').trim()
    );

    const accountRow = await queryOne('SELECT * FROM sender_accounts WHERE id = ?', result.lastInsertRowid);
    const token = await issueSenderSession(accountRow);

    return res.status(201).json({
      token,
      account: formatSenderAccount(accountRow),
      history: await getSenderHistory(accountRow),
    });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { identifier, password } = req.body || {};
    const raw = String(identifier || '').trim();
    const cleanDigits = normalizePhone(raw);

    if (!raw || !password) {
      return res.status(400).json({ error: 'User ID (or Mobile Number) and Password are required.' });
    }

    const accountRow = cleanDigits
      ? await queryOne(
          'SELECT * FROM sender_accounts WHERE upper(user_code) = upper(?) OR phone = ?',
          raw,
          cleanDigits
        )
      : await queryOne('SELECT * FROM sender_accounts WHERE upper(user_code) = upper(?)', raw);

    if (!accountRow || !bcrypt.compareSync(String(password), accountRow.password_hash)) {
      return res.status(401).json({ error: 'Invalid User ID / Mobile Number or Password.' });
    }

    const token = await issueSenderSession(accountRow);
    return res.json({
      token,
      account: formatSenderAccount(accountRow),
      history: await getSenderHistory(accountRow),
    });
  })
);

router.post(
  '/demo',
  asyncHandler(async (_req, res) => {
    const accountRow = await queryOne('SELECT * FROM sender_accounts WHERE user_code = ?', 'DLR-1001');
    if (!accountRow) {
      return res.status(404).json({ error: 'Demo dealer account unavailable.' });
    }
    const token = await issueSenderSession(accountRow);
    return res.json({
      token,
      account: formatSenderAccount(accountRow),
      history: await getSenderHistory(accountRow),
    });
  })
);

router.get(
  '/me',
  requireSenderAuth,
  asyncHandler(async (req, res) => {
    const accountRow = await queryOne('SELECT * FROM sender_accounts WHERE id = ?', req.sender.id);
    if (!accountRow) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    return res.json({
      account: formatSenderAccount(accountRow),
      history: await getSenderHistory(accountRow),
    });
  })
);

router.post(
  '/logout',
  requireSenderAuth,
  asyncHandler(async (req, res) => {
    await clearSenderSession(req.sender.id);
    return res.json({ ok: true });
  })
);

module.exports = router;
