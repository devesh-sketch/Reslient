const express = require('express');
const { queryOne, queryAll, execute, asyncHandler, normalizePhone, randomDigits } = require('../db');
const { DELIVERY_OPTIONS, findBlockInfo, calculateOrderFees } = require('../data/ruralAreas');
const { requireAuth, optionalSenderAuth, verifyPartnerToken } = require('../middleware/auth');

const router = express.Router();

// Real-time SSE subscribers keyed by "state|district|block"
const blockListeners = new Map();
// Public live tracking SSE subscribers keyed by uppercase tracking code
const trackingListeners = new Map();

function makeBlockKey(state, district, block) {
  return `${String(state || '').trim().toLowerCase()}|${String(district || '').trim().toLowerCase()}|${String(block || '').trim().toLowerCase()}`;
}

function broadcastToBlock(state, district, block, eventName, payload) {
  const key = makeBlockKey(state, district, block);
  const subs = blockListeners.get(key);
  if (!subs || subs.size === 0) return;
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of subs) {
    try {
      res.write(frame);
    } catch {
      subs.delete(res);
    }
  }
}

function broadcastDeliveryUpdate(delivery) {
  const code = String(delivery?.trackingCode || '').trim().toUpperCase();
  if (!code) return;
  const subs = trackingListeners.get(code);
  if (!subs || subs.size === 0) return;
  const frame = `event: delivery_updated\ndata: ${JSON.stringify({ delivery })}\n\n`;
  for (const res of subs) {
    try {
      res.write(frame);
    } catch {
      subs.delete(res);
    }
  }
}

async function getActiveAreaForPartner(partnerId) {
  return queryOne(
    'SELECT * FROM partner_areas WHERE partner_id = ? ORDER BY is_active DESC, id DESC LIMIT 1',
    partnerId
  );
}

async function getAreaFromRequest(req) {
  const qState = req.query.state;
  const qDistrict = req.query.district;
  const qBlock = req.query.block;
  if (qState && qDistrict && qBlock) {
    return { state: qState, district: qDistrict, block: qBlock };
  }
  const active = await getActiveAreaForPartner(req.partner.id);
  return active ? { state: active.state, district: active.district, block: active.block } : null;
}

function computeDefaultLocation(row) {
  if (row.current_location && String(row.current_location).trim()) {
    return row.current_location;
  }
  switch (row.status) {
    case 'ACCEPTED':
      return `Partner heading to pickup at ${row.pickup_hub}`;
    case 'PICKED_UP':
      return `Picked up — at ${row.block} Transit Hub`;
    case 'OUT_FOR_DELIVERY':
      return `In transit on ${row.block} → ${row.village} route`;
    case 'DELIVERED':
      return `Delivered at ${row.village}, ${row.block}, ${row.district}`;
    default:
      return `Waiting for pickup at ${row.pickup_hub}`;
  }
}

async function formatDelivery(row) {
  const option = DELIVERY_OPTIONS.find((o) => o.id === row.delivery_option_id);
  const partnerRow = row.partner_id
    ? await queryOne('SELECT partner_code, full_name, vehicle_type, phone FROM partners WHERE id = ?', row.partner_id)
    : null;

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
    deliveryCategory: option ? option.category : 'General',
    etaLabel: option ? option.etaLabel : 'Same Day',
    itemTitle: row.item_title,
    productCategory: row.product_category || (option ? option.category : 'General Parcel'),
    quantity: row.quantity || 1,
    packageNotes: row.package_notes || '',
    senderType: row.sender_type || 'PARTNER_HUB',
    senderName: row.sender_name || '',
    senderPhone: row.sender_phone || '',
    senderUserCode: row.sender_user_code || '',
    pickupHub: row.pickup_hub,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    distanceKm: Number(row.distance_km),
    weightKg: Number(row.weight_kg),
    roadNote: row.road_note,
    paymentMode: row.payment_mode,
    paymentMethod: row.payment_method || (row.payment_mode === 'COD' ? 'COD_CASH' : 'UPI'),
    paymentRef: row.payment_ref || '',
    codAmount: row.cod_amount,
    payoutInr: row.payout_inr,
    appFeeInr: row.app_fee_inr || 0,
    totalServiceFeeInr: row.total_service_fee_inr || row.payout_inr,
    otpCode: row.otp_code,
    status: row.status,
    currentLocation: computeDefaultLocation(row),
    locationUpdatedAt: row.location_updated_at || row.delivered_at || row.accepted_at || row.created_at,
    partnerId: row.partner_id,
    assignedPartner: partnerRow
      ? {
          partnerCode: partnerRow.partner_code,
          fullName: partnerRow.full_name,
          vehicleType: partnerRow.vehicle_type,
        }
      : null,
    acceptedAt: row.accepted_at,
    deliveredAt: row.delivered_at,
    createdAt: row.created_at,
  };
}

