export const CATEGORY_APP_FEES = {
  'Documents & Important Mail': 8,
  'Groceries & Daily Essentials': 12,
  'Farmer Produce / SHG Goods': 14,
  'Clothing & E-Commerce Parcel': 15,
  'Medicines & Healthcare': 18,
  'Agri Seeds, Fertilizer & Tools': 22,
  'Electronics & Spare Parts': 25,
};

export const OPTION_APP_FEES = {
  hub_pickup: 5,
  doorstep_parcel: 10,
  mandi_reverse: 12,
  rural_pharmacy: 14,
  agri_supply: 16,
  block_express: 20,
};

export function calculateOrderFees({
  basePayoutInr = 45,
  productCategory = 'Clothing & E-Commerce Parcel',
  deliveryOptionId = 'doorstep_parcel',
  weightKg = 2,
  paymentMode = 'COD',
  codAmount = 0,
}) {
  const cleanWeight = Math.max(0.2, Number(weightKg) || 2.0);
  const deliveryFeeInr = Math.round(Number(basePayoutInr || 45) + cleanWeight * 3);
  const categoryFeeInr = CATEGORY_APP_FEES[productCategory] ?? 15;
  const optionModeFeeInr = OPTION_APP_FEES[deliveryOptionId] ?? 10;
  const appFeeInr = categoryFeeInr + optionModeFeeInr;
  const totalServiceFeeInr = deliveryFeeInr + appFeeInr;
  const isCod = String(paymentMode).toUpperCase() !== 'PREPAID';
  const cleanCod = isCod ? Math.max(0, Number(codAmount) || 0) : 0;

  return {
    deliveryFeeInr,
    categoryFeeInr,
    optionModeFeeInr,
    appFeeInr,
    totalServiceFeeInr,
    totalPayableOnDeliveryInr: isCod ? cleanCod + totalServiceFeeInr : 0,
  };
}
