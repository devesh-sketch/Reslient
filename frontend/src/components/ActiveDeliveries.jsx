import React, { useState } from 'react';
import { Truck, CheckCircle2, MapPin, Phone, KeyRound, Navigation } from 'lucide-react';

const STATUS_BADGE = {
  ACCEPTED: { label: 'Accepted', cls: 'pill-blue' },
  PICKED_UP: { label: 'Picked Up from Hub', cls: 'pill-amber' },
  OUT_FOR_DELIVERY: { label: 'Out for Village Delivery', cls: 'pill-amber' },
  DELIVERED: { label: 'Delivered', cls: 'pill-green' },
};

export default function ActiveDeliveries({ deliveries, stats, onUpdateStatus, onUpdateLocation }) {
  const [otpInputs, setOtpInputs] = useState({});
  const [locationInputs, setLocationInputs] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  async function handleStep(id, nextStatus, otp) {
    setError('');
    setBusyId(id);
    try {
      await onUpdateStatus(id, nextStatus, otp);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleCheckpoint(id, customLocation) {
    const loc = (customLocation ?? locationInputs[id] ?? '').trim();
    if (!loc) return;
    setError('');
    setBusyId(id);
    try {
      await onUpdateLocation(id, loc);
      setLocationInputs((prev) => ({ ...prev, [id]: '' }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="stats-row">
        <div className="stat-box">
          <div className="stat-label">Active Deliveries</div>
          <div className="stat-value">{stats.activeCount}</div>
        </div>
        <div className="stat-box">
          <div className="stat-label">Completed Deliveries</div>
          <div className="stat-value">{stats.completedCount}</div>
        </div>
        <div className="stat-box">
          <div className="stat-label">Total Payout Earned</div>
          <div className="stat-value" style={{ color: 'var(--primary)' }}>
            ₹{stats.totalEarnedInr}
          </div>
        </div>
        <div className="stat-box">
          <div className="stat-label">COD Cash Collected</div>
          <div className="stat-value" style={{ color: 'var(--accent)' }}>
            ₹{stats.codCollectedInr}
          </div>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {deliveries.length === 0 ? (
        <div className="card card-pad" style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
          <Truck size={34} style={{ opacity: 0.45, marginBottom: 8 }} />
          <div>You have not accepted any deliveries yet.</div>
          <div style={{ fontSize: '0.86rem', marginTop: 4 }}>
            Open the "Delivery Options & Open Orders" tab to accept a rural order in your Block.
          </div>
        </div>
      ) : (
        <div className="orders-grid">
          {deliveries.map((d) => {
            const badge = STATUS_BADGE[d.status] || { label: d.status, cls: 'pill-gray' };
            const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              `${d.village}, ${d.block}, ${d.district}, ${d.state}`
            )}`;

            return (
              <article key={d.id} className="order-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                      <span className={`pill ${badge.cls}`}>{badge.label}</span>
                      <span className="pill pill-gray">{d.deliveryOptionName}</span>
                    </div>
                    <div style={{ fontWeight: 700 }}>{d.itemTitle}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {d.trackingCode} · {d.paymentMode === 'COD' ? `Collect COD ₹${d.codAmount}` : 'Prepaid'}
                    </div>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--primary)' }}>
                    ₹{d.payoutInr}
                  </div>
                </div>

                <div style={{ fontSize: '0.84rem', background: 'var(--surface-muted)', padding: 10, borderRadius: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <MapPin size={14} color="#0284c7" />
                    <span>
                      {d.village}, {d.block}, {d.district} ({d.pincode})
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-muted)' }}>
                      <Phone size={13} /> {d.customerName} ({d.customerPhone})
                    </span>
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-outline btn-sm"
                      style={{ textDecoration: 'none' }}
                    >
                      <Navigation size={13} /> Open Map
                    </a>
                  </div>
                  {d.currentLocation && (
                    <div style={{ marginTop: 6, fontSize: '0.79rem', color: '#0369a1', fontWeight: 600 }}>
                      Current Location: {d.currentLocation}
                    </div>
                  )}
                </div>

                {d.status !== 'DELIVERED' && onUpdateLocation && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      className="input"
                      style={{ flex: 1, minWidth: 160, padding: '6px 10px', fontSize: '0.82rem' }}
                      placeholder={`Update checkpoint (e.g., Crossing ${d.block} Chowk)`}
                      value={locationInputs[d.id] || ''}
                      onChange={(e) =>
                        setLocationInputs((prev) => ({ ...prev, [d.id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busyId === d.id}
                      onClick={() => handleCheckpoint(d.id)}
                    >
                      Update Location
                    </button>
                  </div>
                )}

                {d.status === 'ACCEPTED' && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busyId === d.id}
                    onClick={() => handleStep(d.id, 'PICKED_UP')}
                  >
                    Mark Picked Up from {d.pickupHub}
                  </button>
                )}

                {d.status === 'PICKED_UP' && (
                  <button
                    type="button"
                    className="btn btn-accent btn-sm"
                    disabled={busyId === d.id}
                    onClick={() => handleStep(d.id, 'OUT_FOR_DELIVERY')}
                  >
                    Start Village Delivery to {d.village}
                  </button>
                )}

                {d.status === 'OUT_FOR_DELIVERY' && (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <input
                        className="input"
                        placeholder={`Enter Customer OTP (Demo: ${d.otpCode})`}
                        value={otpInputs[d.id] || ''}
                        onChange={(e) =>
                          setOtpInputs((prev) => ({ ...prev, [d.id]: e.target.value }))
                        }
                      />
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyId === d.id}
                      onClick={() => handleStep(d.id, 'DELIVERED', otpInputs[d.id])}
                    >
                      <KeyRound size={14} /> Verify OTP & Complete
                    </button>
                  </div>
                )}

                {d.status === 'DELIVERED' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--primary)', fontWeight: 600, fontSize: '0.85rem' }}>
                    <CheckCircle2 size={16} /> Delivered & Verified (OTP {d.otpCode})
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
