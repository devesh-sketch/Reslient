import React from 'react';
import {
  Package,
  Zap,
  Sprout,
  HeartPulse,
  Store,
  RefreshCw,
  Check,
  Weight,
  Clock,
  IndianRupee,
} from 'lucide-react';

const OPTION_ICONS = {
  doorstep_parcel: Package,
  block_express: Zap,
  agri_supply: Sprout,
  rural_pharmacy: HeartPulse,
  hub_pickup: Store,
  mandi_reverse: RefreshCw,
};

export default function DeliveryOptionsPanel({
  options,
  activeArea,
  selectedOptionId,
  onSelectOptionFilter,
  onTogglePartnerOption,
}) {
  if (!activeArea) {
    return (
      <section className="card card-pad" style={{ textAlign: 'center', padding: 34, marginBottom: 20 }}>
        <h3 style={{ margin: '0 0 6px' }}>Select Your Operating Area First</h3>
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>
          Pick (a) State, (b) District, and (c) Block above to view all available rural delivery options.
        </p>
      </section>
    );
  }

  const activeCount = options.filter((o) => o.isEnabledByPartner).length;

  return (
    <section style={{ marginBottom: 22 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
              Delivery Options in {activeArea.block} Block
            </h2>
            <span className={`pill ${activeCount > 0 ? 'pill-blue' : 'pill-gray'}`}>
              {activeCount} enabled
            </span>
          </div>
          <p style={{ margin: '2px 0 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            No options are enabled by default. Click <strong>Enable</strong> on the services you offer in {activeArea.block}, or click a card to filter orders.
          </p>
        </div>

        {selectedOptionId !== 'ALL' && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => onSelectOptionFilter('ALL')}
          >
            Show All {options.length} Options
          </button>
        )}
      </div>

      <div className="options-grid">
        {options.map((opt) => {
          const Icon = OPTION_ICONS[opt.id] || Package;
          const isSelected = selectedOptionId === opt.id;

          return (
            <div
              key={opt.id}
              className={`option-card ${isSelected ? 'selected' : ''}`}
              onClick={() => onSelectOptionFilter(isSelected ? 'ALL' : opt.id)}
              style={{ cursor: 'pointer' }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 10,
                        background: isSelected ? '#0284c7' : '#e0f2fe',
                        color: isSelected ? '#ffffff' : '#0369a1',
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Icon size={19} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>{opt.name}</div>
                      <span className="pill pill-gray" style={{ marginTop: 2 }}>
                        {opt.category}
                      </span>
                    </div>
                  </div>

                  <span className={`pill ${opt.availableOrdersCount > 0 ? 'pill-green' : 'pill-gray'}`}>
                    {opt.availableOrdersCount} open
                  </span>
                </div>

                <p style={{ margin: '10px 0 8px', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  {opt.tagline}
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: '0.79rem', color: 'var(--text-muted)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <IndianRupee size={13} /> {opt.payoutRange}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <Clock size={13} /> {opt.etaLabel}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <Weight size={13} /> Max {opt.maxWeightKg} kg
                  </span>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: 10,
                  borderTop: '1px solid var(--border)',
                  gap: 8,
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {opt.supportsCod && <span className="pill pill-amber">COD</span>}
                  {opt.vehicleCompatible ? (
                    <span className="pill pill-blue">Fits Vehicle</span>
                  ) : (
                    <span className="pill pill-gray">Larger Vehicle Best</span>
                  )}
                </div>

                <button
                  type="button"
                  className={`btn btn-sm ${opt.isEnabledByPartner ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => onTogglePartnerOption(opt.id)}
                  title="Toggle whether you offer this delivery service"
                >
                  {opt.isEnabledByPartner ? (
                    <>
                      <Check size={14} /> Active
                    </>
                  ) : (
                    'Enable'
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
