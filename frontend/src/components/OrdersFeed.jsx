import React from 'react';
import { MapPin, Navigation, Phone, Package, Plus, CheckCircle } from 'lucide-react';

export default function OrdersFeed({
  activeArea,
  deliveries,
  selectedOptionId,
  paymentFilter,
  sortBy,
  onPaymentFilterChange,
  onSortChange,
  onAcceptOrder,
  onOpenSimulate,
  acceptingId,
  liveConnected,
}) {
  if (!activeArea) {
    return (
      <section className="card card-pad" style={{ textAlign: 'center', padding: 34, marginBottom: 20 }}>
        <h3 style={{ margin: '0 0 6px' }}>Select Your Operating Area First</h3>
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>
          Pick (a) State, (b) District, and (c) Block above to receive live orders in your area.
        </p>
      </section>
    );
  }

  return (
    <section className="card card-pad">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: '1.08rem' }}>
              Available Deliveries in {activeArea.block}, {activeArea.district} ({deliveries.length})
            </h3>
            <span className="pill pill-green" title="Listening for live orders in this Block">
              <span className="live-dot" style={{ marginRight: 2 }} />
              {liveConnected ? `Live in ${activeArea.block}` : `Syncing ${activeArea.block}`}
            </span>
          </div>
          <p style={{ margin: '2px 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            {selectedOptionId === 'ALL'
              ? 'Any new Customer or Dealer order placed in this Block appears here for you to receive.'
              : 'Filtered by selected delivery option.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="select"
            style={{ width: 'auto', padding: '7px 10px', fontSize: '0.85rem' }}
            value={paymentFilter}
            onChange={(e) => onPaymentFilterChange(e.target.value)}
          >
            <option value="ALL">All Payments (COD & Prepaid)</option>
            <option value="COD">Cash on Delivery (COD)</option>
            <option value="PREPAID">Prepaid</option>
          </select>

          <select
            className="select"
            style={{ width: 'auto', padding: '7px 10px', fontSize: '0.85rem' }}
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
          >
            <option value="newest">Newest & Incoming Orders First</option>
            <option value="payout">Highest Payout</option>
            <option value="distance">Nearest Distance</option>
          </select>

          <button type="button" className="btn btn-accent btn-sm" onClick={onOpenSimulate}>
            <Plus size={15} />
            New Test Order in Block
          </button>
        </div>
      </div>

      {deliveries.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '28px 12px', color: 'var(--text-muted)' }}>
          <Package size={32} style={{ opacity: 0.45, marginBottom: 8 }} />
          <div>No open orders match the current filter in {activeArea.block}.</div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ marginTop: 10 }}
            onClick={onOpenSimulate}
          >
            <Plus size={14} /> Create a Test Rural Order
          </button>
        </div>
      ) : (
        <div className="orders-grid">
          {deliveries.map((d) => {
            const isSenderOrder = d.senderType === 'CUSTOMER' || d.senderType === 'DEALER';
            return (
              <article
                key={d.id}
                className="order-card"
                style={
                  isSenderOrder
                    ? { borderColor: '#0284c7', background: '#f7fbff' }
                    : undefined
                }
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 5 }}>
                      {isSenderOrder && (
                        <span className="pill pill-green">Ready to Receive</span>
                      )}
                      <span className="pill pill-green">{d.deliveryOptionName}</span>
                    {d.senderType === 'DEALER' && (
                      <span className="pill pill-blue">Dealer Dispatch</span>
                    )}
                    {d.senderType === 'CUSTOMER' && (
                      <span className="pill pill-blue">Customer Request</span>
                    )}
                    <span className={`pill ${d.paymentMode === 'COD' ? 'pill-amber' : 'pill-blue'}`}>
                      {d.paymentMode === 'COD' ? `COD ₹${d.codAmount}` : 'Prepaid'}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>
                    {d.itemTitle} {d.quantity > 1 ? `(Qty: ${d.quantity})` : ''}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Tracking: {d.trackingCode} · {d.productCategory || d.deliveryCategory} · {d.etaLabel}
                  </div>
                  {d.senderName && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--primary)', fontWeight: 600, marginTop: 2 }}>
                      Sent by {d.senderType === 'DEALER' ? 'Dealer' : 'Customer'}: {d.senderName}
                      {d.senderPhone ? ` (${d.senderPhone})` : ''}
                    </div>
                  )}
                </div>

                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: '1.18rem', fontWeight: 800, color: 'var(--primary)' }}>
                    ₹{d.payoutInr}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Partner Payout</div>
                </div>
              </div>

              <div
                style={{
                  background: 'var(--surface-muted)',
                  borderRadius: 10,
                  padding: '10px 12px',
                  fontSize: '0.84rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Navigation size={14} color="#0284c7" />
                  <span>
                    <strong>Pickup:</strong> {d.pickupHub}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MapPin size={14} color="#d97706" />
                  <span>
                    <strong>Drop Village:</strong> {d.village}, {d.block} ({d.pincode})
                  </span>
                </div>
                <div style={{ fontSize: '0.79rem', color: 'var(--text-muted)' }}>
                  Road/Access: {d.roadNote} · {d.distanceKm} km · {d.weightKg} kg
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 4 }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Phone size={13} /> {d.customerName}
                </span>

                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={acceptingId === d.id}
                  onClick={() => onAcceptOrder(d.id)}
                >
                  <CheckCircle size={15} />
                  {acceptingId === d.id ? 'Receiving...' : 'Receive & Accept Order'}
                </button>
              </div>
            </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
