import React, { useEffect, useState } from 'react';
import {
  ClipboardList,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  QrCode,
  ScanLine,
  Ticket,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { DashboardOverview } from './components/DashboardOverview';
import { DonateView } from './components/DonateView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PassesView } from './components/PassesView';
import { PassFormModal } from './components/PassFormModal';
import { PassQrModal } from './components/PassQrModal';
import { ScanLogsView } from './components/ScanLogsView';
import { ScannerView } from './components/ScannerView';
import { AuthProvider, useAuth } from './context/AuthContext';
import {
  createQrPass,
  deleteQrPass,
  recordPassScan,
  seedSamplePasses,
  subscribeScanLogs,
  subscribeSupporters,
  subscribeUserDonations,
  subscribeUserPasses,
  transitionPassStatus,
  updateQrPassDetails,
} from './services/firestoreService';
import type { CreatePassInput } from './services/firestoreService';
import type {
  ActiveRoute,
  DonationRecord,
  QrPass,
  ScanAction,
  ScanLog,
  SupporterEntry,
} from './types';

function resolveInitialRoute(): ActiveRoute {
  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get('view');
  const pathname = window.location.pathname.toLowerCase();
  if (viewParam === 'donate' || pathname.includes('/donate')) return 'donate';
  if (viewParam === 'passes' || pathname.includes('/passes')) return 'passes';
  if (viewParam === 'scanner' || pathname.includes('/scanner')) return 'scanner';
  if (viewParam === 'logs' || pathname.includes('/logs')) return 'logs';
  return 'dashboard';
}

const NAV_ITEMS: { key: ActiveRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'passes', label: 'QR Passes', icon: Ticket },
  { key: 'scanner', label: 'QR Scanner', icon: ScanLine },
  { key: 'logs', label: 'Check-In Logs', icon: ClipboardList },
  { key: 'donate', label: 'Donate', icon: HeartHandshake },
];

const ROUTE_TITLES: Record<ActiveRoute, string> = {
  dashboard: 'Dashboard',
  passes: 'QR Passes',
  scanner: 'QR Scanner',
  logs: 'Check-In Logs',
  donate: 'Support & Donate',
};

