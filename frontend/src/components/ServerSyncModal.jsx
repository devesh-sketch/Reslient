import React, { useState } from 'react';
import { X, Wifi, WifiOff, CheckCircle2, RefreshCw } from 'lucide-react';
import {
  DEFAULT_LAN_SERVER,
  DEFAULT_PUBLIC_SERVER,
  DEFAULT_SHARED_SERVER,
  getServerUrl,
  isUsingOfflineEngine,
  setForceOffline,
  setServerUrl,
  testServerHealth,
} from '../api/client';

export default function ServerSyncModal({ syncStatus, onClose, onSynced }) {
  const [urlInput, setUrlInput] = useState(getServerUrl() || DEFAULT_SHARED_SERVER);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const offline = isUsingOfflineEngine();

  async function handleConnect(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setTesting(true);
    try {
      const health = await testServerHealth(urlInput);
      setForceOffline(false);
      setServerUrl(urlInput);
      setSuccess(`Connected to shared server (${health.networkUrls?.[0] || urlInput})!`);
      onSynced({ connected: true, mode: 'server', url: urlInput, networkUrls: health.networkUrls || [] });
    } catch (err) {
      setError(
        `Could not connect to ${urlInput}. Ensure both devices are on the same Wi-Fi/hotspot and the backend server is running. (${err.message})`
      );
    } finally {
      setTesting(false);
    }
  }

  function handleUseLocalHost() {
    setForceOffline(false);
    setServerUrl('');
    onSynced({ connected: true, mode: 'server', url: window.location.origin });
    onClose();
  }

  function handleSwitchOffline() {
    setForceOffline(true);
    setServerUrl('');
    onSynced({ connected: false, mode: 'offline', url: '' });
    onClose();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Multi-Device Server Sync</h3>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 2 }}>
              Connect all phones and PCs to the same backend so logins & Block orders sync live
            </div>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div
          style={{
            padding: '10px 12px',
            borderRadius: 10,
            background: offline ? '#fef3c7' : '#f0f9ff',
            border: offline ? '1px solid #fcd34d' : '1px solid #bae6fd',
            marginBottom: 14,
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          {offline ? <WifiOff size={16} color="#92400e" /> : <Wifi size={16} color="#0284c7" />}
          <div>
            <strong>Current Mode:</strong>{' '}
            {offline
              ? 'Offline Device Storage (Accounts & orders stay ONLY on this device)'
              : `Connected to Shared Server (${syncStatus?.url || 'Active Host'})`}
          </div>
        </div>

        {error && <div className="alert-error">{error}</div>}
        {success && (
          <div className="alert-success" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={16} /> {success}
          </div>
        )}

        <form onSubmit={handleConnect} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field">
            <label>Shared Backend Server URL (Public HTTPS or Same Wi-Fi)</label>
            <input
              className="input"
              placeholder="https://neck-showcase-portrait-courtesy.trycloudflare.com"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              required
            />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setUrlInput(DEFAULT_PUBLIC_SERVER)}
              >
                Use Public Internet URL
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setUrlInput(DEFAULT_LAN_SERVER)}
              >
                Use Same Wi-Fi URL
              </button>
            </div>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Devices on different networks can open <code>{DEFAULT_PUBLIC_SERVER}</code> in any browser or connect via this URL in the APK.
            </span>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleSwitchOffline}
              >
                Use Offline Mode
              </button>
              {window.location.hostname !== 'appassets.androidplatform.net' && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleUseLocalHost}
                >
                  Use Current Browser Host
                </button>
              )}
            </div>

            <button type="submit" className="btn btn-primary btn-sm" disabled={testing}>
              <RefreshCw size={14} />
              {testing ? 'Connecting...' : 'Test & Connect Server'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
