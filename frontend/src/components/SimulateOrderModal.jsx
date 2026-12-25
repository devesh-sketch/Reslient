import React, { useState } from 'react';
import { X, PlusCircle } from 'lucide-react';
import { apiFetch } from '../api/client';

export default function SimulateOrderModal({ activeArea, options, onClose, onCreated }) {
  const [deliveryOptionId, setDeliveryOptionId] = useState(options[0]?.id || 'doorstep_parcel');
  const [village, setVillage] = useState(activeArea?.villages?.[0] || '');
  const [itemTitle, setItemTitle] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [paymentMode, setPaymentMode] = useState('COD');
  const [codAmount, setCodAmount] = useState('650');
  const [distanceKm, setDistanceKm] = useState('5.5');
  const [weightKg, setWeightKg] = useState('3.0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await apiFetch('/deliveries/simulate', {
        method: 'POST',
        body: JSON.stringify({
          state: activeArea.state,
          district: activeArea.district,
          block: activeArea.block,
          village: village || activeArea.villages?.[0] || `${activeArea.block} Khas`,
          deliveryOptionId,
          itemTitle: itemTitle.trim() || undefined,
          customerName: customerName.trim() || 'Rural Customer',
          paymentMode,
          codAmount: Number(codAmount) || 0,
          distanceKm: Number(distanceKm) || 5,
          weightKg: Number(weightKg) || 2,
        }),
      });
      onCreated();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Create Test Rural Order in {activeArea.block}</h3>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field">
            <label>Delivery Option Type</label>
            <select
              className="select"
              value={deliveryOptionId}
              onChange={(e) => setDeliveryOptionId(e.target.value)}
            >
              {options.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.name} ({opt.category})
                </option>
              ))}
            </select>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label>Village / Gram Panchayat</label>
              <input
                className="input"
                placeholder="e.g., Phoolpur"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Customer Name</label>
              <input
                className="input"
                placeholder="e.g., Mohan Lal"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label>Package / Order Description</label>
            <input
              className="input"
              placeholder="e.g., Drip Irrigation Kit / Medicine / Grocery Box"
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
            />
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label>Payment Mode</label>
              <select
                className="select"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
              >
                <option value="COD">Cash on Delivery (COD)</option>
                <option value="PREPAID">Prepaid</option>
              </select>
            </div>
            <div className="field">
              <label>COD Amount (₹)</label>
              <input
                className="input"
                type="number"
                disabled={paymentMode === 'PREPAID'}
                value={codAmount}
                onChange={(e) => setCodAmount(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label>Distance (km)</label>
              <input
                className="input"
                type="number"
                step="0.5"
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Weight (kg)</label>
              <input
                className="input"
                type="number"
                step="0.5"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <PlusCircle size={16} />
              {saving ? 'Adding...' : 'Dispatch Order to Block'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