function formatDeliveries(rows) {
  return Promise.all(rows.map(formatDelivery));
}

// Public Customer / Dealer endpoints (no partner login required)
router.get(
  '/public/coverage',
  asyncHandler(async (req, res) => {
    const { state, district, block } = req.query;
    if (!state || !district || !block) {
      return res.json({ area: null, blockMeta: null, partners: [], options: DELIVERY_OPTIONS });
    }

    const blockInfo = findBlockInfo(state, district, block);
    const resolvedState = blockInfo ? blockInfo.state : String(state).trim();
    const resolvedDistrict = blockInfo ? blockInfo.district : String(district).trim();
    const resolvedBlock = blockInfo ? blockInfo.block : String(block).trim();

    const partnerRows = await queryAll(
      `SELECT DISTINCT p.id, p.partner_code, p.full_name, p.vehicle_type, p.enabled_options_json
       FROM partners p
       INNER JOIN partner_areas pa ON pa.partner_id = p.id
       WHERE lower(pa.state) = lower(?) AND lower(pa.district) = lower(?) AND lower(pa.block) = lower(?)`,
      resolvedState,
      resolvedDistrict,
      resolvedBlock
    );

    const partners = partnerRows.map((p) => {
      let enabledOptions = [];
      try {
        enabledOptions = JSON.parse(p.enabled_options_json || '[]');
      } catch {
        enabledOptions = [];
      }
      return {
        partnerCode: p.partner_code,
        fullName: p.full_name,
        vehicleType: p.vehicle_type,
        enabledOptions,
      };
    });

    return res.json({
      area: { state: resolvedState, district: resolvedDistrict, block: resolvedBlock },
      blockMeta: blockInfo
        ? { pincode: blockInfo.pincode, terrain: blockInfo.terrain, villages: blockInfo.villages }
        : null,
      partners,
      options: DELIVERY_OPTIONS,
    });
  })
);

