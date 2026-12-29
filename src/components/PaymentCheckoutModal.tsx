import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  Lock,
  Smartphone,
  X,
} from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { formatCurrency } from '../lib/validation';
import type { DonationCurrency, VerifiedPaymentReceipt } from '../types';

export interface SandboxCheckoutSession {
  intentId: string;
  signature: string;
  amount: number;
  currency: DonationCurrency;
  requestedGateway: string;
  donorName: string;
  donorEmail: string;
  cause: string;
  cadence: 'one_time' | 'monthly';
}

interface PaymentCheckoutModalProps {
  session: SandboxCheckoutSession | null;
  receipt: VerifiedPaymentReceipt | null;
  isSignedIn: boolean;
  receiptSavedToAccount: boolean;
  onClose: () => void;
  onConfirmSandboxPayment: (paymentMethod: 'card' | 'upi') => Promise<void>;
  onSignInToSaveReceipt: () => Promise<void>;
}

export function PaymentCheckoutModal({
  session,
  receipt,
  isSignedIn,
  receiptSavedToAccount,
  onClose,
  onConfirmSandboxPayment,
  onSignInToSaveReceipt,
}: PaymentCheckoutModalProps) {
  const [method, setMethod] = useState<'card' | 'upi'>('card');
  const [cardHolder, setCardHolder] = useState('');
  const [cardLastFour, setCardLastFour] = useState('4242');
  const [cardExpiry, setCardExpiry] = useState('12/29');
  const [upiHandle, setUpiHandle] = useState('supporter@upi');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savingAccount, setSavingAccount] = useState(false);
  const receiptQrRef = useRef<HTMLDivElement>(null);

  if (!session && !receipt) return null;

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (method === 'card') {
      if (!/^\d{4}$/.test(cardLastFour.trim())) {
        setError('Enter 4 test digits (e.g. 4242) for sandbox card verification.');
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry.trim())) {
        setError('Enter expiry in MM/YY format.');
        return;
      }
    } else {
      if (!/^[\w.-]+@[\w.-]+$/.test(upiHandle.trim())) {
        setError('Enter a valid UPI ID format (e.g. name@upi).');
        return;
      }
    }

    setSubmitting(true);
    try {
      await onConfirmSandboxPayment(method);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment confirmation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadReceipt = () => {
    if (!receipt) return;
    const canvas = receiptQrRef.current?.querySelector('canvas');
    if (canvas) {
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `${receipt.receiptNumber}.png`;
      link.click();
    }
  };

  const handleSaveWithGoogle = async () => {
    setSavingAccount(true);
    try {
      await onSignInToSaveReceipt();
    } finally {
      setSavingAccount(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
        {/* Verified Receipt View */}
        {receipt ? (
          <div>
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-700">
                <CheckCircle2 className="w-5 h-5" />
                <h2 id="checkout-modal-title" className="text-base font-semibold text-slate-900">
                  Donation Receipt Verified
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close receipt"
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                <div>
                  <p className="text-xs text-slate-500">Amount Settled</p>
                  <p className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-0.5">
                    {formatCurrency(receipt.amount, receipt.currency)}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {receipt.cadence === 'monthly' ? 'Monthly contribution' : 'One-time contribution'}
                    <span aria-hidden="true"> · </span>
                    {receipt.cause}
                  </p>
                </div>
                <div ref={receiptQrRef} className="p-2 bg-white border border-slate-200 rounded-lg shrink-0">
                  <QRCodeCanvas
                    value={JSON.stringify({
                      receipt: receipt.receiptNumber,
                      tx: receipt.transactionId,
                      amount: receipt.amount,
                      currency: receipt.currency,
                    })}
                    size={84}
                    level="M"
                  />
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-slate-500">Receipt Number</dt>
                  <dd className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                    {receipt.receiptNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Gateway Reference</dt>
                  <dd className="font-mono text-slate-700 mt-0.5 truncate" title={receipt.transactionId}>
                    {receipt.transactionId}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Donor</dt>
                  <dd className="text-slate-900 font-medium mt-0.5 truncate">{receipt.donorName}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Gateway</dt>
                  <dd className="text-slate-700 capitalize mt-0.5">{receipt.gateway}</dd>
                </div>
              </dl>

              {isSignedIn && receiptSavedToAccount ? (
                <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                  Saved to your Google account donation ledger and supporter wall.
                </p>
              ) : (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                  <p className="text-xs text-slate-600">
                    Sign in with Google to store this verified receipt in your account history.
                  </p>
                  <button
                    type="button"
                    disabled={savingAccount}
                    onClick={handleSaveWithGoogle}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {savingAccount ? 'Saving...' : 'Save with Google'}
                  </button>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleDownloadReceipt}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download QR Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        ) : session ? (
          /* Sandbox Payment Authorization Modal */
          <div>
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 id="checkout-modal-title" className="text-base font-semibold text-slate-900">
                  Complete Payment ({session.requestedGateway === 'razorpay' ? 'Razorpay' : 'Stripe'} Test Mode)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Server-signed sandbox authorization · No real card is charged
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cancel checkout"
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePaySubmit} className="p-6 space-y-5">
              <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                <div>
                  <p className="text-xs text-slate-500">{session.cause}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{session.donorEmail}</p>
                </div>
                <p className="text-xl font-bold font-mono text-slate-900 tabular-nums">
                  {formatCurrency(session.amount, session.currency)}
                </p>
              </div>

              {/* Payment Method Segmented Selector */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setMethod('card')}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    method === 'card'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Card</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('upi')}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    method === 'upi'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>UPI / Instant</span>
                </button>
              </div>

              {method === 'card' ? (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="sbx-holder" className="block text-xs font-medium text-slate-700 mb-1">
                      Cardholder Name
                    </label>
                    <input
                      id="sbx-holder"
                      type="text"
                      value={cardHolder || session.donorName}
                      onChange={(e) => setCardHolder(e.target.value)}
                      className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="sbx-last4" className="block text-xs font-medium text-slate-700 mb-1">
                        Test Card Last 4 Digits
                      </label>
                      <input
                        id="sbx-last4"
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={cardLastFour}
                        onChange={(e) => setCardLastFour(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="sbx-exp" className="block text-xs font-medium text-slate-700 mb-1">
                        Expiry (MM/YY)
                      </label>
                      <input
                        id="sbx-exp"
                        type="text"
                        maxLength={5}
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label htmlFor="sbx-upi" className="block text-xs font-medium text-slate-700 mb-1">
                    Sandbox UPI ID
                  </label>
                  <input
                    id="sbx-upi"
                    type="text"
                    value={upiHandle}
                    onChange={(e) => setUpiHandle(e.target.value)}
                    placeholder="yourname@upi"
                    className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
              )}

              {error && (
                <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 flex items-center justify-center gap-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {submitting
                    ? 'Verifying with Payment Gateway...'
                    : `Authorize ${formatCurrency(session.amount, session.currency)}`}
                </span>
              </button>
            </form>
          </div>
        ) : null}
      </div>
    </div>
  );
}
