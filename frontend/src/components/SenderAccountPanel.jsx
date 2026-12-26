import React, { useState } from 'react';
import { Store, User, LogIn, UserPlus, Sparkles, LogOut, History } from 'lucide-react';
import { senderApiFetch } from '../api/client';

export default function SenderAccountPanel({
  account,
  historyCount,
  onAuthSuccess,
  onLogout,
  sessionNotice = '',
}) {
  const [openAuth, setOpenAuth] = useState(false);
  const [mode, setMode] = useState('register'); // 'register' | 'login'
  const [accountType, setAccountType] = useState('DEALER');
  const [fullName, setFullName] = useState('');
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');

  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [justCreatedCode, setJustCreatedCode] = useState('');

  async function handleRegister(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await senderApiFetch('/sender-auth/register', {
        method: 'POST',
        body: JSON.stringify({
          accountType,
          fullName,
          shopName,
          phone,
          password,
          pickupAddress,
        }),
      });
      setJustCreatedCode(data.account.userCode);
      setOpenAuth(false);
      onAuthSuccess(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await senderApiFetch('/sender-auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password: loginPassword }),
      });
      setJustCreatedCode('');
      setOpenAuth(false);
      onAuthSuccess(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoDealer() {
    setError('');
    setLoading(true);
    try {
      const data = await senderApiFetch('/sender-auth/demo', { method: 'POST' });
      setJustCreatedCode('');
      setOpenAuth(false);
      onAuthSuccess(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (account) {
    return (
      <section
        className="card card-pad"
        style={{ borderColor: '#0284c7', background: 'linear-gradient(135deg, #f0f9ff 0%, #ffffff 75%)' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="pill pill-green">
                {account.accountType === 'DEALER' ? <Store size={13} /> : <User size={13} />}
                {account.accountType === 'DEALER' ? 'Dealer Account' : 'Customer Account'}
              </span>
              <span className="pill pill-blue">
                User ID: <strong>{account.userCode}</strong>
              </span>
              <span className="pill pill-amber">
                <History size={12} /> {historyCount} Saved Order(s)
              </span>
            </div>
            <div style={{ marginTop: 6, fontWeight: 700, fontSize: '1.02rem' }}>
              {account.shopName ? `${account.shopName} (${account.fullName})` : account.fullName} · {account.phone}
            </div>
            {account.pickupAddress && (
              <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                Default Pickup: {account.pickupAddress}
              </div>
            )}
            {justCreatedCode && (
              <div className="alert-success" style={{ marginTop: 8, marginBottom: 0 }}>
                Account created! Save your User ID <strong>{justCreatedCode}</strong> — use it or your mobile number to log in anytime and see all your order history.
              </div>
            )}
          </div>

          <button type="button" className="btn btn-outline btn-sm" onClick={onLogout}>
            <LogOut size={14} /> Logout ({account.userCode})
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="card card-pad">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Store size={18} color="#0284c7" />
            <strong style={{ fontSize: '1rem' }}>Dealer & Customer Account (Save All Order History)</strong>
            <span className="pill pill-gray">Currently Guest Mode</span>
          </div>
          <p style={{ margin: '3px 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Register once to get a personal <strong>User ID</strong> (`DLR-XXXX` / `USR-XXXX`), auto-fill pickup details, and keep your full order history saved.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-accent btn-sm"
            disabled={loading}
            onClick={handleDemoDealer}
          >
            <Sparkles size={14} />
            Demo Dealer (DLR-1001)
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setMode('login');
              setOpenAuth((prev) => !prev || mode !== 'login');
              setError('');
            }}
          >
            <LogIn size={14} />
            Login with User ID
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              setMode('register');
              setOpenAuth((prev) => !prev || mode !== 'register');
              setError('');
            }}
          >
            <UserPlus size={14} />
            Register Dealer / Customer
          </button>
        </div>
      </div>

      {sessionNotice && (
        <div className="alert-error" style={{ marginTop: 12, marginBottom: 0 }}>
          {sessionNotice}
        </div>
      )}

      {openAuth && (
        <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
          <div className="tabs" style={{ maxWidth: 420 }}>
            <button
              type="button"
              className={`tab-btn ${mode === 'register' ? 'active' : ''}`}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              Create Account (Get User ID)
            </button>
            <button
              type="button"
              className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              Login (User ID / Mobile)
            </button>
          </div>

          {error && <div className="alert-error">{error}</div>}

          {mode === 'register' ? (
            <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-grid-2">
                <div className="field">
                  <label>Account Type *</label>
                  <select
                    className="select"
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value)}
                  >
                    <option value="DEALER">Dealer / Shopkeeper / Wholesaler (DLR-ID)</option>
                    <option value="CUSTOMER">Customer / Individual Sender (USR-ID)</option>
                  </select>
                </div>

                <div className="field">
                  <label>Full Name *</label>
                  <input
                    className="input"
                    placeholder="e.g., Mohan Gupta"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-grid-2">
                {accountType === 'DEALER' && (
                  <div className="field">
                    <label>Dealer / Shop Name *</label>
                    <input
                      className="input"
                      placeholder="e.g., Kisan Agro Center"
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      required
                    />
                  </div>
                )}

                <div className="field">
                  <label>Mobile Number *</label>
                  <input
                    className="input"
                    placeholder="10-digit mobile"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label>Password *</label>
                  <input
                    className="input"
                    type="password"
                    placeholder="Min 4 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="field">
                <label>Default Pickup / Shop Address (Optional)</label>
                <input
                  className="input"
                  placeholder="e.g., Main Mandi Road, Near Bus Stand"
                  value={pickupAddress}
                  onChange={(e) => setPickupAddress(e.target.value)}
                />
              </div>

              <div>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  <UserPlus size={16} />
                  {loading ? 'Creating Account...' : 'Create Account & Generate User ID'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 520 }}>
              <div className="form-grid-2">
                <div className="field">
                  <label>User ID or Mobile Number *</label>
                  <input
                    className="input"
                    placeholder="e.g., DLR-1001 or 9811223344"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>Password *</label>
                  <input
                    className="input"
                    type="password"
                    placeholder="Enter password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  <LogIn size={16} />
                  {loading ? 'Signing in...' : 'Login & Load Order History'}
                </button>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Demo: <code>DLR-1001</code> / <code>dealer1234</code>
                </span>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