router.post(
  '/public/book',
  optionalSenderAuth,
  asyncHandler(async (req, res) => {
    const {
      senderType = 'CUSTOMER',
      senderName,
      senderPhone,
      pickupAddress,
      state,
      district,
      block,
      village,
      pincode = '',
      receiverName,
      receiverPhone,
      productName,
      productCategory = 'General Parcel',
      quantity = 1,
      weightKg = 2.0,
      deliveryOptionId = 'doorstep_parcel',
      packageNotes = '',
      paymentMode = 'COD',
      paymentMethod = '',
      codAmount = 0,
    } = req.body || {};

    const cleanSenderType = String(senderType).toUpperCase() === 'DEALER' ? 'DEALER' : 'CUSTOMER';
    const cleanSenderPhone = normalizePhone(senderPhone);
    const cleanReceiverPhone = normalizePhone(receiverPhone);

    if (!senderName || String(senderName).trim().length < 2) {
      return res.status(400).json({ error: 'Please enter the Customer or Dealer name.' });
    }
    if (cleanSenderPhone.length < 10) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit sender mobile number.' });
    }
    if (!state || !district || !block) {
      return res.status(400).json({ error: 'Please select destination (a) State, (b) District, and (c) Block.' });
    }
    if (!productName || String(productName).trim().length < 2) {
      return res.status(400).json({ error: 'Please specify what product/package you want to send.' });
    }
    if (!receiverName || String(receiverName).trim().length < 2) {
      return res.status(400).json({ error: 'Please enter the receiver name.' });
    }

    const option = DELIVERY_OPTIONS.find((o) => o.id === deliveryOptionId) || DELIVERY_OPTIONS[0];
    const blockInfo = findBlockInfo(state, district, block);
    const resolvedState = blockInfo ? blockInfo.state : String(state).trim();
    const resolvedDistrict = blockInfo ? blockInfo.district : String(district).trim();
    const resolvedBlock = blockInfo ? blockInfo.block : String(block).trim();
    const targetVillage = String(village || '').trim() || blockInfo?.villages?.[0] || `${resolvedBlock} Khas`;
    const resolvedPincode = String(pincode || blockInfo?.pincode || '221001').trim();

    const trackingCode = `RDL-${randomDigits(6)}`;
    const otpCode = String(1000 + Math.floor(Math.random() * 9000));
    const cleanQty = Math.max(1, Number(quantity) || 1);
    const cleanWeight = Math.max(0.2, Number(weightKg) || 2.0);
    const distanceKm = 5.5;
    const cleanPayment = String(paymentMode).toUpperCase() === 'PREPAID' ? 'PREPAID' : 'COD';
    const cleanCod = cleanPayment === 'COD' ? Math.max(0, Number(codAmount) || 0) : 0;
    const resolvedPaymentMethod = String(paymentMethod || (cleanPayment === 'COD' ? 'COD_CASH' : 'UPI')).toUpperCase();
    const paymentRef =
      resolvedPaymentMethod === 'COD_CASH' ? `COD-${randomDigits(6)}` : `PAY-${randomDigits(6)}`;
    const resolvedCategory = String(productCategory || option.category).trim();
    const fees = calculateOrderFees({
      productCategory: resolvedCategory,
      deliveryOptionId: option.id,
      weightKg: cleanWeight,
      paymentMode: cleanPayment,
      codAmount: cleanCod,
    });
    const payoutInr = fees.deliveryFeeInr;

    const pickupHubText =
      String(pickupAddress || '').trim() ||
      `${String(senderName).trim()} (${cleanSenderType === 'DEALER' ? 'Dealer Shop' : 'Customer Pickup'})`;

    const roadNoteText =
      String(packageNotes || '').trim() ||
      `${cleanSenderType === 'DEALER' ? 'Dealer dispatch' : 'Customer parcel'} · ${option.terrainNote}`;

    const initialLocation = `Waiting for pickup at ${pickupHubText}`;
    const senderAccountId = req.sender?.id || null;
    const senderUserCode = req.sender?.userCode || '';

    const result = await execute(
      `INSERT INTO deliveries (
        tracking_code, state, district, block, village, pincode,
        delivery_option_id, item_title, pickup_hub, customer_name, customer_phone,
        distance_km, weight_kg, road_note, payment_mode, cod_amount, payout_inr, otp_code, status,
        sender_type, sender_name, sender_phone, product_category, quantity, package_notes,
        app_fee_inr, total_service_fee_inr, payment_method, payment_ref,
        current_location, location_updated_at, sender_account_id, sender_user_code
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'AVAILABLE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?)`,
      trackingCode,
      resolvedState,
      resolvedDistrict,
      resolvedBlock,
      targetVillage,
      resolvedPincode,
      option.id,
      String(productName).trim(),
      pickupHubText,
      String(receiverName).trim(),
      cleanReceiverPhone || cleanSenderPhone,
      distanceKm,
      cleanWeight,
      roadNoteText,
      cleanPayment,
      cleanCod,
      payoutInr,
      otpCode,
      cleanSenderType,
      String(senderName).trim(),
      cleanSenderPhone,
      resolvedCategory,
      cleanQty,
      String(packageNotes || '').trim(),
      fees.appFeeInr,
      fees.totalServiceFeeInr,
      resolvedPaymentMethod,
      paymentRef,
      initialLocation,
      senderAccountId,
      senderUserCode
    );

    const partnerCountRow = await queryOne(
      `SELECT COUNT(DISTINCT partner_id) AS cnt FROM partner_areas
       WHERE lower(state) = lower(?) AND lower(district) = lower(?) AND lower(block) = lower(?)`,
      resolvedState,
      resolvedDistrict,
      resolvedBlock
    );
    const matchingPartnersCount = Number(partnerCountRow?.cnt || 0);

    const created = await queryOne('SELECT * FROM deliveries WHERE id = ?', result.lastInsertRowid);
    const formatted = await formatDelivery(created);
    broadcastToBlock(resolvedState, resolvedDistrict, resolvedBlock, 'new_order', {
      delivery: formatted,
    });

    return res.status(201).json({
      message: `Package request ${trackingCode} dispatched to ${resolvedBlock}, ${resolvedDistrict}!`,
      matchingPartnersCount,
      feeBreakdown: fees,
      delivery: formatted,
    });
  })
);

