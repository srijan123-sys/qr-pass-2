import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Plus,
  QrCode,
  Search,
  ShieldOff,
  Trash2,
} from 'lucide-react';
import { PASS_TYPES } from '../lib/validation';
import type { PassStatus, PassType, QrPass } from '../types';

interface PassesViewProps {
  passes: QrPass[];
  loading: boolean;
  onCreatePass: () => void;
  onEditPass: (pass: QrPass) => void;
  onInspectPass: (pass: QrPass) => void;
  onQuickCheckIn: (pass: QrPass) => Promise<void>;
  onRevokePass: (pass: QrPass) => Promise<void>;
  onDeletePass: (pass: QrPass) => Promise<void>;
}

const STATUS_TABS: { key: 'all' | PassStatus; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'checked_in', label: 'Checked In' },
  { key: 'expired', label: 'Expired' },
  { key: 'revoked', label: 'Revoked' },
];

const STATUS_LABEL: Record<PassStatus, { text: string; cls: string }> = {
  active: { text: 'Active', cls: 'text-emerald-700' },
  checked_in: { text: 'Checked In', cls: 'text-blue-700' },
  expired: { text: 'Expired', cls: 'text-amber-700' },
  revoked: { text: 'Revoked', cls: 'text-rose-700' },
};

export function PassesView({
  passes,
  loading,
  onCreatePass,
  onEditPass,
  onInspectPass,
  onQuickCheckIn,
  onRevokePass,
  onDeletePass,
}: PassesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PassStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | PassType>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredPasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return passes.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (typeFilter !== 'all' && p.passType !== typeFilter) return false;
      if (!q) return true;
      return (
        p.passCode.toLowerCase().includes(q) ||
        p.holderName.toLowerCase().includes(q) ||
        p.holderEmail.toLowerCase().includes(q) ||
        p.organization.toLowerCase().includes(q) ||
        p.accessZone.toLowerCase().includes(q)
      );
    });
  }, [passes, searchQuery, statusFilter, typeFilter]);

  const handleRowAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
      setConfirmDeleteId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code, holder, organization, zone..."
              className="w-full h-9 pl-9 pr-3 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
            />
          </div>

          <select
            aria-label="Filter by pass category"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | PassType)}
            className="h-9 px-3 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-slate-900"
          >
            <option value="all">All Categories</option>
            {PASS_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        {/* Interactive Segmented Status Filter */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Passes Data Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-11 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filteredPasses.length === 0 ? (
          <div className="p-12 text-center">
            <QrCode className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-900">
              {passes.length === 0 ? 'No passes in your registry' : 'No passes match your filters'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {passes.length === 0
                ? 'Issue your first QR access pass to generate a scannable credential.'
                : 'Try adjusting your search keywords or status filter.'}
            </p>
            {passes.length === 0 && (
              <button
                type="button"
                onClick={onCreatePass}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Issue New Pass</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Pass Code</th>
                  <th className="py-3 px-4">Holder &amp; Contact</th>
                  <th className="py-3 px-4">Category · Zone</th>
                  <th className="py-3 px-4">Valid Until</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Scans</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredPasses.map((pass) => {
                  const st = STATUS_LABEL[pass.status];
                  const isTerminal = pass.status === 'revoked' || pass.status === 'expired';
                  const isBusy = busyId === pass.id;

                  return (
                    <tr key={pass.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                        {pass.passCode}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{pass.holderName}</div>
                        <div className="text-xs text-slate-500">
                          {pass.organization || 'Independent'}
                          {pass.holderEmail ? ` · ${pass.holderEmail}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <span className="font-medium text-slate-800">{pass.passType}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{pass.accessZone}</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {pass.validUntil}
                      </td>
                      <td className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${st.cls}`}>
                        {st.text}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {pass.checkInCount}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onInspectPass(pass)}
                            title="View QR Code"
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>

                          {!isTerminal && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRowAction(pass.id, () => onQuickCheckIn(pass))}
                                title={
                                  pass.status === 'checked_in'
                                    ? 'Check Out Pass'
                                    : 'Check In Pass'
                                }
                                className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors disabled:opacity-40 cursor-pointer"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditPass(pass)}
                                title="Edit Pass Details"
                                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRowAction(pass.id, () => onRevokePass(pass))}
                                title="Revoke Pass"
                                className="p-1.5 text-amber-700 hover:bg-amber-50 rounded-md transition-colors disabled:opacity-40 cursor-pointer"
                              >
                                <ShieldOff className="w-4 h-4" />
                              </button>
                            </>
                          )}

                          {confirmDeleteId === pass.id ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRowAction(pass.id, () => onDeletePass(pass))}
                              className="px-2 py-1 text-xs font-semibold text-white bg-rose-700 rounded hover:bg-rose-800 transition-colors cursor-pointer"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(pass.id)}
                              title="Delete Pass"
                              className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
