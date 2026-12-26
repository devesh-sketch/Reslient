import indiaLgd from '../data/indiaLgd.json';
import { calculateOrderFees } from '../utils/pricing';

const DB_KEY = 'graminsetu_offline_db_v1';

const DELIVERY_OPTIONS = [
  {
    id: 'doorstep_parcel',
    name: 'Village Doorstep Parcel',
    tagline: 'Last-mile e-commerce delivery to village homes',
    category: 'Standard Parcel',
    basePayoutInr: 45,
    payoutRange: '₹35 – ₹65 / drop',
    etaLabel: 'Same Day / Next Day',
    maxWeightKg: 10,
    supportsCod: true,
    recommendedVehicles: ['Bicycle', 'Two-Wheeler / Bike', 'E-Rickshaw / Auto'],
    terrainNote: 'Works on paved village roads & narrow lanes',
    hubSource: 'Block Parcel Hub',
  },
  {
    id: 'block_express',
    name: 'Block Same-Day Express',
    tagline: 'Fast point-to-point delivery within the Block',
    category: 'Express',
    basePayoutInr: 75,
    payoutRange: '₹55 – ₹95 / drop',
    etaLabel: 'Within 2 – 4 Hours',
    maxWeightKg: 8,
    supportsCod: true,
    recommendedVehicles: ['Two-Wheeler / Bike', 'E-Rickshaw / Auto'],
    terrainNote: 'Best for Block HQ to nearby Gram Panchayats',
    hubSource: 'Block Bazaar Dispatch',
  },
  {
    id: 'agri_supply',
    name: 'Agri-Inputs & Farm Supply',
    tagline: 'Seeds, fertilizers, irrigation pipes & tools',
    category: 'Agriculture',
    basePayoutInr: 120,
    payoutRange: '₹85 – ₹180 / drop',
    etaLabel: 'Scheduled Morning / Evening Slot',
    maxWeightKg: 50,
    supportsCod: true,
    recommendedVehicles: ['E-Rickshaw / Auto', 'Mini Van / Pickup', 'Two-Wheeler / Bike'],
    terrainNote: 'Farm-gate & kachcha track drop-offs supported',
    hubSource: 'Block Krishi Kendra',
  },
  {
    id: 'rural_pharmacy',
    name: 'Rural Health & Pharmacy',
    tagline: 'Priority medicines & essentials from Block CHC/medical stores',
    category: 'Healthcare',
    basePayoutInr: 65,
    payoutRange: '₹50 – ₹90 / drop',
    etaLabel: 'Priority 60 – 120 Mins',
    maxWeightKg: 5,
    supportsCod: true,
    recommendedVehicles: ['Two-Wheeler / Bike', 'Bicycle'],
    terrainNote: 'High-priority doorstep handover with OTP',
    hubSource: 'Block Medical & CHC Counter',
  },
  {
    id: 'hub_pickup',
    name: 'Gram Panchayat / CSC Hub Drop',
    tagline: 'Batch delivery to Village CSC, Post Office or Kirana point',
    category: 'Hub Consolidation',
    basePayoutInr: 35,
    payoutRange: '₹28 – ₹45 / parcel (batch bonus)',
    etaLabel: 'Daily Fixed Route',
    maxWeightKg: 35,
    supportsCod: false,
    recommendedVehicles: ['Bicycle', 'Two-Wheeler / Bike', 'E-Rickshaw / Auto', 'Mini Van / Pickup'],
    terrainNote: 'Ideal for remote hamlets with unpaved access roads',
    hubSource: 'Block Consolidation Center',
  },
  {
    id: 'mandi_reverse',
    name: 'Mandi Dispatch & Reverse Pickup',
    tagline: 'Customer returns, SHG goods & farmer produce pickups',
    category: 'Reverse & Mandi',
    basePayoutInr: 80,
    payoutRange: '₹50 – ₹130 / pickup',
    etaLabel: '24-Hour Pickup Window',
    maxWeightKg: 40,
    supportsCod: false,
    recommendedVehicles: ['E-Rickshaw / Auto', 'Mini Van / Pickup', 'Two-Wheeler / Bike'],
    terrainNote: 'Pick up from village & drop back at Block Hub / Mandi',
    hubSource: 'Village Pickup -> Block Hub',
  },
];

