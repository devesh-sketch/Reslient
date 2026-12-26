import React, { useEffect, useMemo, useState } from 'react';
import {
  Send,
  Store,
  User,
  MapPin,
  Package,
  Search,
  CheckCircle2,
  Truck,
  ShieldCheck,
  IndianRupee,
  RefreshCw,
  Navigation,
} from 'lucide-react';
import {
  apiFetch,
  buildTrackStreamUrl,
  getSenderToken,
  isUsingOfflineEngine,
  setSenderToken,
  senderApiFetch,
} from '../api/client';
import { calculateOrderFees } from '../utils/pricing';
import PaymentModal from './PaymentModal';
import SenderAccountPanel from './SenderAccountPanel';

const PRODUCT_CATEGORIES = [
  'Groceries & Daily Essentials',
  'Agri Seeds, Fertilizer & Tools',
  'Medicines & Healthcare',
  'Electronics & Spare Parts',
  'Clothing & E-Commerce Parcel',
  'Documents & Important Mail',
  'Farmer Produce / SHG Goods',
];

const RECENT_BOOKINGS_KEY = 'graminsetu_recent_sender_bookings';

export default function SenderPortal({ hierarchy }) {
  const [senderAccount, setSenderAccount] = useState(null);
  const [senderType, setSenderType] = useState('CUSTOMER'); // CUSTOMER | DEALER
  const [senderName, setSenderName] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');

  // Destination State -> District -> Block + Village
  const [state, setState] = useState('');
  const [district, setDistrict] = useState('');
  const [block, setBlock] = useState('');
  const [village, setVillage] = useState('');
  const [pincode, setPincode] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');

  // Product details
  const [productName, setProductName] = useState('');
  const [productCategory, setProductCategory] = useState(PRODUCT_CATEGORIES[0]);
  const [quantity, setQuantity] = useState('1');
  const [weightKg, setWeightKg] = useState('2.0');
  const [deliveryOptionId, setDeliveryOptionId] = useState('doorstep_parcel');
  const [packageNotes, setPackageNotes] = useState('');
  const [paymentMode, setPaymentMode] = useState('COD');
  const [codAmount, setCodAmount] = useState('500');

  // Block coverage + options preview
  const [coverage, setCoverage] = useState({ blockMeta: null, partners: [], options: [] });
  const [loadingCoverage, setLoadingCoverage] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [error, setError] = useState('');
  const [senderSessionNotice, setSenderSessionNotice] = useState('');
  const [createdOrder, setCreatedOrder] = useState(null);

  // Tracking lookup
  const [trackInput, setTrackInput] = useState('');
  const [trackedList, setTrackedList] = useState([]);
  const [trackError, setTrackError] = useState('');
  const [liveTrackConnected, setLiveTrackConnected] = useState(false);
  const [recentCodes, setRecentCodes] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(RECENT_BOOKINGS_KEY) || '[]');
    } catch {
      return [];
    }
  });

  const districtOptions = useMemo(() => {
    const found = hierarchy.find((s) => s.state === state);
    return found ? found.districts : [];
  }, [hierarchy, state]);

  const blockOptions = useMemo(() => {
    const found = districtOptions.find((d) => d.district === district);
    if (!found) return [];
    return (found.blocks || []).map((b) => (typeof b === 'string' ? b : b.block));
  }, [districtOptions, district]);

  useEffect(() => {
    if (!getSenderToken()) return;
    senderApiFetch('/sender-auth/me')
      .then((data) => {
        if (data?.account) {
          applySenderAccount(data.account, data.history || []);
        }
      })
      .catch(() => {
        setSenderToken('');
      });
  }, []);

  useEffect(() => {
    const onSessionExpired = (evt) => {
      if (evt?.detail?.role === 'sender') {
        setSenderToken('');
        setSenderAccount(null);
        setTrackedList([]);
        setSenderSessionNotice(
          evt.detail.message || 'Logged out because this account was signed in on another device.'
        );
      }
    };
    window.addEventListener('resilient-session-expired', onSessionExpired);
    return () => window.removeEventListener('resilient-session-expired', onSessionExpired);
  }, []);

  const trackedCodesKey = useMemo(
    () =>
      trackedList
        .map((d) => d?.trackingCode)
        .filter(Boolean)
        .slice(0, 50)
        .join(','),
    [trackedList]
  );

  const hasActiveTracked = useMemo(
    () => trackedList.some((d) => d?.status && d.status !== 'DELIVERED'),
    [trackedList]
  );

  function mergeTrackedUpdates(incomingList) {
    if (!Array.isArray(incomingList) || incomingList.length === 0) return;
    const byCode = new Map(
      incomingList.filter((d) => d?.trackingCode).map((d) => [d.trackingCode.toUpperCase(), d])
    );
    setTrackedList((prev) =>
      prev.map((d) => byCode.get(String(d.trackingCode || '').toUpperCase()) || d)
    );
    setCreatedOrder((prev) => {
      if (!prev?.delivery?.trackingCode) return prev;
      const updated = byCode.get(prev.delivery.trackingCode.toUpperCase());
      return updated ? { ...prev, delivery: updated } : prev;
    });
  }

  useEffect(() => {
    if (getSenderToken() || recentCodes.length === 0) return undefined;
    let cancelled = false;
    apiFetch(`/deliveries/public/track?codes=${encodeURIComponent(recentCodes.join(','))}`)
      .then((res) => {
        if (!cancelled && Array.isArray(res?.deliveries) && res.deliveries.length > 0) {
          setTrackedList((prev) => (prev.length === 0 ? res.deliveries : prev));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [recentCodes]);

  useEffect(() => {
    if (!senderAccount) return undefined;
    const timer = setInterval(() => {
      senderApiFetch('/sender-auth/me')
        .then((data) => {
          if (Array.isArray(data?.history)) {
            mergeTrackedUpdates(data.history);
          }
        })
        .catch(() => {});
    }, 6000);
    return () => clearInterval(timer);
  }, [senderAccount]);

  useEffect(() => {
    if (!trackedCodesKey) {
      setLiveTrackConnected(false);
      return undefined;
    }

    const codes = trackedCodesKey.split(',').filter(Boolean);
    const refreshTrackedQuietly = () => {
      apiFetch(`/deliveries/public/track?codes=${encodeURIComponent(codes.join(','))}`)
        .then((res) => {
          if (Array.isArray(res?.deliveries)) {
            mergeTrackedUpdates(res.deliveries);
          }
        })
        .catch(() => {});
    };

    let es = null;
    if (!isUsingOfflineEngine() && codes.length > 0) {
      es = new EventSource(buildTrackStreamUrl(codes));
      es.addEventListener('connected', () => setLiveTrackConnected(true));
      es.addEventListener('delivery_updated', (evt) => {
        try {
          const payload = JSON.parse(evt.data);
          if (payload?.delivery) {
            mergeTrackedUpdates([payload.delivery]);
          }
        } catch {
          // ignore malformed SSE event
        }
      });
      es.onerror = () => {
        setLiveTrackConnected(false);
      };
    } else {
      setLiveTrackConnected(false);
    }

    window.addEventListener('storage', refreshTrackedQuietly);
    const pollTimer = hasActiveTracked ? setInterval(refreshTrackedQuietly, 5000) : null;

    return () => {
      if (es) es.close();
      setLiveTrackConnected(false);
      window.removeEventListener('storage', refreshTrackedQuietly);
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [trackedCodesKey, hasActiveTracked]);

  function applySenderAccount(account, history) {
    setSenderSessionNotice('');
    setSenderAccount(account);
    setSenderType(account.accountType || 'DEALER');
    setSenderName(account.shopName || account.fullName || '');
    setSenderPhone(account.phone || '');
    if (account.pickupAddress) setPickupAddress(account.pickupAddress);
    if (account.defaultState && !state) setState(account.defaultState);
    if (account.defaultDistrict && !district) setDistrict(account.defaultDistrict);
    if (account.defaultBlock && !block) setBlock(account.defaultBlock);
    setTrackedList(history || []);
  }

  function handleSenderAuthSuccess(data) {
    setSenderSessionNotice('');
    setSenderToken(data.token);
    applySenderAccount(data.account, data.history || []);
  }

  function handleSenderLogout() {
    if (getSenderToken()) {
      senderApiFetch('/sender-auth/logout', { method: 'POST' }).catch(() => {});
    }
    setSenderSessionNotice('');
    setSenderToken('');
    setSenderAccount(null);
    setTrackedList([]);
  }

  async function refreshAccountHistory() {
    if (!senderAccount) return;
    try {
      const data = await senderApiFetch('/sender-auth/me');
      setTrackedList(data.history || []);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function fetchCoverage() {
      setLoadingCoverage(true);
      try {
        const qs =
          state && district && block
            ? `?state=${encodeURIComponent(state)}&district=${encodeURIComponent(
                district
              )}&block=${encodeURIComponent(block)}`
            : '';
        const res = await apiFetch(`/deliveries/public/coverage${qs}`);
        if (!cancelled) {
          setCoverage(res);
          if (res.blockMeta?.pincode && !pincode) {
            setPincode(res.blockMeta.pincode);
          }
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setLoadingCoverage(false);
      }
    }
    fetchCoverage();
    return () => {
      cancelled = true;
    };
  }, [state, district, block]);

  const selectedOption = useMemo(
    () => coverage.options.find((o) => o.id === deliveryOptionId) || coverage.options[0],
    [coverage.options, deliveryOptionId]
  );

  const feeSummary = useMemo(
    () =>
      calculateOrderFees({
        basePayoutInr: selectedOption?.basePayoutInr || 45,
        productCategory,
        deliveryOptionId,
        weightKg,
        paymentMode,
        codAmount,
      }),
    [selectedOption, productCategory, deliveryOptionId, weightKg, paymentMode, codAmount]
  );

  const isBillReady = useMemo(() => {
    const cleanSenderPh = senderPhone.replace(/\D/g, '');
    const cleanRecvPh = receiverPhone.replace(/\D/g, '');
    const validWeight = Number(weightKg) > 0;
    const validCod = paymentMode === 'PREPAID' || (codAmount !== '' && Number(codAmount) >= 0);
    return Boolean(
      senderName.trim().length >= 2 &&
        cleanSenderPh.length >= 10 &&
        pickupAddress.trim().length >= 2 &&
        state &&
        district &&
        block &&
        village.trim().length >= 2 &&
        receiverName.trim().length >= 2 &&
        cleanRecvPh.length >= 10 &&
        productName.trim().length >= 2 &&
        validWeight &&
        validCod
    );
  }, [
    senderName,
    senderPhone,
    pickupAddress,
    state,
    district,
    block,
    village,
    receiverName,
    receiverPhone,
    productName,
    weightKg,
    paymentMode,
    codAmount,
  ]);

  function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setShowPaymentModal(true);
  }

  async function handleConfirmBooking({ paymentMethod }) {
    setError('');
    setSubmitting(true);
    try {
      const res = await senderApiFetch('/deliveries/public/book', {
        method: 'POST',
        body: JSON.stringify({
          senderType,
          senderName,
          senderPhone,
          pickupAddress,
          state,
          district,
          block,
          village,
          pincode,
          receiverName,
          receiverPhone,
          productName,
          productCategory,
          quantity: Number(quantity) || 1,
          weightKg: Number(weightKg) || 2,
          deliveryOptionId,
          packageNotes,
          paymentMode,
          paymentMethod,
          codAmount: paymentMode === 'COD' ? Number(codAmount) || 0 : 0,
        }),
      });
      setShowPaymentModal(false);
      setCreatedOrder(res);
      setTrackedList((prev) => [res.delivery, ...prev.filter((x) => x.id !== res.delivery.id)]);
      const nextRecent = [res.delivery.trackingCode, ...recentCodes.filter((c) => c !== res.delivery.trackingCode)].slice(0, 6);
      setRecentCodes(nextRecent);
      localStorage.setItem(RECENT_BOOKINGS_KEY, JSON.stringify(nextRecent));
    } catch (err) {
      setShowPaymentModal(false);
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTrackLookup(codeOrPhone) {
    const val = String(codeOrPhone || trackInput).trim();
    if (!val) return;
    setTrackError('');
    try {
      const isCode = val.toUpperCase().startsWith('RDL-');
      const qs = isCode
        ? `?trackingCode=${encodeURIComponent(val)}`
        : `?phone=${encodeURIComponent(val)}`;
      const res = await apiFetch(`/deliveries/public/track${qs}`);
      setTrackedList(res.deliveries || []);
      if (!res.deliveries?.length) {
        setTrackError('No packages found for that tracking code or mobile number.');
      }
    } catch (err) {
      setTrackError(err.message);
      setTrackedList([]);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <section className="card card-pad" style={{ background: 'linear-gradient(135deg, #f0f9ff 0%, #ffffff 70%)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <span className="pill pill-green" style={{ marginBottom: 6 }}>
              Customer & Dealer Package Dispatch
            </span>
            <h2 style={{ margin: 0, fontSize: '1.3rem' }}>
              Send a Product or Package to Any Rural Block
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Customers and local Dealers/Shops can register a User ID to save full order history, pick destination State → District → Block, and track live delivery location.
            </p>
          </div>
        </div>
      </section>

      <SenderAccountPanel
        account={senderAccount}
        historyCount={trackedList.length}
        onAuthSuccess={handleSenderAuthSuccess}
        onLogout={handleSenderLogout}
        sessionNotice={senderSessionNotice}
      />

      {createdOrder && (
        <section className="card card-pad" style={{ borderColor: '#0284c7', background: '#f0f9ff' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ flex: 1, minWidth: 260 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#0369a1', fontWeight: 700, fontSize: '1.05rem' }}>
                <CheckCircle2 size={20} />
                {createdOrder.message}
              </div>
              <div style={{ marginTop: 8, display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: '0.88rem' }}>
                <span className="pill pill-green">
                  Tracking Code: <strong>{createdOrder.delivery.trackingCode}</strong>
                </span>
                <span className={`pill ${createdOrder.delivery.paymentMode === 'COD' ? 'pill-amber' : 'pill-blue'}`}>
                  {createdOrder.delivery.paymentMode === 'COD'
                    ? `Cash on Delivery (COD ₹${createdOrder.delivery.codAmount})`
                    : 'Prepaid (Already Paid)'}
                </span>
                <span className="pill pill-amber">
                  Receiver Delivery OTP: <strong>{createdOrder.delivery.otpCode}</strong>
                </span>
                <span className="pill pill-blue">
                  {createdOrder.matchingPartnersCount} Partner(s) registered in {createdOrder.delivery.block}
                </span>
              </div>

              <div
                style={{
                  marginTop: 12,
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: '#ffffff',
                  border: '1px solid #bae6fd',
                  fontSize: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                }}
              >
                <div style={{ fontWeight: 700, color: 'var(--text)' }}>
                  Payment & App Fee Summary
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Payment Method:</span>
                  <strong>
                    {createdOrder.delivery.paymentMethod || createdOrder.delivery.paymentMode}
                    {createdOrder.delivery.paymentRef ? ` (${createdOrder.delivery.paymentRef})` : ''}
                    {createdOrder.delivery.paymentMode === 'COD'
                      ? ` · Product COD ₹${createdOrder.delivery.codAmount}`
                      : ' · Prepaid'}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <span style={{ color: 'var(--text-muted)' }}>
                    Delivery Partner Fee ({createdOrder.delivery.deliveryOptionName}):
                  </span>
                  <span>₹{createdOrder.delivery.payoutInr}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <span style={{ color: 'var(--text-muted)' }}>
                    App Fee ({createdOrder.delivery.productCategory} + {createdOrder.delivery.deliveryOptionName}):
                  </span>
                  <span>
                    ₹{createdOrder.delivery.appFeeInr}
                    {createdOrder.feeBreakdown
                      ? ` (₹${createdOrder.feeBreakdown.categoryFeeInr} category + ₹${createdOrder.feeBreakdown.optionModeFeeInr} mode)`
                      : ''}
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                    paddingTop: 6,
                    borderTop: '1px solid var(--border)',
                    fontWeight: 700,
                    color: 'var(--primary-hover)',
                  }}
                >
                  <span>
                    {createdOrder.delivery.paymentMode === 'COD'
                      ? 'Total Payable on Delivery (COD + Delivery + App Fee):'
                      : 'Total Prepaid Service Charges (Delivery + App Fee):'}
                  </span>
                  <span>
                    ₹
                    {createdOrder.delivery.paymentMode === 'COD'
                      ? createdOrder.delivery.codAmount + createdOrder.delivery.totalServiceFeeInr
                      : createdOrder.delivery.totalServiceFeeInr}
                  </span>
                </div>
              </div>

              <p style={{ margin: '8px 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Switch to the <strong>Delivery Partner Portal</strong> anytime and select{' '}
                <strong>
                  {createdOrder.delivery.state} → {createdOrder.delivery.district} → {createdOrder.delivery.block}
                </strong>{' '}
                to accept and deliver this package!
              </p>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setCreatedOrder(null)}
            >
              Dismiss
            </button>
          </div>
        </section>
      )}

      <div className="auth-grid" style={{ marginTop: 0 }}>
        {/* Left: Booking Form */}
        <section className="card card-pad">
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${senderType === 'CUSTOMER' ? 'active' : ''}`}
              onClick={() => setSenderType('CUSTOMER')}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <User size={15} /> I am a Customer
              </span>
            </button>
            <button
              type="button"
              className={`tab-btn ${senderType === 'DEALER' ? 'active' : ''}`}
              onClick={() => setSenderType('DEALER')}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Store size={15} /> I am a Dealer / Shop
              </span>
            </button>
          </div>

          {error && <div className="alert-error">{error}</div>}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--primary)' }}>
              1. {senderType === 'DEALER' ? 'Dealer / Business Details' : 'Sender Details'}
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label>{senderType === 'DEALER' ? 'Dealer / Shop Name *' : 'Your Full Name *'}</label>
                <input
                  className="input"
                  placeholder={senderType === 'DEALER' ? 'e.g., Kisan Agro Agency' : 'e.g., Anil Verma'}
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label>Sender Mobile Number *</label>
                <input
                  className="input"
                  placeholder="10-digit mobile"
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label>Pickup Location / Shop / Hub Address *</label>
              <input
                className="input"
                placeholder={
                  senderType === 'DEALER'
                    ? 'e.g., Main Mandi Road, Near Bus Stand, Pindra'
                    : 'e.g., House 42, Near Primary School, Pindra Bazar'
                }
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                required
              />
            </div>

            <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--primary)', marginTop: 4 }}>
              2. Destination Location: (a) State → (b) District → (c) Block
            </div>

            <div className="area-grid-3">
              <div className="field">
                <label>(a) State / UT *</label>
                <select
                  className="select"
                  value={state}
                  onChange={(e) => {
                    setState(e.target.value);
                    setDistrict('');
                    setBlock('');
                    setPincode('');
                  }}
                  required
                >
                  <option value="">-- Select State --</option>
                  {hierarchy.map((s) => (
                    <option key={s.state} value={s.state}>
                      {s.state}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>(b) District *</label>
                <select
                  className="select"
                  value={district}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    setBlock('');
                    setPincode('');
                  }}
                  disabled={!state}
                  required
                >
                  <option value="">-- Select District --</option>
                  {districtOptions.map((d) => (
                    <option key={d.district} value={d.district}>
                      {d.district}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>(c) Block *</label>
                <select
                  className="select"
                  value={block}
                  onChange={(e) => setBlock(e.target.value)}
                  disabled={!district}
                  required
                >
                  <option value="">-- Select Block --</option>
                  {blockOptions.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label>Destination Village / Gram Panchayat *</label>
                <input
                  className="input"
                  placeholder="e.g., Phoolpur Village"
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Pincode (Optional)</label>
                <input
                  className="input"
                  placeholder="e.g., 221206"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label>Receiver Name *</label>
                <input
                  className="input"
                  placeholder="Person receiving package"
                  value={receiverName}
                  onChange={(e) => setReceiverName(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Receiver Mobile *</label>
                <input
                  className="input"
                  placeholder="10-digit mobile"
                  value={receiverPhone}
                  onChange={(e) => setReceiverPhone(e.target.value)}
                  required
                />
              </div>
            </div>

            <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--primary)', marginTop: 4 }}>
              3. What Product Are You Sending?
            </div>

            <div className="field">
              <label>Product / Package Name *</label>
              <input
                className="input"
                placeholder="e.g., 2x Hybrid Wheat Seed Bags / Medicine Box / Mobile Charger"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                required
              />
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label>Product Category</label>
                <select
                  className="select"
                  value={productCategory}
                  onChange={(e) => setProductCategory(e.target.value)}
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Delivery Option Mode</label>
                <select
                  className="select"
                  value={deliveryOptionId}
                  onChange={(e) => setDeliveryOptionId(e.target.value)}
                >
                  {coverage.options.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name} ({opt.etaLabel})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label>Quantity (Items / Boxes)</label>
                <input
                  className="input"
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Approx. Total Weight (kg)</label>
                <input
                  className="input"
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label>Payment Mode</label>
                <select
                  className="select"
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                >
                  <option value="COD">Cash on Delivery (Collect from Receiver)</option>
                  <option value="PREPAID">Prepaid (Already Paid)</option>
                </select>
              </div>
              <div className="field">
                <label>COD Amount to Collect (₹)</label>
                <input
                  className="input"
                  type="number"
                  disabled={paymentMode === 'PREPAID'}
                  value={codAmount}
                  onChange={(e) => setCodAmount(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label>Handling / Landmark Notes (Optional)</label>
              <input
                className="input"
                placeholder="e.g., Fragile glass bottle / Call before reaching panchayat gate"
                value={packageNotes}
                onChange={(e) => setPackageNotes(e.target.value)}
              />
            </div>

            {isBillReady ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 7,
                  background: '#f0f9ff',
                  padding: '14px 16px',
                  borderRadius: 12,
                  border: '1px solid #bae6fd',
                  fontSize: '0.85rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingBottom: 6,
                    borderBottom: '1px dashed #7dd3fc',
                  }}
                >
                  <strong style={{ fontSize: '0.94rem', color: '#0369a1' }}>Payment Bill</strong>
                  <span className={`pill ${paymentMode === 'COD' ? 'pill-amber' : 'pill-blue'}`}>
                    {paymentMode === 'COD' ? 'Cash on Delivery (COD)' : 'Prepaid'}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Package:</span>
                  <span style={{ fontWeight: 600, textAlign: 'right' }}>
                    {productName} ({quantity}x · {weightKg} kg)
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Route:</span>
                  <span style={{ textAlign: 'right' }}>
                    {village}, {block}, {district}, {state}
                  </span>
                </div>

                {paymentMode === 'COD' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Product COD Amount:</span>
                    <strong>₹{Number(codAmount) || 0}</strong>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>
                    Delivery Fee ({selectedOption?.name || 'Standard'}):
                  </span>
                  <strong>₹{feeSummary.deliveryFeeInr}</strong>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>
                    App Fee ({productCategory} + {selectedOption?.name || 'Mode'}):
                  </span>
                  <strong>
                    ₹{feeSummary.appFeeInr} (₹{feeSummary.categoryFeeInr} + ₹{feeSummary.optionModeFeeInr})
                  </strong>
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: 8,
                    marginTop: 2,
                    borderTop: '1px solid #7dd3fc',
                  }}
                >
                  <span style={{ fontWeight: 700, color: 'var(--text)' }}>
                    {paymentMode === 'COD'
                      ? 'Total Bill Payable on Delivery:'
                      : 'Total Prepaid Bill (Delivery + App Fee):'}
                  </span>
                  <strong style={{ color: 'var(--primary)', fontSize: '1.1rem', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                    <IndianRupee size={15} />{' '}
                    {paymentMode === 'COD'
                      ? feeSummary.totalPayableOnDeliveryInr
                      : feeSummary.totalServiceFeeInr}
                  </strong>
                </div>
              </div>
            ) : (
              <div
                style={{
                  fontSize: '0.82rem',
                  color: 'var(--text-muted)',
                  textAlign: 'center',
                  padding: '8px 12px',
                  borderRadius: 10,
                  border: '1px dashed var(--border)',
                }}
              >
                Fill all required sender, destination, product, and payment fields above to generate the Payment Bill.
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Send size={16} />
              {submitting ? 'Sending Request...' : 'Send Package to Delivery Partners'}
            </button>
          </form>
        </section>

        {/* Right: Block Coverage, Available Partners & Package Tracker */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="card card-pad">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <MapPin size={18} color="#0284c7" />
              <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
                {block ? `Delivery Options & Partners in ${block}, ${district}` : 'Live Destination Coverage'}
              </h3>
            </div>

            {!block ? (
              <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                Select a destination <strong>State → District → Block</strong> on the left to check available delivery options and active local delivery partners.
              </p>
            ) : loadingCoverage ? (
              <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                Checking local partners in {block}...
              </p>
            ) : (
              <>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                  {coverage.blockMeta?.pincode && (
                    <span className="pill pill-green">Code/PIN: {coverage.blockMeta.pincode}</span>
                  )}
                  <span className="pill pill-blue">
                    {coverage.partners.length} Active Partner(s) in Block
                  </span>
                </div>

                {coverage.partners.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                    {coverage.partners.map((p) => (
                      <div
                        key={p.partnerCode}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 10,
                          background: '#f0f9ff',
                          border: '1px solid #bae6fd',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: '0.85rem',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                          <ShieldCheck size={15} color="#0284c7" />
                          {p.fullName} ({p.partnerCode})
                        </span>
                        <span className="pill pill-gray">{p.vehicleType}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: 12 }}>
                    Your package will enter the {block} Block dispatch queue for any partner operating in {district} / {block}.
                  </div>
                )}

                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                  Choose a Delivery Option for {block}:
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {coverage.options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDeliveryOptionId(opt.id)}
                      style={{
                        textAlign: 'left',
                        padding: '8px 10px',
                        borderRadius: 10,
                        border: deliveryOptionId === opt.id ? '1.5px solid #0284c7' : '1px solid var(--border)',
                        background: deliveryOptionId === opt.id ? '#f0f9ff' : '#ffffff',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{opt.name}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {opt.etaLabel} · Max {opt.maxWeightKg} kg
                        </div>
                      </div>
                      <span className="pill pill-amber">{opt.payoutRange}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>

          <section className="card card-pad">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Package size={18} color="#d97706" />
                <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
                  {senderAccount
                    ? `Order History & Tracking (${senderAccount.userCode})`
                    : 'Track Sent Packages'}
                </h3>
                {trackedList.length > 0 && hasActiveTracked && (
                  <span className="pill pill-green" title="Updates automatically when partner updates location or status">
                    <span className="live-dot" style={{ marginRight: 2 }} />
                    {liveTrackConnected ? 'Live Auto-Updating' : 'Auto-Syncing'}
                  </span>
                )}
              </div>
              {senderAccount && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={refreshAccountHistory}
                  title="Reload all saved orders for your User ID"
                >
                  <RefreshCw size={13} /> My History ({trackedList.length})
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <input
                className="input"
                placeholder="Tracking Code (RDL-...) or Mobile No."
                value={trackInput}
                onChange={(e) => setTrackInput(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleTrackLookup()}
              >
                <Search size={15} /> Track
              </button>
            </div>

            {recentCodes.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                {recentCodes.map((code) => (
                  <button
                    key={code}
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setTrackInput(code);
                      handleTrackLookup(code);
                    }}
                  >
                    {code}
                  </button>
                ))}
              </div>
            )}

            {trackError && <div className="alert-error">{trackError}</div>}

            {trackedList.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {trackedList.map((item) => {
                  const stageIndex =
                    item.status === 'DELIVERED'
                      ? 3
                      : item.status === 'OUT_FOR_DELIVERY'
                        ? 2
                        : item.status === 'ACCEPTED' || item.status === 'PICKED_UP'
                          ? 1
                          : 0;
                  const stages = ['Booked', 'Picked Up', 'In Transit', 'Delivered'];
                  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${item.village}, ${item.block}, ${item.district}, ${item.state}`
                  )}`;

                  return (
                    <div
                      key={item.id}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        background: 'var(--surface-muted)',
                        fontSize: '0.84rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, gap: 6 }}>
                        <strong>{item.trackingCode}</strong>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className={`pill ${item.status === 'DELIVERED' ? 'pill-green' : 'pill-blue'}`}>
                            {item.status}
                          </span>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            title="Refresh live location"
                            onClick={() => handleTrackLookup(item.trackingCode)}
                            style={{ padding: '4px 7px' }}
                          >
                            <RefreshCw size={12} />
                          </button>
                        </div>
                      </div>

                      <div style={{ fontWeight: 600 }}>
                        {item.itemTitle} ({item.quantity}x · {item.weightKg} kg)
                      </div>
                      <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>
                        From: {item.pickupHub} → To: {item.customerName} ({item.village}, {item.block}, {item.district}, {item.state})
                      </div>

                      {/* Live Current Location Box */}
                      <div
                        style={{
                          marginTop: 8,
                          padding: '9px 11px',
                          borderRadius: 9,
                          background: item.status === 'DELIVERED' ? '#f0fdf4' : '#f0f9ff',
                          border: item.status === 'DELIVERED' ? '1px solid #bbf7d0' : '1px solid #bae6fd',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              fontWeight: 700,
                              fontSize: '0.8rem',
                              color: item.status === 'DELIVERED' ? '#166534' : '#0369a1',
                            }}
                          >
                            <MapPin size={14} />
                            Product Location Right Now:
                          </span>
                          <a
                            href={mapUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: '0.76rem',
                              color: '#0284c7',
                              fontWeight: 600,
                              textDecoration: 'none',
                            }}
                          >
                            <Navigation size={12} /> Map
                          </a>
                        </div>
                        <div style={{ fontWeight: 600, color: 'var(--text)' }}>
                          {item.currentLocation || `Waiting for pickup at ${item.pickupHub}`}
                        </div>
                        {item.locationUpdatedAt && (
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            Last updated: {new Date(item.locationUpdatedAt).toLocaleString()}
                          </div>
                        )}
                      </div>

                      {/* 4-Step Progress Timeline */}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(4, 1fr)',
                          gap: 4,
                          marginTop: 8,
                        }}
                      >
                        {stages.map((label, idx) => {
                          const done = idx <= stageIndex;
                          return (
                            <div key={label} style={{ textAlign: 'center' }}>
                              <div
                                style={{
                                  height: 5,
                                  borderRadius: 999,
                                  background: done ? 'var(--primary)' : '#d6e6f2',
                                  marginBottom: 4,
                                }}
                              />
                              <span
                                style={{
                                  fontSize: '0.71rem',
                                  fontWeight: done ? 700 : 500,
                                  color: done ? 'var(--primary-hover)' : 'var(--text-muted)',
                                }}
                              >
                                {label}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                        <span className={`pill ${item.paymentMode === 'COD' ? 'pill-amber' : 'pill-blue'}`}>
                          {item.paymentMode === 'COD' ? `Cash on Delivery (COD ₹${item.codAmount})` : 'Prepaid'}
                        </span>
                        <span className="pill pill-gray">
                          Delivery ₹{item.payoutInr} + App Fee ₹{item.appFeeInr || 0}
                        </span>
                      </div>

                      {item.assignedPartner && (
                        <div style={{ marginTop: 6, display: 'inline-flex', alignItems: 'center', gap: 5, color: '#0284c7', fontWeight: 600 }}>
                          <Truck size={14} />
                          Partner: {item.assignedPartner.fullName} ({item.assignedPartner.vehicleType})
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {showPaymentModal && (
        <PaymentModal
          billSummary={feeSummary}
          paymentMode={paymentMode}
          codAmount={codAmount}
          submitting={submitting}
          onClose={() => setShowPaymentModal(false)}
          onConfirm={handleConfirmBooking}
        />
      )}
    </div>
  );
}