router.get(
  '/public/track',
  asyncHandler(async (req, res) => {
    const { trackingCode, phone, codes } = req.query;
    if (trackingCode) {
      const row = await queryOne(
        'SELECT * FROM deliveries WHERE upper(tracking_code) = upper(?)',
        String(trackingCode).trim()
      );
      if (!row) {
        return res.status(404).json({ error: 'No package found with that Tracking Code.' });
      }
      return res.json({ deliveries: [await formatDelivery(row)] });
    }

    if (codes) {
      const codeList = String(codes)
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean)
        .slice(0, 50);
      if (codeList.length === 0) {
        return res.json({ deliveries: [] });
      }
      const placeholders = codeList.map(() => '?').join(', ');
      const rows = await queryAll(
        `SELECT * FROM deliveries WHERE upper(tracking_code) IN (${placeholders}) ORDER BY id DESC`,
        ...codeList
      );
      return res.json({ deliveries: await formatDeliveries(rows) });
    }

    if (phone) {
      const cleanPhone = normalizePhone(phone);
      const rows = await queryAll(
        `SELECT * FROM deliveries
         WHERE sender_phone = ? OR customer_phone = ?
         ORDER BY id DESC LIMIT 20`,
        cleanPhone,
        cleanPhone
      );
      return res.json({ deliveries: await formatDeliveries(rows) });
    }

    return res.status(400).json({ error: 'Provide a trackingCode, codes, or phone number to track.' });
  })
);