const SAMPLE_TEMPLATES = [
  {
    deliveryOptionId: 'doorstep_parcel',
    itemTitle: 'Solar Rechargeable LED Lantern & Phone Bank',
    pickupHubSuffix: 'Block Parcel Hub',
    customerName: 'Sunita Devi',
    distanceKm: 5.4,
    weightKg: 1.8,
    roadNote: 'Paved Panchayat road up to village chauk',
    paymentMode: 'COD',
    codAmount: 899,
    payoutInr: 52,
  },
  {
    deliveryOptionId: 'block_express',
    itemTitle: 'Urgent Tractor Fan Belt & Hardware Kit',
    pickupHubSuffix: 'Block Bazaar Dispatch',
    customerName: 'Mahendra Singh',
    distanceKm: 3.8,
    weightKg: 3.2,
    roadNote: 'Main Block road, fast handover',
    paymentMode: 'PREPAID',
    codAmount: 0,
    payoutInr: 80,
  },
  {
    deliveryOptionId: 'agri_supply',
    itemTitle: 'Hybrid Paddy Seed Pack (20 kg) & Micronutrient',
    pickupHubSuffix: 'Block Krishi Kendra',
    customerName: 'Harishchandra Patel',
    distanceKm: 8.6,
    weightKg: 22.0,
    roadNote: 'Last 600m kachcha farm track (bike/e-rickshaw ok)',
    paymentMode: 'COD',
    codAmount: 1650,
    payoutInr: 135,
  },
  {
    deliveryOptionId: 'rural_pharmacy',
    itemTitle: 'Essential Diabetes & BP Medicine Kit (Priority)',
    pickupHubSuffix: 'Block CHC Medical Counter',
    customerName: 'Kamla Verma',
    distanceKm: 4.2,
    weightKg: 0.6,
    roadNote: 'Priority medical drop near Primary School',
    paymentMode: 'PREPAID',
    codAmount: 0,
    payoutInr: 70,
  },
  {
    deliveryOptionId: 'hub_pickup',
    itemTitle: 'Batch of 4 E-Commerce Parcels (CSC Sahayata Point)',
    pickupHubSuffix: 'Block Consolidation Center',
    customerName: 'Gram CSC - Rajesh Kirana',
    distanceKm: 6.9,
    weightKg: 9.5,
    roadNote: 'Single drop at Panchayat CSC / Kirana store',
    paymentMode: 'PREPAID',
    codAmount: 0,
    payoutInr: 112,
  },
  {
    deliveryOptionId: 'mandi_reverse',
    itemTitle: 'SHG Handmade Pickle Crates -> Block Hub',
    pickupHubSuffix: 'Village Mahila SHG Center',
    customerName: 'Block Mandi Dispatch Desk',
    distanceKm: 7.3,
    weightKg: 15.0,
    roadNote: 'Pickup from village SHG & drop at Block Hub',
    paymentMode: 'PREPAID',
    codAmount: 0,
    payoutInr: 95,
  },
];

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

function randomDigits(len) {
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += Math.floor(Math.random() * 10);
  }
  return out;
}

function findBlockInfo(stateName, districtName, blockName) {
  const s = indiaLgd.find(
    (item) => item.state.toLowerCase() === String(stateName || '').trim().toLowerCase()
  );
  if (!s) return null;
  const d = s.districts.find(
    (item) => item.district.toLowerCase() === String(districtName || '').trim().toLowerCase()
  );
  if (!d) return null;
  const matchedBlock = d.blocks.find(
    (b) => String(b).toLowerCase() === String(blockName || '').trim().toLowerCase()
  );
  const resolvedBlock = matchedBlock || String(blockName || '').trim();
  if (!resolvedBlock) return null;

  return {
    state: s.state,
    district: d.district,
    block: resolvedBlock,
    pincode: `${s.code.padStart(2, '0')}${String(d.code || '001').slice(-4).padStart(4, '0')}`.slice(0, 6),
    terrain: 'Rural Block & Gram Panchayat Roads',
    villages: [
      `${resolvedBlock} Khas`,
      `${resolvedBlock} Bazar`,
      `${resolvedBlock} CSC Kendra`,
      `${resolvedBlock} Gram Panchayat`,
    ],
  };
}

function ensureSenderAccountsInitialized(db) {
  if (!Array.isArray(db.senderAccounts)) {
    db.senderAccounts = [
      {
        id: 1,
        userCode: 'DLR-1001',
        accountType: 'DEALER',
        fullName: 'Mohan Gupta',
        shopName: 'Kisan Agro Center',
        phone: '9811223344',
        password: 'dealer1234',
        pickupAddress: 'Main Mandi Road, Near Bus Stand, Pindra Bazar',
        defaultState: 'Uttar Pradesh',
        defaultDistrict: 'Varanasi',
        defaultBlock: 'Pindra',
        createdAt: new Date().toISOString(),
      },
    ];
    db.nextSenderId = 2;
  }
  if (!db.nextSenderId) {
    db.nextSenderId = db.senderAccounts.length + 1;
  }
}

