import React, { useState } from 'react';
import { UserPlus, LogIn, MapPin, PackageCheck, Sprout, Sparkles } from 'lucide-react';
import { apiFetch } from '../api/client';

const VEHICLES = [
  'Two-Wheeler / Bike',
  'Bicycle',
  'E-Rickshaw / Auto',
  'Mini Van / Pickup',
];

export default function AuthView({ onAuthSuccess, sessionNotice = '' }) {
  const [mode, setMode] = useState(sessionNotice ? 'login' : 'register');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Registration fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [vehicleType, setVehicleType] = useState(VEHICLES[0]);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [idLast4, setIdLast4] = useState('');

  // Login fields
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  async function handleRegister(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          phone,
          password,
          vehicleType,
          vehicleNumber,
          idLast4,
        }),
      });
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
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          phone: loginPhone,
          password: loginPassword,
        }),
      });
      onAuthSuccess(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin() {
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/auth/demo', { method: 'POST' });
      onAuthSuccess(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-grid">
      <section className="hero-panel">
        <span className="pill" style={{ background: 'rgba(255,255,255,0.18)', color: '#fff' }}>
          Rural India eDelivery Network
        </span>
        <h2>Deliver across Villages, Gram Panchayats & Blocks</h2>
        <p style={{ margin: 0, opacity: 0.92, fontSize: '0.96rem' }}>
          Built for rural and semi-urban delivery partners. Register once, pick your State,
          District, and Block, and unlock every delivery option available in your area.
        </p>

        <div className="hero-points">
          <div className="hero-point">
            <UserPlus size={20} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>1. Create Your Partner Account</strong>
              <div style={{ fontSize: '0.85rem', opacity: 0.88 }}>
                Sign up with your mobile number, vehicle type (Bike, Bicycle, E-Rickshaw, Mini Van), and instant Partner ID.
              </div>
            </div>
          </div>

          <div className="hero-point">
            <MapPin size={20} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>2. Set Operating Area: State → District → Block</strong>
              <div style={{ fontSize: '0.85rem', opacity: 0.88 }}>
                Choose your exact rural Block & Gram Panchayats so you only see orders within your daily route.
              </div>
            </div>
          </div>

          <div className="hero-point">
            <PackageCheck size={20} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>3. View All Rural Delivery Options</strong>
              <div style={{ fontSize: '0.85rem', opacity: 0.88 }}>
                Doorstep Parcels, Block Express, Agri-Seeds & Fertilizers, Pharmacy, CSC Hub Drops & Mandi Pickups.
              </div>
            </div>
          </div>
        </div>

        <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid rgba(255,255,255,0.18)' }}>
          <button
            type="button"
            className="btn btn-accent"
            onClick={handleDemoLogin}
            disabled={loading}
            style={{ width: '100%' }}
          >
            <Sparkles size={17} />
            Quick Demo: Sign in as Ramesh Kumar (Varanasi → Pindra Block)
          </button>
        </div>
      </section>

      <section className="card card-pad">
        <div className="tabs">
          <button
            type="button"
            className={`tab-btn ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Create Partner Account
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Partner Login
          </button>
        </div>

        {(error || sessionNotice) && <div className="alert-error">{error || sessionNotice}</div>}

        {mode === 'register' ? (
          <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
              <Sprout size={18} color="#0284c7" />
              <h3 style={{ margin: 0, fontSize: '1.08rem' }}>Delivery Partner Registration</h3>
            </div>

            <div className="field">
              <label>Full Name *</label>
              <input
                className="input"
                placeholder="e.g., Suresh Yadav"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div className="form-grid-2">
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

            <div className="form-grid-2">
              <div className="field">
                <label>Vehicle Type *</label>
                <select
                  className="select"
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value)}
                >
                  {VEHICLES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Vehicle No. (Optional for Bicycle)</label>
                <input
                  className="input"
                  placeholder="e.g., UP-65-CD-1234"
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label>Aadhaar / Govt ID Last 4 Digits (Optional)</label>
              <input
                className="input"
                maxLength={4}
                placeholder="e.g., 4821"
                value={idLast4}
                onChange={(e) => setIdLast4(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={loading} style={{ marginTop: 4 }}>
              <UserPlus size={17} />
              {loading ? 'Creating Account...' : 'Create Account & Select Operating Area'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            <h3 style={{ margin: 0, fontSize: '1.08rem' }}>Welcome Back, Partner</h3>
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Log in with your registered mobile number (with or without +91) or Partner ID to manage your Block and deliveries.
            </p>

            <div className="field">
              <label>Mobile Number or Partner ID</label>
              <input
                className="input"
                autoComplete="username"
                placeholder="e.g., 9876543210 or RDP-1001"
                value={loginPhone}
                onChange={(e) => setLoginPhone(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label>Password</label>
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={loading}>
              <LogIn size={17} />
              {loading ? 'Signing in...' : 'Login to Partner Portal'}
            </button>

            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
              Demo credentials: <code>9876543210</code> (or <code>RDP-1001</code>) / <code>demo1234</code>.
              If a cloud server restart cleared temporary data, use Demo Login or register a new Partner account.
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