router.get('/public/track/stream', (req, res) => {
  const codeList = String(req.query.codes || '')
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 50);

  if (codeList.length === 0) {
    return res.status(400).json({ error: 'Provide at least one tracking code.' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  for (const code of codeList) {
    if (!trackingListeners.has(code)) {
      trackingListeners.set(code, new Set());
    }
    trackingListeners.get(code).add(res);
  }

  res.write(`event: connected\ndata: ${JSON.stringify({ codes: codeList })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    for (const code of codeList) {
      const subs = trackingListeners.get(code);
      if (subs) {
        subs.delete(res);
        if (subs.size === 0) trackingListeners.delete(code);
      }
    }
  });
});

router.get(
  '/options',
  requireAuth,
  asyncHandler(async (req, res) => {
    const area = await getAreaFromRequest(req);
    const partnerRow = await queryOne(
      'SELECT vehicle_type, enabled_options_json FROM partners WHERE id = ?',
      req.partner.id
    );

    let enabledSet = new Set();
    try {
      const parsed = JSON.parse(partnerRow?.enabled_options_json || '[]');
      if (Array.isArray(parsed)) {
        enabledSet = new Set(parsed);
      }
    } catch {
      // keep empty default
    }

    let countsByOption = {};
    let blockInfo = null;

    if (area) {
      blockInfo = findBlockInfo(area.state, area.district, area.block);
      const countRows = await queryAll(
        `SELECT delivery_option_id, COUNT(*) AS cnt, AVG(payout_inr) AS avg_payout
         FROM deliveries
         WHERE lower(state) = lower(?) AND lower(district) = lower(?) AND lower(block) = lower(?) AND status = 'AVAILABLE'
         GROUP BY delivery_option_id`,
        area.state,
        area.district,
        area.block
      );

      countsByOption = Object.fromEntries(
        countRows.map((r) => [
          r.delivery_option_id,
          { count: Number(r.cnt || 0), avgPayout: Math.round(Number(r.avg_payout || 0)) },
        ])
      );
    }

    const options = DELIVERY_OPTIONS.map((opt) => ({
      ...opt,
      isEnabledByPartner: enabledSet.has(opt.id),
      vehicleCompatible: partnerRow ? opt.recommendedVehicles.includes(partnerRow.vehicle_type) : true,
      availableOrdersCount: countsByOption[opt.id]?.count || 0,
      avgBlockPayoutInr: countsByOption[opt.id]?.avgPayout || opt.basePayoutInr,
    }));

    res.json({
      area,
      blockMeta: blockInfo
        ? { pincode: blockInfo.pincode, terrain: blockInfo.terrain, villages: blockInfo.villages }
        : null,
      options,
    });
  })
);

router.get(
  '/stream',
  asyncHandler(async (req, res) => {
    const token = String(req.query.token || '').trim();
    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    let partner;
    try {
      partner = await verifyPartnerToken(token);
    } catch (err) {
      return res.status(err.status || 401).json({ error: err.message || 'Invalid session.', code: err.code });
    }

    const state = req.query.state;
    const district = req.query.district;
    const block = req.query.block;
    const active =
      state && district && block
        ? { state, district, block }
        : await getActiveAreaForPartner(partner.id);

    if (!active) {
      return res.status(400).json({ error: 'No operating Block selected.' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const key = makeBlockKey(active.state, active.district, active.block);
    if (!blockListeners.has(key)) {
      blockListeners.set(key, new Set());
    }
    blockListeners.get(key).add(res);

    res.write(`event: connected\ndata: ${JSON.stringify({ area: active })}\n\n`);

    const heartbeat = setInterval(async () => {
      try {
        await verifyPartnerToken(token);
        res.write(`: ping\n\n`);
      } catch (err) {
        try {
          if (err?.code === 'SESSION_REPLACED') {
            res.write(`event: session_replaced\ndata: ${JSON.stringify({ error: err.message })}\n\n`);
          }
          res.end();
        } catch {
          // ignore closed socket
        }
        clearInterval(heartbeat);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      const subs = blockListeners.get(key);
      if (subs) {
        subs.delete(res);
        if (subs.size === 0) blockListeners.delete(key);
      }
    });
  })
);

router.get(
  '/available',
  requireAuth,
  asyncHandler(async (req, res) => {
    const area = await getAreaFromRequest(req);
    if (!area) {
      return res.json({ area: null, deliveries: [] });
    }

    const { optionId, paymentMode, sort = 'newest' } = req.query;
    const conditions = [
      'lower(state) = lower(?)',
      'lower(district) = lower(?)',
      'lower(block) = lower(?)',
      "status = 'AVAILABLE'",
    ];
    const params = [area.state, area.district, area.block];

    if (optionId && optionId !== 'ALL') {
      conditions.push('delivery_option_id = ?');
      params.push(optionId);
    }
    if (paymentMode && paymentMode !== 'ALL') {
      conditions.push('upper(payment_mode) = upper(?)');
      params.push(paymentMode);
    }

    let orderBy = "CASE WHEN sender_type IN ('CUSTOMER', 'DEALER') THEN 0 ELSE 1 END ASC, id DESC";
    if (sort === 'distance') orderBy = 'distance_km ASC, payout_inr DESC';
    if (sort === 'payout') orderBy = 'payout_inr DESC, id DESC';

    const rows = await queryAll(
      `SELECT * FROM deliveries WHERE ${conditions.join(' AND ')} ORDER BY ${orderBy}`,
      ...params
    );

    res.json({
      area,
      deliveries: await formatDeliveries(rows),
    });
  })
);

router.get(
  '/my',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await queryAll(
      'SELECT * FROM deliveries WHERE partner_id = ? ORDER BY id DESC',
      req.partner.id
    );

    const deliveries = await formatDeliveries(rows);
    const completed = deliveries.filter((d) => d.status === 'DELIVERED');
    const active = deliveries.filter((d) => d.status !== 'DELIVERED');
    const totalEarnedInr = completed.reduce((sum, d) => sum + d.payoutInr, 0);
    const codCollectedInr = completed
      .filter((d) => d.paymentMode === 'COD')
      .reduce((sum, d) => sum + d.codAmount, 0);

    res.json({
      deliveries,
      stats: {
        activeCount: active.length,
        completedCount: completed.length,
        totalEarnedInr,
        codCollectedInr,
      },
    });
  })
);

router.post(
  '/:id/accept',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await queryOne('SELECT * FROM deliveries WHERE id = ?', id);

    if (!existing) {
      return res.status(404).json({ error: 'Delivery task not found.' });
    }
    if (existing.status !== 'AVAILABLE') {
      return res.status(409).json({ error: 'This delivery was already claimed by another partner.' });
    }

    const acceptLoc = `Partner heading to pickup at ${existing.pickup_hub}`;
    const upd = await execute(
      `UPDATE deliveries
       SET status = 'ACCEPTED', partner_id = ?, accepted_at = CURRENT_TIMESTAMP,
           current_location = ?, location_updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'AVAILABLE'`,
      req.partner.id,
      acceptLoc,
      id
    );
    if (upd.changes === 0) {
      return res.status(409).json({ error: 'This delivery was already claimed by another partner.' });
    }

    const updated = await queryOne('SELECT * FROM deliveries WHERE id = ?', id);
    const formatted = await formatDelivery(updated);
    broadcastToBlock(formatted.state, formatted.district, formatted.block, 'order_claimed', {
      orderId: formatted.id,
    });
    broadcastDeliveryUpdate(formatted);
    return res.json({ delivery: formatted });
  })
);

router.patch(
  '/:id/status',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { status, otp } = req.body || {};
    const allowed = ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'];

    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Invalid status transition.' });
    }

    const existing = await queryOne(
      'SELECT * FROM deliveries WHERE id = ? AND partner_id = ?',
      id,
      req.partner.id
    );
    if (!existing) {
      return res.status(404).json({ error: 'Assigned delivery not found.' });
    }

    if (status === 'DELIVERED') {
      if (!otp || String(otp).trim() !== String(existing.otp_code)) {
        return res.status(400).json({
          error: 'Incorrect 4-digit customer OTP. Please check the delivery card OTP for demo verification.',
        });
      }
      const deliveredLoc = `Delivered at ${existing.village}, ${existing.block}, ${existing.district}`;
      await execute(
        `UPDATE deliveries
         SET status = 'DELIVERED', delivered_at = CURRENT_TIMESTAMP,
             current_location = ?, location_updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        deliveredLoc,
        id
      );
    } else {
      const nextLoc =
        status === 'PICKED_UP'
          ? `Picked up — at ${existing.block} Transit Hub`
          : `In transit on ${existing.block} → ${existing.village} route`;
      await execute(
        `UPDATE deliveries
         SET status = ?, current_location = ?, location_updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        status,
        nextLoc,
        id
      );
    }

    const updated = await queryOne('SELECT * FROM deliveries WHERE id = ?', id);
    const formatted = await formatDelivery(updated);
    broadcastDeliveryUpdate(formatted);
    return res.json({ delivery: formatted });
  })
);

router.patch(
  '/:id/location',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { currentLocation } = req.body || {};
    if (!currentLocation || String(currentLocation).trim().length < 2) {
      return res.status(400).json({ error: 'Please enter a valid checkpoint location.' });
    }
    const existing = await queryOne(
      'SELECT * FROM deliveries WHERE id = ? AND partner_id = ?',
      id,
      req.partner.id
    );
    if (!existing) {
      return res.status(404).json({ error: 'Assigned delivery not found.' });
    }
    await execute(
      `UPDATE deliveries
       SET current_location = ?, location_updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      String(currentLocation).trim(),
      id
    );
    const updated = await queryOne('SELECT * FROM deliveries WHERE id = ?', id);
    const formatted = await formatDelivery(updated);
    broadcastDeliveryUpdate(formatted);
    return res.json({ delivery: formatted });
  })
);

router.post(
  '/simulate',
  requireAuth,
  asyncHandler(async (req, res) => {
    const active = await getActiveAreaForPartner(req.partner.id);
    const {
      state = active?.state,
      district = active?.district,
      block = active?.block,
      village,
      deliveryOptionId = 'doorstep_parcel',
      itemTitle,
      customerName = 'Gramin Customer',
      paymentMode = 'COD',
      codAmount = 540,
      distanceKm = 5.2,
      weightKg = 2.5,
    } = req.body || {};

    if (!state || !district || !block) {
      return res.status(400).json({ error: 'Select an operating State, District, and Block first.' });
    }

    const option = DELIVERY_OPTIONS.find((o) => o.id === deliveryOptionId) || DELIVERY_OPTIONS[0];
    const blockInfo = findBlockInfo(state, district, block);
    const targetVillage =
      village ||
      (blockInfo?.villages?.length
        ? blockInfo.villages[Math.floor(Math.random() * blockInfo.villages.length)]
        : `${block} Khas`);

    const trackingCode = `RDL-${randomDigits(6)}`;
    const otpCode = String(1000 + Math.floor(Math.random() * 9000));
    const payoutInr = Math.round(option.basePayoutInr + Number(distanceKm || 4) * 4);
    const cleanPayment = String(paymentMode).toUpperCase() === 'PREPAID' ? 'PREPAID' : 'COD';

    const result = await execute(
      `INSERT INTO deliveries (
        tracking_code, state, district, block, village, pincode,
        delivery_option_id, item_title, pickup_hub, customer_name, customer_phone,
        distance_km, weight_kg, road_note, payment_mode, cod_amount, payout_inr, otp_code, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'AVAILABLE')`,
      trackingCode,
      blockInfo ? blockInfo.state : state,
      blockInfo ? blockInfo.district : district,
      blockInfo ? blockInfo.block : block,
      targetVillage,
      blockInfo?.pincode || '221001',
      option.id,
      itemTitle || `${option.category} Order for ${targetVillage}`,
      `${block} ${option.hubSource}`,
      customerName,
      `97${randomDigits(8)}`,
      Number(distanceKm) || 5.0,
      Number(weightKg) || 2.0,
      option.terrainNote,
      cleanPayment,
      cleanPayment === 'COD' ? Number(codAmount) || 500 : 0,
      payoutInr,
      otpCode
    );

    const created = await queryOne('SELECT * FROM deliveries WHERE id = ?', result.lastInsertRowid);
    const formatted = await formatDelivery(created);
    broadcastToBlock(formatted.state, formatted.district, formatted.block, 'new_order', {
      delivery: formatted,
    });
    return res.status(201).json({ delivery: formatted });
  })
);

module.exports = router;
