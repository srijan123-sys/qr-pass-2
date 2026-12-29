import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CreditCard,
  HeartHandshake,
  Lock,
  Receipt,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  BLUEPRINT_LIMITS,
  CURRENCIES,
  CURRENCY_PRESETS,
  CURRENCY_SYMBOLS,
  formatCurrency,
} from '../lib/validation';
import { saveVerifiedDonation } from '../services/firestoreService';
import type {
  DonationCadence,
  DonationCurrency,
  DonationRecord,
  PaymentGatewayConfig,
  SupporterEntry,
  VerifiedPaymentReceipt,
} from '../types';
import { PaymentCheckoutModal } from './PaymentCheckoutModal';
import type { SandboxCheckoutSession } from './PaymentCheckoutModal';

interface DonateViewProps {
  donations: DonationRecord[];
  supporters: SupporterEntry[];
  standalone?: boolean;
  onBackToAuth?: () => void;
}

const IMPACT_IMAGE_PATH = '/src/assets/images/donation_community_impact_1798565820566.jpg';

const CAUSES = [
  {
    name: 'Open-Source Server Hosting',
    detail: 'Keeps QR Pass cloud servers and real-time checkpoint verification running 24/7.',
  },
  {
    name: 'Community Event Passes',
    detail: 'Sponsors free QR ticketing and check-in desks for student clubs and non-profits.',
  },
  {
    name: 'Campus Accessibility Fund',
    detail: 'Funds offline-resilient gate kiosks and mobile accessibility improvements.',
  },
];

function formatDate(ts: DonationRecord['createdAt']): string {
  if (!ts) return 'Just now';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(ts.toDate());
  } catch {
    return '—';
  }
}