function loadDb() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      ensureSenderAccountsInitialized(parsed);
      return parsed;
    }
  } catch {
    // reset on corrupt storage
  }

  const demoPartner = {
    id: 1,
    partnerCode: 'RDP-1001',
    fullName: 'Ramesh Kumar',
    phone: '9876543210',
    password: 'demo1234',
    vehicleType: 'Two-Wheeler / Bike',
    vehicleNumber: 'UP-65-AB-4821',
    idLast4: '4912',
    isVerified: true,
    enabledOptions: DELIVERY_OPTIONS.map((o) => o.id),
    createdAt: new Date().toISOString(),
  };

  const initialDb = {
    nextPartnerId: 2,
    nextSenderId: 2,
    nextAreaId: 2,
    nextDeliveryId: 1,
    partners: [demoPartner],
    senderAccounts: [],
    areas: [
      {
        id: 1,
        partnerId: 1,
        state: 'Uttar Pradesh',
        district: 'Varanasi',
        block: 'Pindra',
        pincode: '221206',
        terrain: 'Plain / Mixed Link Roads',
        villages: ['Pindra Bazar', 'Phoolpur', 'Sindhora', 'Mangari'],
        isActive: true,
      },
    ],
    deliveries: [],
  };
  ensureSenderAccountsInitialized(initialDb);
  ensureBlockOrdersSeeded(initialDb, 'Uttar Pradesh', 'Varanasi', 'Pindra');
  saveDb(initialDb);
  return initialDb;
}

