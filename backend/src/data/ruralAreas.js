const indiaLgd = require('./indiaLgd.json');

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

// Curated village/pincode enrichment for highlighted blocks; all other LGD blocks get sensible rural defaults.
const CURATED_BLOCK_META = {
  'uttar pradesh|varanasi|pindra': {
    pincode: '221206',
    villages: ['Pindra Bazar', 'Phoolpur', 'Sindhora', 'Mangari'],
    terrain: 'Plain / Mixed Link Roads',
  },
  'uttar pradesh|varanasi|arajiline': {
    pincode: '221302',
    villages: ['Raja Talab', 'Kachhawa Road', 'Bhatpurwa', 'Jakhini'],
    terrain: 'Highway + Village Lanes',
  },
  'uttar pradesh|varanasi|chiraigaon': {
    pincode: '221112',
    villages: ['Chiraigaon', 'Umraha', 'Sandaha', 'Barai'],
    terrain: 'Semi-Rural & Riverbank',
  },
  'uttar pradesh|varanasi|sewapuri': {
    pincode: '221403',
    villages: ['Sewapuri', 'Kapseti', 'Hathi Bazar', 'Baraki'],
    terrain: 'Rural Agricultural Belt',
  },
  'bihar|nalanda|rajgir': {
    pincode: '803116',
    villages: ['Rajgir Rural', 'Pilkhich', 'Nahu', 'Silao'],
    terrain: 'Foothills & Rural Plains',
  },
  'maharashtra|pune|baramati': {
    pincode: '413102',
    villages: ['Malegaon Bk', 'Supe', 'Katewadi', 'Morgaon'],
    terrain: 'Irrigated Agri Belt',
  },
};

const RURAL_HIERARCHY = indiaLgd;

function findBlockInfo(stateName, districtName, blockName) {
  const s = RURAL_HIERARCHY.find(
    (item) => item.state.toLowerCase() === String(stateName || '').trim().toLowerCase()
  );
  if (!s) return null;

  const d = s.districts.find(
    (item) => item.district.toLowerCase() === String(districtName || '').trim().toLowerCase()
  );
  if (!d) return null;

  const targetBlock = String(blockName || '').trim().toLowerCase();
  const matchedBlock = d.blocks.find((b) => String(b).toLowerCase() === targetBlock);
  const resolvedBlock = matchedBlock || String(blockName || '').trim();
  if (!resolvedBlock) return null;

  const metaKey = `${s.state.toLowerCase()}|${d.district.toLowerCase()}|${resolvedBlock.toLowerCase()}`;
  const curated = CURATED_BLOCK_META[metaKey];

  return {
    state: s.state,
    district: d.district,
    block: resolvedBlock,
    pincode: curated?.pincode || `${s.code.padStart(2, '0')}${String(d.code || '001').slice(-4).padStart(4, '0')}`.slice(0, 6),
    terrain: curated?.terrain || 'Rural Block & Gram Panchayat Roads',
    villages: curated?.villages || [
      `${resolvedBlock} Khas`,
      `${resolvedBlock} Bazar`,
      `${resolvedBlock} CSC Kendra`,
      `${resolvedBlock} Gram Panchayat`,
    ],
  };
}

const CATEGORY_APP_FEES = {
  'Documents & Important Mail': 8,
  'Groceries & Daily Essentials': 12,
  'Farmer Produce / SHG Goods': 14,
  'Clothing & E-Commerce Parcel': 15,
  'Medicines & Healthcare': 18,
  'Agri Seeds, Fertilizer & Tools': 22,
  'Electronics & Spare Parts': 25,
};

const OPTION_APP_FEES = {
  hub_pickup: 5,
  doorstep_parcel: 10,
  mandi_reverse: 12,
  rural_pharmacy: 14,
  agri_supply: 16,
  block_express: 20,
};

function calculateOrderFees({ productCategory, deliveryOptionId, weightKg = 2, paymentMode = 'COD', codAmount = 0 }) {
  const option = DELIVERY_OPTIONS.find((o) => o.id === deliveryOptionId) || DELIVERY_OPTIONS[0];
  const cleanWeight = Math.max(0.2, Number(weightKg) || 2.0);
  const deliveryFeeInr = Math.round(option.basePayoutInr + cleanWeight * 3);
  const categoryFeeInr = CATEGORY_APP_FEES[productCategory] ?? 15;
  const optionModeFeeInr = OPTION_APP_FEES[option.id] ?? 10;
  const appFeeInr = categoryFeeInr + optionModeFeeInr;
  const totalServiceFeeInr = deliveryFeeInr + appFeeInr;
  const cleanPayment = String(paymentMode).toUpperCase() === 'PREPAID' ? 'PREPAID' : 'COD';
  const cleanCod = cleanPayment === 'COD' ? Math.max(0, Number(codAmount) || 0) : 0;

  return {
    deliveryFeeInr,
    categoryFeeInr,
    optionModeFeeInr,
    appFeeInr,
    totalServiceFeeInr,
    totalPayableOnDeliveryInr: cleanPayment === 'COD' ? cleanCod + totalServiceFeeInr : 0,
  };
}

module.exports = {
  DELIVERY_OPTIONS,
  RURAL_HIERARCHY,
  CATEGORY_APP_FEES,
  OPTION_APP_FEES,
  calculateOrderFees,
  findBlockInfo,
};
