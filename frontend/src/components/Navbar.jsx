import React from 'react';
import { Truck, MapPin, LogOut, ShieldCheck, Send, Wifi, WifiOff } from 'lucide-react';

export default function Navbar({
  roleMode,
  onChangeRoleMode,
  partner,
  activeArea,
  onLogout,
  syncStatus,
  onOpenSyncModal,
}) {
  const isSynced = syncStatus?.mode === 'server' && syncStatus?.connected;

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand">
          <div className="brand-icon">
            <Truck size={22} />
          </div>
          <div>
            <h1>Resilient</h1>
            <p>Rural Last-Mile Delivery & Dispatch Network</p>
          </div>
        </div>

        <div className="partner-chip-row">
          <div
            style={{
              display: 'inline-flex',
              background: 'rgba(0, 0, 0, 0.2)',
              padding: 4,
              borderRadius: 11,
              gap: 4,
            }}
          >
            <button
              type="button"
              onClick={() => onChangeRoleMode('partner')}
              className="btn btn-sm"
              style={{
                background: roleMode === 'partner' ? '#ffffff' : 'transparent',
                color: roleMode === 'partner' ? '#0369a1' : '#ffffff',
                border: 'none',
              }}
            >
              <Truck size={14} />
              Delivery Partner
            </button>
            <button
              type="button"
              onClick={() => onChangeRoleMode('sender')}
              className="btn btn-sm"
              style={{
                background: roleMode === 'sender' ? '#ffffff' : 'transparent',
                color: roleMode === 'sender' ? '#0369a1' : '#ffffff',
                border: 'none',
              }}
            >
              <Send size={14} />
              Customer / Dealer: Send Package
            </button>
          </div>

          {roleMode === 'partner' && partner && (
            <>
              {activeArea && (
                <div className="partner-badge" title="Active Operating Block">
                  <MapPin size={15} />
                  <span>
                    {activeArea.block}, {activeArea.district}, {activeArea.state}
                  </span>
                </div>
              )}

              <div className="partner-badge">
                <ShieldCheck size={15} />
                <span>
                  {partner.fullName} ({partner.partnerCode}) · {partner.vehicleType}
                </span>
              </div>

              <button type="button" className="btn btn-ghost-light btn-sm" onClick={onLogout}>
                <LogOut size={15} />
                Logout
              </button>
            </>
          )}

          {onOpenSyncModal && (
            <button
              type="button"
              className="btn btn-ghost-light btn-sm"
              onClick={onOpenSyncModal}
              title="Configure shared server connection across devices"
            >
              {isSynced ? <Wifi size={14} color="#86efac" /> : <WifiOff size={14} color="#fde68a" />}
              <span>{isSynced ? 'Synced' : 'Offline Mode'}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