export function DonateView({
  donations,
  supporters,
  standalone = false,
  onBackToAuth,
}: DonateViewProps) {
  const { user, loginWithGoogle } = useAuth();

  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig | null>(null);
  const [currency, setCurrency] = useState<DonationCurrency>('USD');
  const [cadence, setCadence] = useState<DonationCadence>('one_time');
  const [amount, setAmount] = useState<number>(25);
  const [customAmount, setCustomAmount] = useState<string>('25');
  const [cause, setCause] = useState<string>(CAUSES[0].name);
  const [selectedGateway, setSelectedGateway] = useState<'stripe' | 'razorpay'>('stripe');
  const [donorName, setDonorName] = useState('');
  const [donorEmail, setDonorEmail] = useState('');
  const [message, setMessage] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const [sandboxSession, setSandboxSession] = useState<SandboxCheckoutSession | null>(null);
  const [verifiedReceipt, setVerifiedReceipt] = useState<VerifiedPaymentReceipt | null>(null);
  const [receiptSaved, setReceiptSaved] = useState(false);

  useEffect(() => {
    if (user) {
      setDonorName((prev) => prev || user.displayName || '');
      setDonorEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  useEffect(() => {
    fetch('/api/payments/config')
      .then((res) => res.json())
      .then((data: PaymentGatewayConfig) => setGatewayConfig(data))
      .catch(() => {
        setGatewayConfig({
          stripeConfigured: false,
          razorpayConfigured: false,
          sandboxAvailable: true,
          mode: 'sandbox',
        });
      });
  }, []);

  // Verify returning Stripe Checkout Session automatically
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const stripeSessionId = params.get('stripe_session_id');
    const cancelled = params.get('payment') === 'cancelled';

    if (cancelled) {
      setStatusNotice('Payment checkout was cancelled before completion. No charge was made.');
      window.history.replaceState({}, '', `${window.location.pathname}?view=donate`);
      return;
    }

    if (stripeSessionId) {
      window.history.replaceState({}, '', `${window.location.pathname}?view=donate`);
      fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'stripe', sessionId: stripeSessionId }),
      })
        .then(async (res) => {
          const data = (await res.json()) as VerifiedPaymentReceipt & { error?: string };
          if (!res.ok) throw new Error(data.error || 'Could not verify Stripe session.');
          setVerifiedReceipt(data);
          if (user) {
            await saveVerifiedDonation(user.uid, data);
            setReceiptSaved(true);
          }
        })
        .catch((err) => {
          setFormError(err instanceof Error ? err.message : 'Unable to verify Stripe receipt.');
        });
    }
  }, [user]);

  const handleCurrencyChange = (nextCurrency: DonationCurrency) => {
    setCurrency(nextCurrency);
    const defaultPreset = CURRENCY_PRESETS[nextCurrency][1];
    setAmount(defaultPreset);
    setCustomAmount(String(defaultPreset));
    if (nextCurrency === 'INR') {
      setSelectedGateway('razorpay');
    }
  };

  const handlePresetClick = (value: number) => {
    setAmount(value);
    setCustomAmount(String(value));
  };

  const handleCustomAmountChange = (val: string) => {
    setCustomAmount(val);
    const parsed = Number(val);
    if (Number.isFinite(parsed) && parsed > 0) {
      setAmount(parsed);
    }
  };

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleProceedToPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setStatusNotice(null);

    const numericAmount = Number(customAmount);
    if (
      !Number.isFinite(numericAmount) ||
      numericAmount < BLUEPRINT_LIMITS.amountMin ||
      numericAmount > BLUEPRINT_LIMITS.amountMax
    ) {
      setFormError('Please enter a valid donation amount between 1 and 100,000.');
      return;
    }
    if (!donorName.trim()) {
      setFormError('Please enter your name for the donation receipt.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(donorEmail.trim())) {
      setFormError('Please provide a valid email address for the receipt.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/payments/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: numericAmount,
          currency,
          cadence,
          cause,
          donorName: donorName.trim(),
          donorEmail: donorEmail.trim(),
          gateway: selectedGateway,
          message: message.trim(),
          isAnonymous,
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        provider?: 'stripe' | 'razorpay' | 'sandbox';
        checkoutUrl?: string;
        orderId?: string;
        keyId?: string;
        amount?: number;
        currency?: DonationCurrency;
        intentId?: string;
        signature?: string;
        requestedGateway?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || 'Could not start payment checkout.');
      }

      // Live Stripe Checkout redirect
      if (payload.provider === 'stripe' && payload.checkoutUrl) {
        window.location.assign(payload.checkoutUrl);
        return;
      }

      // Live Razorpay Checkout modal
      if (payload.provider === 'razorpay' && payload.orderId && payload.keyId) {
        const loaded = await loadRazorpayScript();
        if (!loaded) {
          throw new Error('Unable to load Razorpay Checkout script. Please check network access.');
        }

        const RazorpayCtor = (
          window as unknown as {
            Razorpay: new (options: Record<string, unknown>) => { open: () => void };
          }
        ).Razorpay;

        const rzp = new RazorpayCtor({
          key: payload.keyId,
          amount: payload.amount,
          currency: payload.currency,
          name: 'QR Pass',
          description: `Donation — ${cause}`,
          order_id: payload.orderId,
          prefill: {
            name: donorName.trim(),
            email: donorEmail.trim(),
          },
          handler: async (rzpResponse: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            const verifyRes = await fetch('/api/payments/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                provider: 'razorpay',
                razorpayOrderId: rzpResponse.razorpay_order_id,
                razorpayPaymentId: rzpResponse.razorpay_payment_id,
                razorpaySignature: rzpResponse.razorpay_signature,
              }),
            });
            const verifyData = (await verifyRes.json()) as {
              error?: string;
              transactionId: string;
              receiptNumber: string;
              verifiedAt: string;
            };
            if (!verifyRes.ok) {
              setFormError(verifyData.error || 'Razorpay signature verification failed.');
              return;
            }
            const receipt: VerifiedPaymentReceipt = {
              verified: true,
              gateway: 'razorpay',
              transactionId: verifyData.transactionId,
              receiptNumber: verifyData.receiptNumber,
              amount: numericAmount,
              currency,
              cadence,
              cause,
              donorName: donorName.trim(),
              donorEmail: donorEmail.trim(),
              message: message.trim(),
              isAnonymous,
              verifiedAt: verifyData.verifiedAt,
            };
            setVerifiedReceipt(receipt);
            if (user) {
              await saveVerifiedDonation(user.uid, receipt);
              setReceiptSaved(true);
            }
          },
        });
        rzp.open();
        return;
      }

      // Server-signed Sandbox Checkout Modal
      if (payload.provider === 'sandbox' && payload.intentId && payload.signature) {
        setReceiptSaved(false);
        setVerifiedReceipt(null);
        setSandboxSession({
          intentId: payload.intentId,
          signature: payload.signature,
          amount: numericAmount,
          currency,
          requestedGateway: payload.requestedGateway || selectedGateway,
          donorName: donorName.trim(),
          donorEmail: donorEmail.trim(),
          cause,
          cadence,
        });
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to initiate payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSandboxPayment = async (paymentMethod: 'card' | 'upi') => {
    if (!sandboxSession) return;
    const verifyRes = await fetch('/api/payments/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'sandbox',
        intentId: sandboxSession.intentId,
        signature: sandboxSession.signature,
        paymentMethod,
      }),
    });

    const data = (await verifyRes.json()) as VerifiedPaymentReceipt & { error?: string };
    if (!verifyRes.ok) {
      throw new Error(data.error || 'Payment verification failed.');
    }

    setSandboxSession(null);
    setVerifiedReceipt(data);
    setMessage('');

    if (user) {
      await saveVerifiedDonation(user.uid, data);
      setReceiptSaved(true);
    }
  };

  const handleSignInToSaveReceipt = async () => {
    if (!verifiedReceipt) return;
    const signedInUser = await loginWithGoogle('signin');
    if (signedInUser) {
      await saveVerifiedDonation(signedInUser.uid, verifiedReceipt);
      setReceiptSaved(true);
    }
  };

  const presets = CURRENCY_PRESETS[currency];

  return (
    <div className={standalone ? 'min-h-screen bg-slate-50 flex flex-col' : ''}>
      {standalone && (
        <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
          <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
            <button
              type="button"
              onClick={onBackToAuth}
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to QR Pass Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => void loginWithGoogle('signin')}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              Sign In with Google
            </button>
          </div>
        </header>
      )}

      <div className={standalone ? 'max-w-7xl w-full mx-auto px-6 py-10 space-y-8' : 'space-y-8'}>
        {/* Main 2-Column Donation Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Payment Gateway Checkout Form */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-slate-200">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Community Support · Verified Payment Gateway
                </p>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
                  Support QR Pass Infrastructure
                </h1>
              </div>
              <div className="text-xs text-slate-500 font-medium">
                {gatewayConfig?.mode === 'live'
                  ? 'Live Gateway Connected'
                  : 'Gateway Test Mode Active'}
              </div>
            </div>

            {statusNotice && (
              <div className="mt-5 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {statusNotice}
              </div>
            )}

            <form onSubmit={handleProceedToPayment} className="mt-6 space-y-6">
              {/* Cadence + Currency Row */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setCadence('one_time')}
                    className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      cadence === 'one_time'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    One-Time
                  </button>
                  <button
                    type="button"
                    onClick={() => setCadence('monthly')}
                    className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      cadence === 'monthly'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Monthly
                  </button>
                </div>

                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {CURRENCIES.map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => handleCurrencyChange(cur)}
                      className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
                        currency === cur
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cur}
                    </button>
                  ))}
                </div>
              </div>

              {/* Preset Amount Grid + Custom Input */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Select Contribution Amount
                </label>
                <div className="grid grid-cols-4 gap-2.5 mb-3">
                  {presets.map((val) => {
                    const selected = Number(customAmount) === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => handlePresetClick(val)}
                        className={`h-11 text-sm font-mono font-semibold rounded-lg border transition-colors tabular-nums cursor-pointer ${
                          selected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-800 border-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {CURRENCY_SYMBOLS[currency]}
                        {val}
                      </button>
                    );
                  })}
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-slate-500">
                    {CURRENCY_SYMBOLS[currency]}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    step="any"
                    aria-label="Custom donation amount"
                    value={customAmount}
                    onChange={(e) => handleCustomAmountChange(e.target.value)}
                    className="w-full h-11 pl-8 pr-16 text-sm font-mono font-semibold border border-slate-300 rounded-lg bg-white text-slate-900 tabular-nums focus:outline-none focus:border-slate-900"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                    {currency}
                    {cadence === 'monthly' ? '/mo' : ''}
                  </span>
                </div>
              </div>

              {/* Designated Fund */}
              <div>
                <label htmlFor="cause-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Designate Fund
                </label>
                <select
                  id="cause-select"
                  value={cause}
                  onChange={(e) => setCause(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
                >
                  {CAUSES.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Payment Gateway Selection */}
              <div>
                <p className="text-xs font-medium text-slate-700 mb-2">Payment Gateway</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedGateway('stripe')}
                    className={`p-3.5 text-left rounded-lg border transition-colors cursor-pointer ${
                      selectedGateway === 'stripe'
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 bg-white hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-blue-700" />
                        Stripe Checkout
                      </span>
                      <span className="text-xs font-mono text-slate-500">
                        {gatewayConfig?.stripeConfigured ? 'Live' : 'Sandbox'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Global Visa, Mastercard, Apple Pay &amp; Google Pay
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedGateway('razorpay')}
                    className={`p-3.5 text-left rounded-lg border transition-colors cursor-pointer ${
                      selectedGateway === 'razorpay'
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 bg-white hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-blue-700" />
                        Razorpay Gateway
                      </span>
                      <span className="text-xs font-mono text-slate-500">
                        {gatewayConfig?.razorpayConfigured ? 'Live' : 'Sandbox'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      UPI, RuPay, domestic &amp; international cards
                    </p>
                  </button>
                </div>
              </div>

              {/* Donor Receipt Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="donor-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="donor-name"
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.displayNameMax}
                    value={donorName}
                    onChange={(e) => setDonorName(e.target.value)}
                    placeholder="Your name"
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="donor-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Receipt Email
                  </label>
                  <input
                    id="donor-email"
                    type="email"
                    required
                    maxLength={BLUEPRINT_LIMITS.emailMax}
                    value={donorEmail}
                    onChange={(e) => setDonorEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="donor-note" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Supporter Note (Optional)
                </label>
                <input
                  id="donor-note"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.messageMax}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share a short note with the QR Pass team..."
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <span>List my contribution anonymously on the public supporter wall</span>
              </label>

              {formError && (
                <div role="alert" className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {formError}
                </div>
              )}

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-12 px-5 flex items-center justify-center gap-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Initializing Payment Session...'
                      : `Donate ${formatCurrency(Number(customAmount) || amount, currency)}${
                          cadence === 'monthly' ? ' / month' : ''
                        } via ${selectedGateway === 'stripe' ? 'Stripe' : 'Razorpay'}`}
                  </span>
                </button>
                <p className="text-xs text-slate-500 mt-2.5 text-center">
                  Payment signatures are verified server-side before generating your QR receipt.
                </p>
              </div>
            </form>
          </section>

          {/* Right Column: Editorial Impact Card & Public Supporters Feed */}
          <aside className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="aspect-4/3 bg-slate-100 relative overflow-hidden">
                {!imgFailed ? (
                  <img
                    src={IMPACT_IMAGE_PATH}
                    alt="Community summit welcome hall with digital QR check-in passes"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-slate-100 to-slate-200 flex flex-col items-center justify-center p-6 text-center">
                    <HeartHandshake className="w-10 h-10 text-slate-500 mb-2" />
                    <p className="text-sm font-semibold text-slate-800">Community Access Funding</p>
                  </div>
                )}
              </div>
              <div className="p-6 space-y-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Where Your Contribution Goes
                </h2>
                <ul className="space-y-3 text-xs text-slate-600">
                  {CAUSES.map((item) => (
                    <li key={item.name} className="pb-3 border-b border-slate-100 last:border-none last:pb-0">
                      <p className="font-semibold text-slate-900">{item.name}</p>
                      <p className="mt-0.5 leading-relaxed">{item.detail}</p>
                    </li>
                  ))}
                </ul>
                {gatewayConfig?.mode === 'sandbox' && (
                  <div className="pt-2 border-t border-slate-200 text-xs text-slate-500 flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                    <span>
                      Running in verified Gateway Test Mode. Add{' '}
                      <span className="font-mono text-slate-700">STRIPE_SECRET_KEY</span> or{' '}
                      <span className="font-mono text-slate-700">RAZORPAY_KEY_ID</span> /{' '}
                      <span className="font-mono text-slate-700">RAZORPAY_KEY_SECRET</span> in
                      Settings &rarr; Secrets to switch automatically to live charges.
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Public Non-PII Supporter Wall */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">Recent Supporters</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verified contributions supporting QR Pass
                </p>
              </div>
              {supporters.length === 0 ? (
                <div className="p-6 text-xs text-slate-500">
                  Be the first verified supporter to appear on the QR Pass community wall.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {supporters.slice(0, 6).map((s) => (
                    <li key={s.id} className="px-6 py-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {s.displayName}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {s.cause}
                          {s.cadence === 'monthly' ? ' · Monthly' : ''}
                        </p>
                        {s.message && (
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                            &ldquo;{s.message}&rdquo;
                          </p>
                        )}
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                        {formatCurrency(s.amount, s.currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>

        {/* Private Donation Receipts Table (Visible when signed in) */}
        {user && (
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-slate-700" />
                <h2 className="text-sm font-semibold text-slate-900">Your Donation Receipts</h2>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {donations.length} {donations.length === 1 ? 'record' : 'records'}
              </span>
            </div>

            {donations.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Completed donations made while signed in will appear here with receipt references.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-5">Receipt No.</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Fund</th>
                      <th className="py-3 px-4">Gateway</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {donations.map((don) => (
                      <tr key={don.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {don.receiptNumber}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDate(don.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {don.cause}
                          {don.cadence === 'monthly' ? ' · Monthly' : ''}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 capitalize whitespace-nowrap">
                          {don.gateway}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-emerald-700 whitespace-nowrap">
                          Completed
                        </td>
                        <td className="py-3 px-5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatCurrency(don.amount, don.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>

      <PaymentCheckoutModal
        session={sandboxSession}
        receipt={verifiedReceipt}
        isSignedIn={Boolean(user)}
        receiptSavedToAccount={receiptSaved}
        onClose={() => {
          setSandboxSession(null);
          setVerifiedReceipt(null);
        }}
        onConfirmSandboxPayment={handleConfirmSandboxPayment}
        onSignInToSaveReceipt={handleSignInToSaveReceipt}
      />
    </div>
  );
}