function WorkspaceShell() {
  const { user, profile, authReady, logout } = useAuth();
  const [activeRoute, setActiveRoute] = useState<ActiveRoute>(resolveInitialRoute);
  const [publicDonateOpen, setPublicDonateOpen] = useState<boolean>(
    () => resolveInitialRoute() === 'donate'
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [passes, setPasses] = useState<QrPass[]>([]);
  const [scanLogs, setScanLogs] = useState<ScanLog[]>([]);
  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [supporters, setSupporters] = useState<SupporterEntry[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [passModalOpen, setPassModalOpen] = useState(false);
  const [editingPass, setEditingPass] = useState<QrPass | null>(null);
  const [inspectingPassId, setInspectingPassId] = useState<string | null>(null);

  const inspectingPass = passes.find((p) => p.id === inspectingPassId) || null;

  // Public non-PII supporter feed subscription
  useEffect(() => {
    const unsubSupporters = subscribeSupporters((items) => setSupporters(items));
    return unsubSupporters;
  }, []);

  // Authenticated user-scoped real-time subscriptions
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) {
      setPasses([]);
      setScanLogs([]);
      setDonations([]);
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    let loadedPasses = false;
    const unsubPasses = subscribeUserPasses(uid, (items) => {
      setPasses(items);
      if (!loadedPasses) {
        loadedPasses = true;
        setDataLoading(false);
      }
    });
    const unsubLogs = subscribeScanLogs(uid, (items) => setScanLogs(items));
    const unsubDonations = subscribeUserDonations(uid, (items) => setDonations(items));

    return () => {
      unsubPasses();
      unsubLogs();
      unsubDonations();
    };
  }, [authReady, uid]);

  const navigateTo = (route: ActiveRoute) => {
    setActiveRoute(route);
    setMobileNavOpen(false);
    const nextUrl = route === 'dashboard' ? '/dashboard' : `/?view=${route}`;
    try {
      window.history.replaceState({}, '', nextUrl);
    } catch {
      // Ignore history restrictions in embedded frames
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <QrCode className="w-5 h-5 text-slate-900" />
          <span>Loading QR Pass workspace...</span>
        </div>
      </div>
    );
  }

  // Signed-out views: either public Donation Page or Google Sign-In/Sign-Up AuthScreen
  if (!user) {
    if (publicDonateOpen) {
      return (
        <DonateView
          donations={[]}
          supporters={supporters}
          standalone
          onBackToAuth={() => {
            setPublicDonateOpen(false);
            try {
              window.history.replaceState({}, '', '/');
            } catch {
              // Ignore
            }
          }}
        />
      );
    }
    return (
      <AuthScreen
        onOpenDonate={() => {
          setPublicDonateOpen(true);
          try {
            window.history.replaceState({}, '', '/?view=donate');
          } catch {
            // Ignore
          }
        }}
      />
    );
  }

  const handleSavePass = async (input: CreatePassInput) => {
    if (editingPass) {
      await updateQrPassDetails(editingPass.id, input);
    } else {
      const newId = await createQrPass(user.uid, input);
      setInspectingPassId(newId);
    }
    setEditingPass(null);
  };

  const handleQuickCheckIn = async (pass: QrPass) => {
    const action: ScanAction = pass.status === 'checked_in' ? 'check_out' : 'check_in';
    await recordPassScan({
      pass,
      ownerId: user.uid,
      operatorEmail: user.email || 'operator@qrpass.app',
      gate: pass.accessZone || 'Main Entrance',
      action,
    });
  };

  const handleRecordScan = async (pass: QrPass, gate: string, action: ScanAction) => {
    await recordPassScan({
      pass,
      ownerId: user.uid,
      operatorEmail: user.email || 'operator@qrpass.app',
      gate,
      action,
    });
  };

  const handleRevokePass = async (pass: QrPass) => {
    await transitionPassStatus(pass.id, 'revoked');
  };

  const handleDeletePass = async (pass: QrPass) => {
    await deleteQrPass(pass.id);
    if (inspectingPassId === pass.id) {
      setInspectingPassId(null);
    }
  };

  const displayName = profile?.displayName || user.displayName || 'Organizer';
  const avatarInitial = displayName.charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Left Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-6 border-b border-slate-200 flex items-center gap-2.5">
          <QrCode className="w-5 h-5 text-slate-900 shrink-0" />
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            QR Pass
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigateTo(item.key)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Signed-in Google Profile Footer */}
        <div className="p-4 border-t border-slate-200">
          <div className="flex items-center gap-3 mb-3">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-slate-900 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {avatarInitial}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{displayName}</p>
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="h-14 px-5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-base font-bold text-slate-900 flex items-center gap-2">
                <QrCode className="w-4 h-4" />
                QR Pass
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeRoute === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigateTo(item.key)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg cursor-pointer ${
                      isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-900 truncate">{displayName}</p>
              <p className="text-xs text-slate-500 truncate mb-3">{user.email}</p>
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <header className="h-14 lg:h-16 bg-white border-b border-slate-200 sticky top-0 z-20 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">Workspace</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {ROUTE_TITLES[activeRoute]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeRoute !== 'donate' ? (
              <button
                type="button"
                onClick={() => {
                  setEditingPass(null);
                  setPassModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>New QR Pass</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigateTo('dashboard')}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Back to Dashboard
              </button>
            )}
          </div>
        </header>

        {/* Active Viewport */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {activeRoute === 'dashboard' && (
            <DashboardOverview
              passes={passes}
              scanLogs={scanLogs}
              donations={donations}
              loading={dataLoading}
              onCreatePass={() => {
                setEditingPass(null);
                setPassModalOpen(true);
              }}
              onInspectPass={(p) => setInspectingPassId(p.id)}
              onNavigate={navigateTo}
              onSeedSamples={() => seedSamplePasses(user.uid)}
            />
          )}

          {activeRoute === 'passes' && (
            <PassesView
              passes={passes}
              loading={dataLoading}
              onCreatePass={() => {
                setEditingPass(null);
                setPassModalOpen(true);
              }}
              onEditPass={(p) => {
                setEditingPass(p);
                setPassModalOpen(true);
              }}
              onInspectPass={(p) => setInspectingPassId(p.id)}
              onQuickCheckIn={handleQuickCheckIn}
              onRevokePass={handleRevokePass}
              onDeletePass={handleDeletePass}
            />
          )}

          {activeRoute === 'scanner' && (
            <ScannerView passes={passes} onRecordScan={handleRecordScan} />
          )}

          {activeRoute === 'logs' && (
            <ScanLogsView logs={scanLogs} loading={dataLoading} />
          )}

          {activeRoute === 'donate' && (
            <DonateView donations={donations} supporters={supporters} />
          )}
        </main>
      </div>

      {/* Modals */}
      <PassFormModal
        open={passModalOpen}
        editingPass={editingPass}
        onClose={() => {
          setPassModalOpen(false);
          setEditingPass(null);
        }}
        onSubmit={handleSavePass}
      />

      <PassQrModal
        pass={inspectingPass}
        onClose={() => setInspectingPassId(null)}
        onQuickCheckIn={handleQuickCheckIn}
        onRevoke={handleRevokePass}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <WorkspaceShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
