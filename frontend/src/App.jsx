import React, { useCallback, useEffect, useState } from 'react';
import {
  apiFetch,
  autoDetectSharedServer,
  buildStreamUrl,
  getToken,
  isUsingOfflineEngine,
  setSenderToken,
  setToken,
} from './api/client';
import Navbar from './components/Navbar';
import AuthView from './components/AuthView';
import AreaSelector from './components/AreaSelector';
import DeliveryOptionsPanel from './components/DeliveryOptionsPanel';
import OrdersFeed from './components/OrdersFeed';
import ActiveDeliveries from './components/ActiveDeliveries';
import SimulateOrderModal from './components/SimulateOrderModal';
import SenderPortal from './components/SenderPortal';
import ServerSyncModal from './components/ServerSyncModal';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [roleMode, setRoleMode] = useState('partner'); // 'partner' | 'sender'
  const [partner, setPartner] = useState(null);
  const [hierarchy, setHierarchy] = useState([]);
  const [areas, setAreas] = useState([]);
  const [activeArea, setActiveArea] = useState(null);

  const [options, setOptions] = useState([]);
  const [availableDeliveries, setAvailableDeliveries] = useState([]);
  const [myDeliveries, setMyDeliveries] = useState([]);
  const [myStats, setMyStats] = useState({
    activeCount: 0,
    completedCount: 0,
    totalEarnedInr: 0,
    codCollectedInr: 0,
  });

  const [portalTab, setPortalTab] = useState('options'); // 'options' | 'my'
  const [selectedOptionId, setSelectedOptionId] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('newest');
  const [acceptingId, setAcceptingId] = useState(null);
  const [showSimulateModal, setShowSimulateModal] = useState(false);
  const [toast, setToast] = useState('');
  const [incomingOrder, setIncomingOrder] = useState(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [syncStatus, setSyncStatus] = useState({ connected: false, mode: 'server', url: '' });
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [sessionNotice, setSessionNotice] = useState('');

  const loadHierarchy = useCallback(async () => {
    const data = await apiFetch('/areas/hierarchy');
    setHierarchy(data.states || []);
  }, []);

  const loadDashboardData = useCallback(
    async (areaOverride) => {
      const targetArea = areaOverride !== undefined ? areaOverride : activeArea;
      const areaQuery = targetArea
        ? `?state=${encodeURIComponent(targetArea.state)}&district=${encodeURIComponent(
            targetArea.district
          )}&block=${encodeURIComponent(targetArea.block)}`
        : '';

      const [optRes, availRes, myRes] = await Promise.all([
        apiFetch(`/deliveries/options${areaQuery}`),
        apiFetch(
          `/deliveries/available${
            areaQuery ? `${areaQuery}&` : '?'
          }optionId=${encodeURIComponent(selectedOptionId)}&paymentMode=${encodeURIComponent(
            paymentFilter
          )}&sort=${encodeURIComponent(sortBy)}`
        ),
        apiFetch('/deliveries/my'),
      ]);

      setOptions(optRes.options || []);
      setAvailableDeliveries(availRes.deliveries || []);
      setMyDeliveries(myRes.deliveries || []);
      setMyStats(
        myRes.stats || {
          activeCount: 0,
          completedCount: 0,
          totalEarnedInr: 0,
          codCollectedInr: 0,
        }
      );
    },
    [activeArea, selectedOptionId, paymentFilter, sortBy]
  );

  useEffect(() => {
    async function init() {
      try {
        const status = await autoDetectSharedServer();
        setSyncStatus(status);
        await loadHierarchy();
        if (getToken()) {
          const me = await apiFetch('/auth/me');
          setPartner(me.partner);
          const list = me.areas || [];
          setAreas(list);
          setActiveArea(list.find((a) => a.isActive) || list[0] || null);
        }
      } catch {
        setToken('');
      } finally {
        setBooting(false);
      }
    }
    init();
  }, [loadHierarchy]);

  const clearLocalPartnerSession = useCallback((notice = '') => {
    setToken('');
    setPartner(null);
    setAreas([]);
    setActiveArea(null);
    setOptions([]);
    setAvailableDeliveries([]);
    setMyDeliveries([]);
    setIncomingOrder(null);
    setLiveConnected(false);
    setSessionNotice(notice);
  }, []);

  useEffect(() => {
    const onSessionExpired = (evt) => {
      if (evt?.detail?.role === 'partner') {
        clearLocalPartnerSession(
          evt.detail.message || 'Logged out because this account was signed in on another device.'
        );
      }
    };
    window.addEventListener('resilient-session-expired', onSessionExpired);
    return () => window.removeEventListener('resilient-session-expired', onSessionExpired);
  }, [clearLocalPartnerSession]);

  useEffect(() => {
    if (!partner || activeArea) return undefined;
    const sessionPoll = setInterval(() => {
      apiFetch('/auth/me').catch(() => {});
    }, 5000);
    return () => clearInterval(sessionPoll);
  }, [partner, activeArea]);

  useEffect(() => {
    if (partner) {
      loadDashboardData().catch(() => {});
    }
  }, [partner, activeArea, selectedOptionId, paymentFilter, sortBy, loadDashboardData]);

  // Real-time Block Order Listener (SSE + storage/interval sync)
  useEffect(() => {
    if (!partner || !activeArea) {
      setLiveConnected(false);
      return undefined;
    }

    const token = getToken();
    const offlineMode = isUsingOfflineEngine() || token.startsWith('offline:');

    let es = null;
    if (!offlineMode && token) {
      const streamUrl = buildStreamUrl(
        activeArea.state,
        activeArea.district,
        activeArea.block,
        token
      );

      es = new EventSource(streamUrl);
      es.addEventListener('connected', () => setLiveConnected(true));
      es.addEventListener('new_order', (evt) => {
        try {
          const payload = JSON.parse(evt.data);
          if (payload?.delivery) {
            setIncomingOrder(payload.delivery);
            loadDashboardData().catch(() => {});
          }
        } catch {
          // ignore malformed event
        }
      });
      es.addEventListener('order_claimed', (evt) => {
        try {
          const payload = JSON.parse(evt.data);
          setIncomingOrder((prev) => (prev && prev.id === payload?.orderId ? null : prev));
        } catch {
          // ignore
        }
        loadDashboardData().catch(() => {});
      });
      es.addEventListener('session_replaced', (evt) => {
        try {
          const payload = JSON.parse(evt.data);
          clearLocalPartnerSession(
            payload?.error || 'Logged out because this account was signed in on another device.'
          );
        } catch {
          clearLocalPartnerSession(
            'Logged out because this account was signed in on another device.'
          );
        }
      });
      es.onerror = () => {
        setLiveConnected(false);
      };
    }

    const handleStorage = () => {
      loadDashboardData().catch(() => {});
    };
    window.addEventListener('storage', handleStorage);

    const pollTimer = setInterval(() => {
      loadDashboardData().catch(() => {});
    }, 4000);

    return () => {
      if (es) es.close();
      window.removeEventListener('storage', handleStorage);
      clearInterval(pollTimer);
    };
  }, [partner, activeArea, syncStatus, loadDashboardData, clearLocalPartnerSession]);

  function handleAuthSuccess(data) {
    setSessionNotice('');
    setToken(data.token);
    setPartner(data.partner);
    const list = data.areas || [];
    setAreas(list);
    setActiveArea(list.find((a) => a.isActive) || list[0] || null);
  }

  function handleLogout() {
    if (getToken()) {
      apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    }
    clearLocalPartnerSession('');
  }

  function handleAreaUpdated(newAreas, newActiveArea) {
    setAreas(newAreas);
    setActiveArea(newActiveArea);
    setSelectedOptionId('ALL');
  }

  async function handleTogglePartnerOption(optionId) {
    if (!partner) return;
    const current = new Set(partner.enabledOptions || []);
    if (current.has(optionId)) {
      current.delete(optionId);
    } else {
      current.add(optionId);
    }
    const updated = Array.from(current);
    const res = await apiFetch('/auth/options', {
      method: 'PATCH',
      body: JSON.stringify({ enabledOptions: updated }),
    });
    setPartner(res.partner);
    await loadDashboardData();
  }

  async function handleAcceptOrder(orderId) {
    setAcceptingId(orderId);
    try {
      const res = await apiFetch(`/deliveries/${orderId}/accept`, { method: 'POST' });
      setIncomingOrder((prev) => (prev && prev.id === orderId ? null : prev));
      setToast(`Received & Accepted ${res.delivery.trackingCode} (${res.delivery.village})! Check "My Deliveries" to deliver.`);
      setTimeout(() => setToast(''), 4500);
      await loadDashboardData();
    } finally {
      setAcceptingId(null);
    }
  }

  async function handleUpdateStatus(orderId, status, otp) {
    await apiFetch(`/deliveries/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, otp }),
    });
    await loadDashboardData();
  }

  async function handleUpdateLocation(orderId, currentLocation) {
    await apiFetch(`/deliveries/${orderId}/location`, {
      method: 'PATCH',
      body: JSON.stringify({ currentLocation }),
    });
    await loadDashboardData();
  }

  if (booting) {
    return (
      <div className="app-shell">
        <Navbar roleMode={roleMode} onChangeRoleMode={setRoleMode} />
        <main className="main-container" style={{ textAlign: 'center', paddingTop: 60 }}>
          Loading Resilient...
        </main>
      </div>
    );
  }

  function handleChangeRoleMode(nextMode) {
    setRoleMode(nextMode);
    if (nextMode === 'partner' && partner) {
      loadDashboardData().catch(() => {});
    }
  }

  function handleServerSynced(nextStatus) {
    setSyncStatus(nextStatus);
    setToken('');
    setSenderToken('');
    setPartner(null);
    setAreas([]);
    setActiveArea(null);
    setIncomingOrder(null);
    loadHierarchy().catch(() => {});
  }

  return (
    <div className="app-shell">
      <Navbar
        roleMode={roleMode}
        onChangeRoleMode={handleChangeRoleMode}
        partner={partner}
        activeArea={activeArea}
        onLogout={handleLogout}
        syncStatus={syncStatus}
        onOpenSyncModal={() => setShowSyncModal(true)}
      />

      <main className="main-container">
        {roleMode === 'sender' ? (
          <SenderPortal hierarchy={hierarchy} />
        ) : !partner ? (
          <AuthView onAuthSuccess={handleAuthSuccess} sessionNotice={sessionNotice} />
        ) : (
          <>
            <div className="stepper">
              <div className="step-card done">
                <div className="step-num">1</div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Partner Account</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {partner.fullName} · {partner.partnerCode}
                  </div>
                </div>
              </div>

              <div className={`step-card ${activeArea ? 'done' : 'active'}`}>
                <div className="step-num">2</div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>State → District → Block</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {activeArea
                      ? `${activeArea.state} → ${activeArea.district} → ${activeArea.block}`
                      : 'Choose your rural operating block'}
                  </div>
                </div>
              </div>

              <div className={`step-card ${activeArea ? 'active' : ''}`}>
                <div className="step-num">3</div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Delivery Options</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {activeArea
                      ? `${options.filter((o) => o.isEnabledByPartner).length} enabled · ${availableDeliveries.length} open orders`
                      : 'Waiting for Block selection'}
                  </div>
                </div>
              </div>
            </div>

            {toast && <div className="alert-success">{toast}</div>}

            {incomingOrder && (
              <div
                className="card card-pad"
                style={{
                  marginBottom: 16,
                  borderColor: '#0284c7',
                  background: 'linear-gradient(135deg, #e0f2fe 0%, #f0f9ff 100%)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span className="live-dot" />
                    <strong style={{ color: '#0369a1', fontSize: '0.96rem' }}>
                      New Order Available to Receive in {incomingOrder.block} Block!
                    </strong>
                    <span className="pill pill-amber">
                      {incomingOrder.paymentMode === 'COD' ? `COD ₹${incomingOrder.codAmount}` : 'Prepaid'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.86rem' }}>
                    <strong>{incomingOrder.itemTitle}</strong> ({incomingOrder.trackingCode}) ·{' '}
                    From <strong>{incomingOrder.pickupHub}</strong> →{' '}
                    <strong>{incomingOrder.village}</strong> · Payout:{' '}
                    <strong style={{ color: '#0284c7' }}>₹{incomingOrder.payoutInr}</strong>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={acceptingId === incomingOrder.id}
                    onClick={() => handleAcceptOrder(incomingOrder.id)}
                  >
                    {acceptingId === incomingOrder.id ? 'Receiving...' : 'Receive & Accept Order'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setIncomingOrder(null)}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            <AreaSelector
              hierarchy={hierarchy}
              areas={areas}
              activeArea={activeArea}
              onAreaUpdated={handleAreaUpdated}
            />

            <div className="tabs" style={{ maxWidth: 520 }}>
              <button
                type="button"
                className={`tab-btn ${portalTab === 'options' ? 'active' : ''}`}
                onClick={() => setPortalTab('options')}
              >
                Delivery Options & Open Orders ({availableDeliveries.length})
              </button>
              <button
                type="button"
                className={`tab-btn ${portalTab === 'my' ? 'active' : ''}`}
                onClick={() => setPortalTab('my')}
              >
                My Deliveries & Earnings ({myStats.activeCount})
              </button>
            </div>

            {portalTab === 'options' ? (
              <>
                <DeliveryOptionsPanel
                  options={options}
                  activeArea={activeArea}
                  selectedOptionId={selectedOptionId}
                  onSelectOptionFilter={setSelectedOptionId}
                  onTogglePartnerOption={handleTogglePartnerOption}
                />

                <OrdersFeed
                  activeArea={activeArea}
                  deliveries={availableDeliveries}
                  selectedOptionId={selectedOptionId}
                  paymentFilter={paymentFilter}
                  sortBy={sortBy}
                  onPaymentFilterChange={setPaymentFilter}
                  onSortChange={setSortBy}
                  onAcceptOrder={handleAcceptOrder}
                  onOpenSimulate={() => setShowSimulateModal(true)}
                  acceptingId={acceptingId}
                  liveConnected={liveConnected}
                />
              </>
            ) : (
              <ActiveDeliveries
                deliveries={myDeliveries}
                stats={myStats}
                onUpdateStatus={handleUpdateStatus}
                onUpdateLocation={handleUpdateLocation}
              />
            )}

            {showSimulateModal && activeArea && (
              <SimulateOrderModal
                activeArea={activeArea}
                options={options}
                onClose={() => setShowSimulateModal(false)}
                onCreated={() => loadDashboardData()}
              />
            )}
          </>
        )}
      </main>

      {showSyncModal && (
        <ServerSyncModal
          syncStatus={syncStatus}
          onClose={() => setShowSyncModal(false)}
          onSynced={handleServerSynced}
        />
      )}
    </div>
  );
}
