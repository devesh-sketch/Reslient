import React, { useState } from 'react';
import {
  X,
  Smartphone,
  CreditCard,
  Landmark,
  Banknote,
  ShieldCheck,
  IndianRupee,
} from 'lucide-react';

const UPI_APPS = ['Google Pay', 'PhonePe', 'Paytm', 'BHIM UPI'];
const BANKS = [
  'State Bank of India (SBI)',
  'HDFC Bank',
  'ICICI Bank',
  'Axis Bank',
  'Regional Rural / Gramin Bank',
  'India Post Payments Bank',
];

export default function PaymentModal({
  billSummary,
  paymentMode,
  codAmount,
  submitting,
  onClose,
  onConfirm,
}) {
  const [method, setMethod] = useState(paymentMode === 'COD' ? 'UPI' : 'UPI');
  const [upiId, setUpiId] = useState('');
  const [upiApp, setUpiApp] = useState(UPI_APPS[0]);
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [selectedBank, setSelectedBank] = useState(BANKS[0]);
  const [error, setError] = useState('');

  const amountToPayNow =
    method === 'COD_CASH'
      ? 0
      : paymentMode === 'PREPAID'
        ? billSummary.totalServiceFeeInr
        : billSummary.totalPayableOnDeliveryInr;

  function handlePaySubmit(e) {
    e.preventDefault();
    setError('');

    if (method === 'UPI') {
      if (!upiId.trim() || !upiId.includes('@')) {
        setError('Please enter a valid UPI ID (e.g., mobile@ybl or name@okicici).');
        return;
      }
    } else if (method === 'CARD') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 12) {
        setError('Please enter a valid 12–16 digit Debit/Credit Card number.');
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry.trim())) {
        setError('Please enter card expiry in MM/YY format.');
        return;
      }
      if (cardCvv.replace(/\D/g, '').length < 3) {
        setError('Please enter a valid 3-digit CVV.');
        return;
      }
      if (cardHolder.trim().length < 2) {
        setError('Please enter the cardholder name.');
        return;
      }
    }

    onConfirm({ paymentMethod: method });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.12rem' }}>Complete Payment & Dispatch Package</h3>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 2 }}>
              Choose UPI, Card, Net Banking, or Cash on Delivery
            </div>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        {/* Bill Quick Summary */}
        <div
          style={{
            background: '#f0f9ff',
            border: '1px solid #bae6fd',
            borderRadius: 10,
            padding: '10px 14px',
            marginBottom: 14,
            fontSize: '0.84rem',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>
              Delivery Fee + App Fee (Category & Mode):
            </span>
            <span>
              ₹{billSummary.deliveryFeeInr} + ₹{billSummary.appFeeInr}
            </span>
          </div>
          {paymentMode === 'COD' && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Product COD Amount:</span>
              <span>₹{Number(codAmount) || 0}</span>
            </div>
          )}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              paddingTop: 5,
              borderTop: '1px dashed #7dd3fc',
              fontWeight: 700,
              color: '#0369a1',
            }}
          >
            <span>
              {method === 'COD_CASH'
                ? 'Pay Cash at Delivery:'
                : paymentMode === 'PREPAID'
                  ? 'Total Payable Now (Prepaid):'
                  : 'Total Payable Now:'}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              <IndianRupee size={14} />
              {method === 'COD_CASH' ? billSummary.totalPayableOnDeliveryInr : amountToPayNow}
            </span>
          </div>
        </div>

        {/* Payment Method Selector */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: paymentMode === 'COD' ? 'repeat(4, 1fr)' : 'repeat(3, 1fr)',
            gap: 8,
            marginBottom: 14,
          }}
        >
          <button
            type="button"
            onClick={() => {
              setMethod('UPI');
              setError('');
            }}
            className="btn btn-sm"
            style={{
              flexDirection: 'column',
              padding: '10px 8px',
              background: method === 'UPI' ? '#f0f9ff' : '#ffffff',
              borderColor: method === 'UPI' ? '#0284c7' : 'var(--border)',
              color: method === 'UPI' ? '#0369a1' : 'var(--text)',
            }}
          >
            <Smartphone size={18} />
            <span style={{ fontSize: '0.78rem' }}>UPI</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMethod('CARD');
              setError('');
            }}
            className="btn btn-sm"
            style={{
              flexDirection: 'column',
              padding: '10px 8px',
              background: method === 'CARD' ? '#f0f9ff' : '#ffffff',
              borderColor: method === 'CARD' ? '#0284c7' : 'var(--border)',
              color: method === 'CARD' ? '#0369a1' : 'var(--text)',
            }}
          >
            <CreditCard size={18} />
            <span style={{ fontSize: '0.78rem' }}>Card</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMethod('NETBANKING');
              setError('');
            }}
            className="btn btn-sm"
            style={{
              flexDirection: 'column',
              padding: '10px 8px',
              background: method === 'NETBANKING' ? '#f0f9ff' : '#ffffff',
              borderColor: method === 'NETBANKING' ? '#0284c7' : 'var(--border)',
              color: method === 'NETBANKING' ? '#0369a1' : 'var(--text)',
            }}
          >
            <Landmark size={18} />
            <span style={{ fontSize: '0.78rem' }}>Net Banking</span>
          </button>

          {paymentMode === 'COD' && (
            <button
              type="button"
              onClick={() => {
                setMethod('COD_CASH');
                setError('');
              }}
              className="btn btn-sm"
              style={{
                flexDirection: 'column',
                padding: '10px 8px',
                background: method === 'COD_CASH' ? '#fef3c7' : '#ffffff',
                borderColor: method === 'COD_CASH' ? '#d97706' : 'var(--border)',
                color: method === 'COD_CASH' ? '#92400e' : 'var(--text)',
              }}
            >
              <Banknote size={18} />
              <span style={{ fontSize: '0.78rem' }}>Cash (COD)</span>
            </button>
          )}
        </div>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handlePaySubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {method === 'UPI' && (
            <>
              <div className="field">
                <label>Select UPI App</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {UPI_APPS.map((app) => (
                    <button
                      key={app}
                      type="button"
                      className={`btn btn-sm ${upiApp === app ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() => setUpiApp(app)}
                    >
                      {app}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label>Enter UPI ID ({upiApp}) *</label>
                <input
                  className="input"
                  placeholder="e.g., 9876543210@ybl or name@okicici"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                />
              </div>
            </>
          )}

          {method === 'CARD' && (
            <>
              <div className="field">
                <label>Card Number (Debit / Credit / RuPay) *</label>
                <input
                  className="input"
                  placeholder="1234 5678 9012 3456"
                  maxLength={19}
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                />
              </div>
              <div className="form-grid-2">
                <div className="field">
                  <label>Expiry (MM/YY) *</label>
                  <input
                    className="input"
                    placeholder="08/28"
                    maxLength={5}
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>CVV *</label>
                  <input
                    className="input"
                    type="password"
                    placeholder="123"
                    maxLength={4}
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value)}
                  />
                </div>
              </div>
              <div className="field">
                <label>Cardholder Name *</label>
                <input
                  className="input"
                  placeholder="Name printed on card"
                  value={cardHolder}
                  onChange={(e) => setCardHolder(e.target.value)}
                />
              </div>
            </>
          )}

          {method === 'NETBANKING' && (
            <div className="field">
              <label>Select Your Bank *</label>
              <select
                className="select"
                value={selectedBank}
                onChange={(e) => setSelectedBank(e.target.value)}
              >
                {BANKS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          )}

          {method === 'COD_CASH' && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 10,
                background: '#fef3c7',
                border: '1px solid #fcd34d',
                color: '#92400e',
                fontSize: '0.85rem',
              }}
            >
              <strong>Cash on Delivery Selected:</strong> The receiver will pay{' '}
              <strong>₹{billSummary.totalPayableOnDeliveryInr}</strong> in cash directly to the
              Delivery Partner when the package arrives.
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, gap: 10 }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <ShieldCheck size={14} color="#0284c7" /> Secure Dispatch Checkout
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting
                  ? 'Processing...'
                  : method === 'COD_CASH'
                    ? 'Confirm COD & Dispatch Package'
                    : `Pay ₹${amountToPayNow} & Send Package`}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
