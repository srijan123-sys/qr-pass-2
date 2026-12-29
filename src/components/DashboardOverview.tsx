import React, { useState } from 'react';
import {
  ArrowRight,
  Database,
  HeartHandshake,
  Plus,
  QrCode,
  ScanLine,
} from 'lucide-react';
import { formatCurrency } from '../lib/validation';
import type { ActiveRoute, DonationRecord, QrPass, ScanLog } from '../types';

interface DashboardOverviewProps {
  passes: QrPass[];
  scanLogs: ScanLog[];
  donations: DonationRecord[];
  loading: boolean;
  onCreatePass: () => void;
  onInspectPass: (pass: QrPass) => void;
  onNavigate: (route: ActiveRoute) => void;
  onSeedSamples: () => Promise<void>;
}

const STATUS_STYLE: Record<QrPass['status'], { label: string; cls: string }> = {
  active: { label: 'Active', cls: 'text-emerald-700' },
  checked_in: { label: 'Checked In', cls: 'text-blue-700' },
  expired: { label: 'Expired', cls: 'text-amber-700' },
  revoked: { label: 'Revoked', cls: 'text-rose-700' },
};

const ACTION_STYLE: Record<ScanLog['action'], { label: string; cls: string }> = {
  check_in: { label: 'Check In', cls: 'text-emerald-700' },
  check_out: { label: 'Check Out', cls: 'text-slate-700' },
  verified: { label: 'Verified', cls: 'text-blue-700' },
  denied: { label: 'Denied', cls: 'text-rose-700' },
};

function formatTime(ts: ScanLog['scannedAt']): string {
  if (!ts) return 'Just now';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(ts.toDate());
  } catch {
    return '—';
  }
}

export function DashboardOverview({
  passes,
  scanLogs,
  donations,
  loading,
  onCreatePass,
  onInspectPass,
  onNavigate,
  onSeedSamples,
}: DashboardOverviewProps) {
  const [seeding, setSeeding] = useState(false);

  const activeCount = passes.filter((p) => p.status === 'active').length;
  const checkedInCount = passes.filter((p) => p.status === 'checked_in').length;
  const totalScans = scanLogs.length;

  const primaryCurrency = donations[0]?.currency || 'USD';
  const totalDonatedPrimary = donations
    .filter((d) => d.currency === primaryCurrency)
    .reduce((sum, d) => sum + d.amount, 0);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedSamples();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* KPI Metric Strip — Single-elevation bordered cells, strict tabular figures */}
      <section aria-label="Workspace summary metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Total QR Passes</p>
            <p className="mt-2 text-3xl font-bold font-mono text-slate-900 tabular-nums">
              {loading ? '—' : passes.length}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
              {activeCount} ready for check-in
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Currently Checked In</p>
            <p className="mt-2 text-3xl font-bold font-mono text-blue-700 tabular-nums">
              {loading ? '—' : checkedInCount}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">Active on-site holders</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Checkpoint Scans</p>
            <p className="mt-2 text-3xl font-bold font-mono text-slate-900 tabular-nums">
              {loading ? '—' : totalScans}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">Verified &amp; logged entries</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Your Contributions</p>
            <p className="mt-2 text-3xl font-bold font-mono text-slate-900 tabular-nums">
              {loading ? '—' : formatCurrency(totalDonatedPrimary, primaryCurrency)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
              {donations.length} verified {donations.length === 1 ? 'receipt' : 'receipts'}
            </p>
          </div>
        </div>
      </section>

      {/* Quick Action Bar */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={onCreatePass}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-400 transition-colors cursor-pointer flex items-start justify-between gap-4"
        >
          <div>
            <p className="text-sm font-semibold text-slate-900">Issue New QR Pass</p>
            <p className="text-xs text-slate-500 mt-1">
              Create a visitor, event, VIP, or staff pass with a downloadable QR badge.
            </p>
          </div>
          <Plus className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('scanner')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-400 transition-colors cursor-pointer flex items-start justify-between gap-4"
        >
          <div>
            <p className="text-sm font-semibold text-slate-900">Open Checkpoint Scanner</p>
            <p className="text-xs text-slate-500 mt-1">
              Verify passes via camera scan or pass code lookup and log gate entry.
            </p>
          </div>
          <ScanLine className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('donate')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-400 transition-colors cursor-pointer flex items-start justify-between gap-4"
        >
          <div>
            <p className="text-sm font-semibold text-slate-900">Support via Donation Gateway</p>
            <p className="text-xs text-slate-500 mt-1">
              Fund hosting and community events using Stripe or Razorpay checkout.
            </p>
          </div>
          <HeartHandshake className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
        </button>
      </section>

      {/* Main Content Split: Recent Passes & Recent Checkpoint Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Recent Passes Table */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Recent QR Passes</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any row to open the scannable QR card and quick check-in actions.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('passes')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap cursor-pointer"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((row) => (
                <div key={row} className="h-10 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : passes.length === 0 ? (
            <div className="p-10 text-center">
              <QrCode className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <h3 className="text-sm font-semibold text-slate-900">No QR passes issued yet</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Create your first access pass or load four sample passes to explore QR scanning and
                check-in logging right away.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onCreatePass}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Issue First Pass</span>
                </button>
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeed}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>{seeding ? 'Loading Samples...' : 'Load Sample Passes'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-6">Pass Code</th>
                    <th className="py-2.5 px-4">Holder</th>
                    <th className="py-2.5 px-4">Zone</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-6 text-right">Scans</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {passes.slice(0, 6).map((pass) => {
                    const st = STATUS_STYLE[pass.status];
                    return (
                      <tr
                        key={pass.id}
                        onClick={() => onInspectPass(pass)}
                        className="hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-6 font-mono text-xs font-medium text-slate-900 whitespace-nowrap tabular-nums">
                          {pass.passCode}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{pass.holderName}</div>
                          <div className="text-xs text-slate-500">
                            {pass.passType}
                            {pass.organization ? ` · ${pass.organization}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {pass.accessZone}
                        </td>
                        <td className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${st.cls}`}>
                          {st.label}
                        </td>
                        <td className="py-3 px-6 text-right font-mono text-xs text-slate-700 tabular-nums">
                          {pass.checkInCount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Checkpoint Scans */}
        <section className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Recent Checkpoint Logs</h2>
              <p className="text-xs text-slate-500 mt-0.5">Live entry &amp; exit audit feed</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('logs')}
              className="text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap cursor-pointer"
            >
              Full log
            </button>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((row) => (
                <div key={row} className="h-12 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : scanLogs.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-800">No scans recorded yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Verify a pass in the QR Scanner to record your first audit entry.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {scanLogs.slice(0, 6).map((log) => {
                const act = ACTION_STYLE[log.action];
                return (
                  <li key={log.id} className="px-6 py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {log.holderName}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        <span className="font-mono tabular-nums">{log.passCode}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{log.gate}</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`text-xs font-semibold ${act.cls}`}>{act.label}</p>
                      <p className="text-xs font-mono text-slate-400 mt-0.5 tabular-nums">
                        {formatTime(log.scannedAt)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
