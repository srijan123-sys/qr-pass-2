import React, { useState } from 'react';
import { ArrowRight, HeartHandshake, QrCode, ShieldCheck, ScanLine } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AuthScreenProps {
  onOpenDonate: () => void;
}

const HERO_IMAGE_PATH = '/src/assets/images/hero_checkin_lounge_1798565819530.jpg';

export function AuthScreen({ onOpenDonate }: AuthScreenProps) {
  const { loginWithGoogle, isSigningIn, authError, clearAuthError } = useAuth();
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [imgFailed, setImgFailed] = useState(false);

  const handleGoogleAction = async () => {
    clearAuthError();
    await loginWithGoogle(authTab);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 flex items-center gap-2.5"
          >
            <QrCode className="w-5 h-5 text-slate-900" />
            <span>QR Pass</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#capabilities" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#verification" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Verification
            </a>
            <button
              type="button"
              onClick={onOpenDonate}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Donate
            </button>
            <a href="#security" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleGoogleAction}
              disabled={isSigningIn}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
            >
              {isSigningIn ? 'Connecting...' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Hero + Google Auth Panel */}
      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-6 py-12 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          {/* Left Column: Auth Card & Value Proposition */}
          <div className="lg:col-span-6 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-8 lg:p-10">
            <div>
              <p className="text-xs font-medium text-slate-500 mb-3">
                QR Pass Management System · Access &amp; Checkpoint Dashboard
              </p>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight mb-4">
                Issue, verify, and audit QR access passes from one desk.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed mb-8">
                Manage visitor, event, campus, and staff credentials with instant QR code
                generation, live gate check-ins, and verified community donations.
              </p>

              {/* Segmented Sign In / Sign Up Switcher */}
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signin');
                    clearAuthError();
                  }}
                  className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    authTab === 'signin'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signup');
                    clearAuthError();
                  }}
                  className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    authTab === 'signup'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <div className="space-y-4">
                <button
                  type="button"
                  onClick={handleGoogleAction}
                  disabled={isSigningIn}
                  className="w-full h-12 px-5 flex items-center justify-center gap-3 bg-slate-900 text-white text-sm font-semibold rounded-lg hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <GoogleIcon />
                  <span>
                    {isSigningIn
                      ? 'Authenticating with Google...'
                      : authTab === 'signin'
                      ? 'Sign in with Google'
                      : 'Sign up with Google'}
                  </span>
                  <ArrowRight className="w-4 h-4 ml-1" />
                </button>

                <p className="text-xs text-slate-500 leading-relaxed">
                  {authTab === 'signin'
                    ? 'Returning organizers sign in immediately with their verified Google account to open /dashboard.'
                    : 'New organizers automatically receive a private QR Pass workspace and profile upon Google sign-up.'}
                </p>

                {authError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-800"
                  >
                    {authError}
                  </div>
                )}
              </div>
            </div>

            {/* Direct Donation Entry without requiring login */}
            <div className="mt-10 pt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Supporting the QR Pass project?
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Contribute securely via Stripe or Razorpay on the donation portal.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenDonate}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <HeartHandshake className="w-4 h-4 text-blue-700" />
                <span>Open Donation Page</span>
              </button>
            </div>
          </div>

          {/* Right Column: Editorial Architectural Visual */}
          <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 min-h-[340px]">
            {!imgFailed ? (
              <img
                src={HERO_IMAGE_PATH}
                alt="Minimalist architectural conference and campus lobby with a digital QR check-in kiosk"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full min-h-[340px] bg-gradient-to-br from-slate-100 to-slate-200 flex flex-col items-center justify-center p-8 text-center">
                <QrCode className="w-12 h-12 text-slate-500 mb-3" />
                <p className="text-sm font-semibold text-slate-800">QR Pass Access Desk</p>
                <p className="text-xs text-slate-500 mt-1">Modern gate check-in &amp; credential control</p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent p-6 text-white">
              <p className="text-xs font-medium text-slate-200">
                Built for Campus Gates · Conferences · Visitor Desks
              </p>
              <p className="text-base font-semibold mt-1">
                Real-time QR issuance, camera checkpoint verification, and immutable audit trails.
              </p>
            </div>
          </div>
        </div>

        {/* 3-Column Capabilities Strip */}
        <section
          id="capabilities"
          className="mt-14 pt-10 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-8"
        >
          <div id="verification">
            <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-base mb-2">
              <ScanLine className="w-4 h-4 text-blue-700" />
              <h2>Instant QR Check-In</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Generate downloadable PNG QR codes for every visitor, event guest, or staff member
              and verify them via live camera scan or code lookup.
            </p>
          </div>

          <div id="security">
            <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-base mb-2">
              <ShieldCheck className="w-4 h-4 text-blue-700" />
              <h2>Verified Google Accounts</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Firebase Google Sign-Up and Sign-In isolate each organizer&apos;s pass registry,
              holder contact details, and immutable checkpoint audit logs.
            </p>
          </div>

          <div>
            <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-base mb-2">
              <HeartHandshake className="w-4 h-4 text-blue-700" />
              <h2>Donation Payment Gateway</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Accept one-time or monthly donations in USD, INR, EUR, or GBP with server-verified
              Stripe Checkout, Razorpay orders, and instant QR receipts.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-5">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>QR Pass Management System</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onOpenDonate}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Support &amp; Donate
            </button>
            <span>Google Sign-In Enabled</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5.04c1.64 0 3.12.56 4.28 1.67l3.2-3.2C17.54 1.71 15.01.72 12 .72 7.31.72 3.26 3.41 1.29 7.32l3.73 2.89C5.9 7.21 8.71 5.04 12 5.04z"
      />
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.72 2.89c2.18-2.01 3.7-4.96 3.7-8.71z"
      />
      <path
        fill="#FBBC05"
        d="M5.02 14.79A7.14 7.14 0 0 1 4.64 12c0-.97.17-1.91.38-2.79L1.29 6.32A11.97 11.97 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.73-2.59z"
      />
      <path
        fill="#34A853"
        d="M12 23.28c3.24 0 5.96-1.07 7.95-2.91l-3.72-2.89c-1.07.72-2.45 1.15-4.23 1.15-3.29 0-6.1-2.17-7.11-5.17l-3.73 2.89C3.26 20.59 7.31 23.28 12 23.28z"
      />
    </svg>
  );
}