function saveDb(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function ensureBlockOrdersSeeded(db, state, district, block) {
  if (!state || !district || !block) return;
  const count = db.deliveries.filter(
    (d) =>
      d.state.toLowerCase() === state.toLowerCase() &&
      d.district.toLowerCase() === district.toLowerCase() &&
      d.block.toLowerCase() === block.toLowerCase() &&
      d.status === 'AVAILABLE'
  ).length;
  if (count >= 4) return;

  const info = findBlockInfo(state, district, block);
  const villages = info?.villages || [`${block} Khas`, `${block} Bazar`, `${block} CSC`, `${block} Rural`];
  const pincode = info?.pincode || '221001';

  SAMPLE_TEMPLATES.forEach((tpl, idx) => {
    const opt = DELIVERY_OPTIONS.find((o) => o.id === tpl.deliveryOptionId);
    const village = villages[idx % villages.length];
    const id = db.nextDeliveryId++;
    db.deliveries.push({
      id,
      trackingCode: `RDL-${randomDigits(6)}`,
      state: info ? info.state : state,
      district: info ? info.district : district,
      block: info ? info.block : block,
      village,
      pincode,
      deliveryOptionId: tpl.deliveryOptionId,
      deliveryOptionName: opt?.name || tpl.deliveryOptionId,
      deliveryCategory: opt?.category || 'General',
      etaLabel: opt?.etaLabel || 'Same Day',
      itemTitle: tpl.itemTitle,
      pickupHub:
        tpl.deliveryOptionId === 'mandi_reverse'
          ? `${village} SHG Collection Point`
          : `${block} ${tpl.pickupHubSuffix}`,
      customerName: tpl.customerName,
      customerPhone: `98${randomDigits(8)}`,
      distanceKm: tpl.distanceKm,
      weightKg: tpl.weightKg,
      roadNote: tpl.roadNote,
      paymentMode: tpl.paymentMode,
      codAmount: tpl.codAmount,
      payoutInr: tpl.payoutInr,
      otpCode: String(1000 + Math.floor(Math.random() * 9000)),
      status: 'AVAILABLE',
      partnerId: null,
      acceptedAt: null,
      deliveredAt: null,
      createdAt: new Date().toISOString(),
    });
  });
}

function getPartnerFromToken(db, token) {
  if (!token || !token.startsWith('offline:')) return null;
  const partnerId = Number(token.slice('offline:'.length));
  return db.partners.find((p) => p.id === partnerId) || null;
}

function publicPartner(p) {
  const { password: _pw, ...rest } = p;
  return rest;
}

export async function handleLocalApi(path, options = {}, token = '') {
  const [pathname, queryStr = ''] = path.split('?');
  const query = Object.fromEntries(new URLSearchParams(queryStr));
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};
  const db = loadDb();

  if (pathname === '/areas/hierarchy' && method === 'GET') {
    return { states: indiaLgd };
  }

  if (pathname === '/deliveries/public/coverage' && method === 'GET') {
    const { state, district, block } = query;
    if (!state || !district || !block) {
      return { area: null, blockMeta: null, partners: [], options: DELIVERY_OPTIONS };
    }
    const info = findBlockInfo(state, district, block);
    const resolvedState = info ? info.state : String(state).trim();
    const resolvedDistrict = info ? info.district : String(district).trim();
    const resolvedBlock = info ? info.block : String(block).trim();

    const matchingPartnerIds = new Set(
      db.areas
        .filter(
          (a) =>
            a.state.toLowerCase() === resolvedState.toLowerCase() &&
            a.district.toLowerCase() === resolvedDistrict.toLowerCase() &&
            a.block.toLowerCase() === resolvedBlock.toLowerCase()
        )
        .map((a) => a.partnerId)
    );

    const partners = db.partners
      .filter((p) => matchingPartnerIds.has(p.id))
      .map((p) => ({
        partnerCode: p.partnerCode,
        fullName: p.fullName,
        vehicleType: p.vehicleType,
        enabledOptions: p.enabledOptions || [],
      }));

    return {
      area: { state: resolvedState, district: resolvedDistrict, block: resolvedBlock },
      blockMeta: info ? { pincode: info.pincode, terrain: info.terrain, villages: info.villages } : null,
      partners,
      options: DELIVERY_OPTIONS,
    };
  }

  if (pathname === '/deliveries/public/book' && method === 'POST') {
    const cleanSenderType = String(body.senderType || 'CUSTOMER').toUpperCase() === 'DEALER' ? 'DEALER' : 'CUSTOMER';
    const cleanSenderPhone = normalizePhone(body.senderPhone);
    const cleanReceiverPhone = normalizePhone(body.receiverPhone);
    if (!body.senderName || String(body.senderName).trim().length < 2) {
      throw new Error('Please enter the Customer or Dealer name.');
    }
    if (cleanSenderPhone.length < 10) {
      throw new Error('Please enter a valid 10-digit sender mobile number.');
    }
    if (!body.state || !body.district || !body.block) {
      throw new Error('Please select destination (a) State, (b) District, and (c) Block.');
    }
    if (!body.productName || String(body.productName).trim().length < 2) {
      throw new Error('Please specify what product/package you want to send.');
    }
    if (!body.receiverName || String(body.receiverName).trim().length < 2) {
      throw new Error('Please enter the receiver name.');
    }

    const opt = DELIVERY_OPTIONS.find((o) => o.id === body.deliveryOptionId) || DELIVERY_OPTIONS[0];
    const info = findBlockInfo(body.state, body.district, body.block);
    const resolvedState = info ? info.state : String(body.state).trim();
    const resolvedDistrict = info ? info.district : String(body.district).trim();
    const resolvedBlock = info ? info.block : String(body.block).trim();
    const targetVillage = String(body.village || '').trim() || info?.villages?.[0] || `${resolvedBlock} Khas`;
    const resolvedPincode = String(body.pincode || info?.pincode || '221001').trim();
    const cleanQty = Math.max(1, Number(body.quantity) || 1);
    const cleanWeight = Math.max(0.2, Number(body.weightKg) || 2.0);
    const cleanPayment = String(body.paymentMode || 'COD').toUpperCase() === 'PREPAID' ? 'PREPAID' : 'COD';
    const cleanCod = cleanPayment === 'COD' ? Math.max(0, Number(body.codAmount) || 0) : 0;
    const resolvedPaymentMethod = String(
      body.paymentMethod || (cleanPayment === 'COD' ? 'COD_CASH' : 'UPI')
    ).toUpperCase();
    const paymentRef =
      resolvedPaymentMethod === 'COD_CASH' ? `COD-${randomDigits(6)}` : `PAY-${randomDigits(6)}`;
    const resolvedCategory = String(body.productCategory || opt.category).trim();
    const fees = calculateOrderFees({
      basePayoutInr: opt.basePayoutInr,
      productCategory: resolvedCategory,
      deliveryOptionId: opt.id,
      weightKg: cleanWeight,
      paymentMode: cleanPayment,
      codAmount: cleanCod,
    });

    const senderAccount =
      token && token.startsWith('sender:')
        ? db.senderAccounts.find((a) => a.id === Number(token.slice('sender:'.length)))
        : null;

    const created = {
      id: db.nextDeliveryId++,
      trackingCode: `RDL-${randomDigits(6)}`,
      state: resolvedState,
      district: resolvedDistrict,
      block: resolvedBlock,
      village: targetVillage,
      pincode: resolvedPincode,
      deliveryOptionId: opt.id,
      deliveryOptionName: opt.name,
      deliveryCategory: opt.category,
      etaLabel: opt.etaLabel,
      itemTitle: String(body.productName).trim(),
      productCategory: resolvedCategory,
      quantity: cleanQty,
      packageNotes: String(body.packageNotes || '').trim(),
      senderType: cleanSenderType,
      senderName: String(body.senderName).trim(),
      senderPhone: cleanSenderPhone,
      senderAccountId: senderAccount?.id || null,
      senderUserCode: senderAccount?.userCode || '',
      pickupHub:
        String(body.pickupAddress || '').trim() ||
        `${String(body.senderName).trim()} (${cleanSenderType === 'DEALER' ? 'Dealer Shop' : 'Customer Pickup'})`,
      customerName: String(body.receiverName).trim(),
      customerPhone: cleanReceiverPhone || cleanSenderPhone,
      distanceKm: 5.5,
      weightKg: cleanWeight,
      roadNote: String(body.packageNotes || '').trim() || `${cleanSenderType === 'DEALER' ? 'Dealer dispatch' : 'Customer parcel'} · ${opt.terrainNote}`,
      paymentMode: cleanPayment,
      paymentMethod: resolvedPaymentMethod,
      paymentRef,
      codAmount: cleanCod,
      payoutInr: fees.deliveryFeeInr,
      appFeeInr: fees.appFeeInr,
      totalServiceFeeInr: fees.totalServiceFeeInr,
      otpCode: String(1000 + Math.floor(Math.random() * 9000)),
      status: 'AVAILABLE',
      currentLocation: `Waiting for pickup at ${
        String(body.pickupAddress || '').trim() ||
        `${String(body.senderName).trim()} (${cleanSenderType === 'DEALER' ? 'Dealer Shop' : 'Customer Pickup'})`
      }`,
      locationUpdatedAt: new Date().toISOString(),
      partnerId: null,
      acceptedAt: null,
      deliveredAt: null,
      createdAt: new Date().toISOString(),
    };
    db.deliveries.push(created);
    saveDb(db);

    const matchingPartnersCount = new Set(
      db.areas
        .filter(
          (a) =>
            a.state.toLowerCase() === resolvedState.toLowerCase() &&
            a.district.toLowerCase() === resolvedDistrict.toLowerCase() &&
            a.block.toLowerCase() === resolvedBlock.toLowerCase()
        )
        .map((a) => a.partnerId)
    ).size;

    return {
      message: `Package request ${created.trackingCode} dispatched to ${resolvedBlock}, ${resolvedDistrict}!`,
      matchingPartnersCount,
      feeBreakdown: fees,
      delivery: created,
    };
  }

  if (pathname === '/deliveries/public/track' && method === 'GET') {
    const attachPartner = (d) => {
      const p = d.partnerId ? db.partners.find((x) => x.id === d.partnerId) : null;
      return {
        ...d,
        assignedPartner: p
          ? { partnerCode: p.partnerCode, fullName: p.fullName, vehicleType: p.vehicleType }
          : null,
      };
    };
    if (query.trackingCode) {
      const found = db.deliveries.find(
        (d) => d.trackingCode.toUpperCase() === String(query.trackingCode).trim().toUpperCase()
      );
      if (!found) throw new Error('No package found with that Tracking Code.');
      return { deliveries: [attachPartner(found)] };
    }
    if (query.phone) {
      const clean = normalizePhone(query.phone);
      const list = db.deliveries
        .filter((d) => d.senderPhone === clean || d.customerPhone === clean)
        .sort((a, b) => b.id - a.id)
        .slice(0, 20)
        .map(attachPartner);
      return { deliveries: list };
    }
    throw new Error('Provide a trackingCode or phone number to track.');
  }

  const getSenderHistoryLocal = (acc) =>
    db.deliveries
      .filter((d) => d.senderAccountId === acc.id || (d.senderPhone && d.senderPhone === acc.phone))
      .sort((a, b) => b.id - a.id)
      .slice(0, 50)
      .map((d) => {
        const p = d.partnerId ? db.partners.find((x) => x.id === d.partnerId) : null;
        return {
          ...d,
          assignedPartner: p
            ? { partnerCode: p.partnerCode, fullName: p.fullName, vehicleType: p.vehicleType }
            : null,
        };
      });

  const publicSender = (acc) => {
    const { password: _pw, ...rest } = acc;
    return rest;
  };

  if (pathname === '/sender-auth/register' && method === 'POST') {
    const cleanType = String(body.accountType || 'DEALER').toUpperCase() === 'CUSTOMER' ? 'CUSTOMER' : 'DEALER';
    const cleanPhone = normalizePhone(body.phone);
    if (!body.fullName || String(body.fullName).trim().length < 2) {
      throw new Error('Please enter your full name.');
    }
    if (cleanType === 'DEALER' && (!body.shopName || String(body.shopName).trim().length < 2)) {
      throw new Error('Please enter your Dealer / Shop name.');
    }
    if (cleanPhone.length < 10) {
      throw new Error('Please enter a valid 10-digit mobile number.');
    }
    if (!body.password || String(body.password).length < 4) {
      throw new Error('Password must be at least 4 characters.');
    }
    if (db.senderAccounts.some((a) => a.phone === cleanPhone)) {
      throw new Error('An account with this mobile number already exists. Please log in.');
    }

    const prefix = cleanType === 'DEALER' ? 'DLR' : 'USR';
    const acc = {
      id: db.nextSenderId++,
      userCode: `${prefix}-${randomDigits(4)}`,
      accountType: cleanType,
      fullName: String(body.fullName).trim(),
      shopName: String(body.shopName || '').trim(),
      phone: cleanPhone,
      password: String(body.password),
      pickupAddress: String(body.pickupAddress || '').trim(),
      defaultState: String(body.defaultState || '').trim(),
      defaultDistrict: String(body.defaultDistrict || '').trim(),
      defaultBlock: String(body.defaultBlock || '').trim(),
      createdAt: new Date().toISOString(),
    };
    db.senderAccounts.push(acc);
    saveDb(db);
    return {
      token: `sender:${acc.id}`,
      account: publicSender(acc),
      history: getSenderHistoryLocal(acc),
    };
  }

  if (pathname === '/sender-auth/login' && method === 'POST') {
    const raw = String(body.identifier || '').trim();
    const digits = normalizePhone(raw);
    const acc = db.senderAccounts.find(
      (a) =>
        (a.userCode.toUpperCase() === raw.toUpperCase() || (digits && a.phone === digits)) &&
        a.password === String(body.password || '')
    );
    if (!acc) throw new Error('Invalid User ID / Mobile Number or Password.');
    return {
      token: `sender:${acc.id}`,
      account: publicSender(acc),
      history: getSenderHistoryLocal(acc),
    };
  }

  if (pathname === '/sender-auth/demo' && method === 'POST') {
    const acc = db.senderAccounts.find((a) => a.userCode === 'DLR-1001');
    if (!acc) throw new Error('Demo dealer unavailable.');
    return {
      token: `sender:${acc.id}`,
      account: publicSender(acc),
      history: getSenderHistoryLocal(acc),
    };
  }

  if (pathname === '/sender-auth/me' && method === 'GET') {
    if (!token || !token.startsWith('sender:')) throw new Error('Please log in.');
    const acc = db.senderAccounts.find((a) => a.id === Number(token.slice('sender:'.length)));
    if (!acc) throw new Error('Account not found.');
    return { account: publicSender(acc), history: getSenderHistoryLocal(acc) };
  }

  if (pathname === '/auth/register' && method === 'POST') {
    const cleanPhone = normalizePhone(body.phone);
    if (!body.fullName || String(body.fullName).trim().length < 2) {
      throw new Error('Please enter your full name (at least 2 characters).');
    }
    if (cleanPhone.length < 10) {
      throw new Error('Please enter a valid 10-digit mobile number.');
    }
    if (!body.password || String(body.password).length < 4) {
      throw new Error('Password must be at least 4 characters.');
    }
    if (db.partners.some((p) => p.phone === cleanPhone)) {
      throw new Error('An account with this mobile number already exists. Please log in.');
    }

    const partner = {
      id: db.nextPartnerId++,
      partnerCode: `RDP-${randomDigits(4)}`,
      fullName: String(body.fullName).trim(),
      phone: cleanPhone,
      password: String(body.password),
      vehicleType: body.vehicleType || 'Two-Wheeler / Bike',
      vehicleNumber: String(body.vehicleNumber || '').trim().toUpperCase(),
      idLast4: String(body.idLast4 || '').replace(/\D/g, '').slice(-4),
      isVerified: true,
      enabledOptions: DELIVERY_OPTIONS.map((o) => o.id),
      createdAt: new Date().toISOString(),
    };
    db.partners.push(partner);
    saveDb(db);
    return {
      token: `offline:${partner.id}`,
      partner: publicPartner(partner),
      areas: [],
    };
  }

  if (pathname === '/auth/login' && method === 'POST') {
    const rawIdentifier = String(body.identifier || body.phone || '').trim();
    const cleanPhone = normalizePhone(rawIdentifier);
    const partner = db.partners.find(
      (p) =>
        (p.partnerCode.toUpperCase() === rawIdentifier.toUpperCase() || (cleanPhone && p.phone === cleanPhone)) &&
        p.password === String(body.password || '')
    );
    if (!partner) {
      throw new Error('Invalid mobile number / Partner ID or password.');
    }
    const areas = db.areas.filter((a) => a.partnerId === partner.id);
    return { token: `offline:${partner.id}`, partner: publicPartner(partner), areas };
  }

  if (pathname === '/auth/demo' && method === 'POST') {
    const partner = db.partners.find((p) => p.phone === '9876543210');
    if (!partner) throw new Error('Demo partner unavailable.');
    const areas = db.areas.filter((a) => a.partnerId === partner.id);
    return { token: `offline:${partner.id}`, partner: publicPartner(partner), areas };
  }

  const partner = getPartnerFromToken(db, token);
  if (!partner) {
    throw new Error('Authentication required. Please log in.');
  }

  if (pathname === '/auth/me' && method === 'GET') {
    const areas = db.areas.filter((a) => a.partnerId === partner.id);
    return { partner: publicPartner(partner), areas };
  }

  if (pathname === '/auth/options' && method === 'PATCH') {
    const validIds = new Set(DELIVERY_OPTIONS.map((o) => o.id));
    partner.enabledOptions = Array.isArray(body.enabledOptions)
      ? body.enabledOptions.filter((id) => validIds.has(id))
      : partner.enabledOptions;
    saveDb(db);
    return { partner: publicPartner(partner) };
  }

  if (pathname === '/areas/select' && method === 'POST') {
    const { state, district, block, pincode = '' } = body;
    if (!state || !district || !block) {
      throw new Error('Please select (a) State, (b) District, and (c) Block.');
    }
    const info = findBlockInfo(state, district, block);
    const resolvedState = info ? info.state : String(state).trim();
    const resolvedDistrict = info ? info.district : String(district).trim();
    const resolvedBlock = info ? info.block : String(block).trim();
    const resolvedPincode = String(pincode || info?.pincode || '').trim();
    const resolvedVillages = info?.villages || [`${resolvedBlock} Khas`, `${resolvedBlock} Rural`];

    db.areas.forEach((a) => {
      if (a.partnerId === partner.id) a.isActive = false;
    });

    let area = db.areas.find(
      (a) =>
        a.partnerId === partner.id &&
        a.state.toLowerCase() === resolvedState.toLowerCase() &&
        a.district.toLowerCase() === resolvedDistrict.toLowerCase() &&
        a.block.toLowerCase() === resolvedBlock.toLowerCase()
    );

    if (area) {
      area.isActive = true;
      area.pincode = resolvedPincode;
      area.villages = resolvedVillages;
      area.terrain = info?.terrain || 'Rural Block Area';
    } else {
      area = {
        id: db.nextAreaId++,
        partnerId: partner.id,
        state: resolvedState,
        district: resolvedDistrict,
        block: resolvedBlock,
        pincode: resolvedPincode,
        terrain: info?.terrain || 'Rural Block Area',
        villages: resolvedVillages,
        isActive: true,
      };
      db.areas.unshift(area);
    }

    ensureBlockOrdersSeeded(db, resolvedState, resolvedDistrict, resolvedBlock);
    saveDb(db);

    const areas = db.areas.filter((a) => a.partnerId === partner.id);
    return {
      message: `Operating area set to ${resolvedBlock}, ${resolvedDistrict}, ${resolvedState}`,
      areas,
      activeArea: area,
    };
  }

  if (pathname.startsWith('/areas/') && method === 'DELETE') {
    const id = Number(pathname.split('/').pop());
    db.areas = db.areas.filter((a) => !(a.id === id && a.partnerId === partner.id));
    const areas = db.areas.filter((a) => a.partnerId === partner.id);
    if (areas.length > 0 && !areas.some((a) => a.isActive)) {
      areas[0].isActive = true;
    }
    saveDb(db);
    return { areas, activeArea: areas.find((a) => a.isActive) || null };
  }

  const partnerAreas = db.areas.filter((a) => a.partnerId === partner.id);
  const activeArea =
    query.state && query.district && query.block
      ? { state: query.state, district: query.district, block: query.block }
      : partnerAreas.find((a) => a.isActive) || partnerAreas[0] || null;

  if (pathname === '/deliveries/options' && method === 'GET') {
    const enabledSet = new Set(partner.enabledOptions || []);
    if (activeArea) {
      ensureBlockOrdersSeeded(db, activeArea.state, activeArea.district, activeArea.block);
      saveDb(db);
    }
    const optionsList = DELIVERY_OPTIONS.map((opt) => {
      const matching = activeArea
        ? db.deliveries.filter(
            (d) =>
              d.status === 'AVAILABLE' &&
              d.deliveryOptionId === opt.id &&
              d.state.toLowerCase() === activeArea.state.toLowerCase() &&
              d.district.toLowerCase() === activeArea.district.toLowerCase() &&
              d.block.toLowerCase() === activeArea.block.toLowerCase()
          )
        : [];
      return {
        ...opt,
        isEnabledByPartner: enabledSet.has(opt.id),
        vehicleCompatible: opt.recommendedVehicles.includes(partner.vehicleType),
        availableOrdersCount: matching.length,
        avgBlockPayoutInr: opt.basePayoutInr,
      };
    });
    return { area: activeArea, options: optionsList };
  }

  if (pathname === '/deliveries/available' && method === 'GET') {
    if (!activeArea) return { area: null, deliveries: [] };
    ensureBlockOrdersSeeded(db, activeArea.state, activeArea.district, activeArea.block);
    saveDb(db);

    let list = db.deliveries.filter(
      (d) =>
        d.status === 'AVAILABLE' &&
        d.state.toLowerCase() === activeArea.state.toLowerCase() &&
        d.district.toLowerCase() === activeArea.district.toLowerCase() &&
        d.block.toLowerCase() === activeArea.block.toLowerCase()
    );

    if (query.optionId && query.optionId !== 'ALL') {
      list = list.filter((d) => d.deliveryOptionId === query.optionId);
    }
    if (query.paymentMode && query.paymentMode !== 'ALL') {
      list = list.filter((d) => d.paymentMode.toUpperCase() === query.paymentMode.toUpperCase());
    }
    if (query.sort === 'distance') {
      list.sort((a, b) => a.distanceKm - b.distanceKm);
    } else if (query.sort === 'payout') {
      list.sort((a, b) => b.payoutInr - a.payoutInr);
    } else {
      const priority = (d) => (d.senderType === 'CUSTOMER' || d.senderType === 'DEALER' ? 0 : 1);
      list.sort((a, b) => priority(a) - priority(b) || b.id - a.id);
    }
    return { area: activeArea, deliveries: list };
  }

  if (pathname === '/deliveries/my' && method === 'GET') {
    const deliveries = db.deliveries
      .filter((d) => d.partnerId === partner.id)
      .sort((a, b) => b.id - a.id);
    const completed = deliveries.filter((d) => d.status === 'DELIVERED');
    const active = deliveries.filter((d) => d.status !== 'DELIVERED');
    return {
      deliveries,
      stats: {
        activeCount: active.length,
        completedCount: completed.length,
        totalEarnedInr: completed.reduce((s, d) => s + d.payoutInr, 0),
        codCollectedInr: completed
          .filter((d) => d.paymentMode === 'COD')
          .reduce((s, d) => s + d.codAmount, 0),
      },
    };
  }

  if (pathname.endsWith('/accept') && method === 'POST') {
    const id = Number(pathname.split('/')[2]);
    const item = db.deliveries.find((d) => d.id === id);
    if (!item) throw new Error('Delivery task not found.');
    if (item.status !== 'AVAILABLE') throw new Error('Already claimed.');
    item.status = 'ACCEPTED';
    item.partnerId = partner.id;
    item.acceptedAt = new Date().toISOString();
    item.currentLocation = `Partner heading to pickup at ${item.pickupHub}`;
    item.locationUpdatedAt = new Date().toISOString();
    saveDb(db);
    return { delivery: item };
  }

  if (pathname.endsWith('/status') && method === 'PATCH') {
    const id = Number(pathname.split('/')[2]);
    const item = db.deliveries.find((d) => d.id === id && d.partnerId === partner.id);
    if (!item) throw new Error('Assigned delivery not found.');
    if (body.status === 'DELIVERED') {
      if (!body.otp || String(body.otp).trim() !== String(item.otpCode)) {
        throw new Error('Incorrect 4-digit customer OTP. Check the demo OTP shown in the input.');
      }
      item.status = 'DELIVERED';
      item.deliveredAt = new Date().toISOString();
      item.currentLocation = `Delivered at ${item.village}, ${item.block}, ${item.district}`;
      item.locationUpdatedAt = new Date().toISOString();
    } else {
      item.status = body.status;
      item.currentLocation =
        body.status === 'PICKED_UP'
          ? `Picked up — at ${item.block} Transit Hub`
          : `In transit on ${item.block} → ${item.village} route`;
      item.locationUpdatedAt = new Date().toISOString();
    }
    saveDb(db);
    return { delivery: item };
  }

  if (pathname.endsWith('/location') && method === 'PATCH') {
    const id = Number(pathname.split('/')[2]);
    const item = db.deliveries.find((d) => d.id === id && d.partnerId === partner.id);
    if (!item) throw new Error('Assigned delivery not found.');
    if (!body.currentLocation || String(body.currentLocation).trim().length < 2) {
      throw new Error('Please enter a valid checkpoint location.');
    }
    item.currentLocation = String(body.currentLocation).trim();
    item.locationUpdatedAt = new Date().toISOString();
    saveDb(db);
    return { delivery: item };
  }

  if (pathname === '/deliveries/simulate' && method === 'POST') {
    const st = body.state || activeArea?.state;
    const dist = body.district || activeArea?.district;
    const blk = body.block || activeArea?.block;
    if (!st || !dist || !blk) throw new Error('Select an operating Block first.');
    const opt = DELIVERY_OPTIONS.find((o) => o.id === body.deliveryOptionId) || DELIVERY_OPTIONS[0];
    const info = findBlockInfo(st, dist, blk);
    const village = body.village || info?.villages?.[0] || `${blk} Khas`;
    const paymentMode = String(body.paymentMode || 'COD').toUpperCase() === 'PREPAID' ? 'PREPAID' : 'COD';
    const created = {
      id: db.nextDeliveryId++,
      trackingCode: `RDL-${randomDigits(6)}`,
      state: info?.state || st,
      district: info?.district || dist,
      block: info?.block || blk,
      village,
      pincode: info?.pincode || '221001',
      deliveryOptionId: opt.id,
      deliveryOptionName: opt.name,
      deliveryCategory: opt.category,
      etaLabel: opt.etaLabel,
      itemTitle: body.itemTitle || `${opt.category} Order for ${village}`,
      pickupHub: `${blk} ${opt.hubSource}`,
      customerName: body.customerName || 'Gramin Customer',
      customerPhone: `97${randomDigits(8)}`,
      distanceKm: Number(body.distanceKm) || 5.0,
      weightKg: Number(body.weightKg) || 2.0,
      roadNote: opt.terrainNote,
      paymentMode,
      codAmount: paymentMode === 'COD' ? Number(body.codAmount) || 500 : 0,
      payoutInr: Math.round(opt.basePayoutInr + (Number(body.distanceKm) || 4) * 4),
      otpCode: String(1000 + Math.floor(Math.random() * 9000)),
      status: 'AVAILABLE',
      partnerId: null,
      acceptedAt: null,
      deliveredAt: null,
      createdAt: new Date().toISOString(),
    };
    db.deliveries.push(created);
    saveDb(db);
    return { delivery: created };
  }

  throw new Error(`Unsupported local route: ${method} ${pathname}`);
}
