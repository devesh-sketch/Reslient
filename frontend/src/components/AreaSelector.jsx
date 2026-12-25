import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, CheckCircle2, Compass, Trash2, PlusCircle } from 'lucide-react';
import { apiFetch } from '../api/client';

export default function AreaSelector({ hierarchy, areas, activeArea, onAreaUpdated }) {
  const [selectedState, setSelectedState] = useState(activeArea?.state || '');
  const [selectedDistrict, setSelectedDistrict] = useState(activeArea?.district || '');
  const [selectedBlock, setSelectedBlock] = useState(activeArea?.block || '');
  const [customMode, setCustomMode] = useState(false);
  const [customPincode, setCustomPincode] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (activeArea && !selectedState) {
      setSelectedState(activeArea.state);
      setSelectedDistrict(activeArea.district);
      setSelectedBlock(activeArea.block);
    }
  }, [activeArea]);

  const districtOptions = useMemo(() => {
    const found = hierarchy.find((s) => s.state === selectedState);
    return found ? found.districts : [];
  }, [hierarchy, selectedState]);

  const blockOptions = useMemo(() => {
    const found = districtOptions.find((d) => d.district === selectedDistrict);
    if (!found) return [];
    return (found.blocks || []).map((b) => (typeof b === 'string' ? b : b.block));
  }, [districtOptions, selectedDistrict]);

  const totalDistrictsCount = useMemo(
    () => hierarchy.reduce((sum, s) => sum + (s.districts?.length || 0), 0),
    [hierarchy]
  );

  function handleStateChange(val) {
    setSelectedState(val);
    setSelectedDistrict('');
    setSelectedBlock('');
    setMessage('');
    setError('');
  }

  function handleDistrictChange(val) {
    setSelectedDistrict(val);
    setSelectedBlock('');
    setMessage('');
    setError('');
  }

  async function handleSaveArea(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    if (!selectedState || !selectedDistrict || !selectedBlock) {
      setError('Please select (a) State, (b) District, and (c) Block.');
      return;
    }

    setSaving(true);
    try {
      const data = await apiFetch('/areas/select', {
        method: 'POST',
        body: JSON.stringify({
          state: selectedState,
          district: selectedDistrict,
          block: selectedBlock,
          pincode: customMode ? customPincode : '',
        }),
      });
      setMessage(data.message);
      onAreaUpdated(data.areas, data.activeArea);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickSwitch(area) {
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const data = await apiFetch('/areas/select', {
        method: 'POST',
        body: JSON.stringify({
          state: area.state,
          district: area.district,
          block: area.block,
          pincode: area.pincode,
          villages: area.villages,
        }),
      });
      setSelectedState(area.state);
      setSelectedDistrict(area.district);
      setSelectedBlock(area.block);
      setMessage(`Switched active operating area to ${area.block}, ${area.district}`);
      onAreaUpdated(data.areas, data.activeArea);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteArea(areaId) {
    setError('');
    try {
      const data = await apiFetch(`/areas/${areaId}`, { method: 'DELETE' });
      onAreaUpdated(data.areas, data.activeArea);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="card card-pad" style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Compass size={20} color="#0284c7" />
            <h2 style={{ margin: 0, fontSize: '1.14rem' }}>
              Operating Area Selection: (a) State → (b) District → (c) Block
            </h2>
            <span className="pill pill-green">
              {hierarchy.length} States/UTs · {totalDistrictsCount} Districts
            </span>
          </div>
          <p style={{ margin: '4px 0 0', fontSize: '0.87rem', color: 'var(--text-muted)' }}>
            All Indian States, Union Territories, Districts, and Blocks are loaded. Select yours to view all delivery options.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => {
            setCustomMode((prev) => !prev);
            setSelectedState('');
            setSelectedDistrict('');
            setSelectedBlock('');
          }}
        >
          <PlusCircle size={15} />
          {customMode ? 'Use All-India Dropdown List' : 'Enter Custom Area'}
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {message && <div className="alert-success">{message}</div>}

      <form onSubmit={handleSaveArea}>
        {!customMode ? (
          <div className="area-grid-3">
            <div className="field">
              <label>(a) State / UT ({hierarchy.length}) *</label>
              <select
                className="select"
                value={selectedState}
                onChange={(e) => handleStateChange(e.target.value)}
                required
              >
                <option value="">-- Select State / UT --</option>
                {hierarchy.map((s) => (
                  <option key={s.state} value={s.state}>
                    {s.state} ({s.districts.length} districts)
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>(b) District {selectedState ? `(${districtOptions.length})` : ''} *</label>
              <select
                className="select"
                value={selectedDistrict}
                onChange={(e) => handleDistrictChange(e.target.value)}
                disabled={!selectedState}
                required
              >
                <option value="">-- Select District --</option>
                {districtOptions.map((d) => (
                  <option key={d.district} value={d.district}>
                    {d.district} ({(d.blocks || []).length} blocks)
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>(c) Block / Subdistrict {selectedDistrict ? `(${blockOptions.length})` : ''} *</label>
              <select
                className="select"
                value={selectedBlock}
                onChange={(e) => setSelectedBlock(e.target.value)}
                disabled={!selectedDistrict}
                required
              >
                <option value="">-- Select Block --</option>
                {blockOptions.map((blockName) => (
                  <option key={blockName} value={blockName}>
                    {blockName}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="area-grid-3">
            <div className="field">
              <label>(a) State / UT Name *</label>
              <input
                className="input"
                placeholder="e.g., Jharkhand"
                value={selectedState}
                onChange={(e) => setSelectedState(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>(b) District Name *</label>
              <input
                className="input"
                placeholder="e.g., Ranchi"
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>(c) Block & Pincode *</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  placeholder="Block name (e.g., Ormanjhi)"
                  value={selectedBlock}
                  onChange={(e) => setSelectedBlock(e.target.value)}
                  required
                />
                <input
                  className="input"
                  style={{ width: 110 }}
                  placeholder="PIN"
                  value={customPincode}
                  onChange={(e) => setCustomPincode(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginTop: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            {activeArea && activeArea.block === selectedBlock && activeArea.district === selectedDistrict && (
              <>
                {activeArea.pincode && <span className="pill pill-green">Code/PIN: {activeArea.pincode}</span>}
                {activeArea.terrain && <span className="pill pill-blue">{activeArea.terrain}</span>}
                {activeArea.villages?.length > 0 && (
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Villages/Panchayats: {activeArea.villages.join(', ')}
                  </span>
                )}
              </>
            )}
          </div>

          <button type="submit" className="btn btn-primary" disabled={saving}>
            <MapPin size={16} />
            {saving ? 'Updating Area...' : 'Set Operating Block & Show Delivery Options'}
          </button>
        </div>
      </form>

      {areas.length > 0 && (
        <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8 }}>
            Your Saved Operating Blocks (click to switch):
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {areas.map((a) => (
              <div
                key={a.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 10px',
                  borderRadius: 999,
                  border: a.isActive ? '1px solid #0284c7' : '1px solid var(--border)',
                  background: a.isActive ? '#f0f9ff' : '#ffffff',
                }}
              >
                <button
                  type="button"
                  onClick={() => handleQuickSwitch(a)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontWeight: a.isActive ? 700 : 500,
                    color: a.isActive ? '#0369a1' : 'var(--text)',
                    fontSize: '0.83rem',
                    padding: 0,
                  }}
                >
                  {a.isActive && <CheckCircle2 size={14} color="#0284c7" />}
                  {a.block}, {a.district} ({a.state})
                </button>
                {areas.length > 1 && (
                  <button
                    type="button"
                    title="Remove saved area"
                    onClick={() => handleDeleteArea(a.id)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      color: '#94a3b8',
                      display: 'grid',
                      placeItems: 'center',
                      padding: 2,
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
