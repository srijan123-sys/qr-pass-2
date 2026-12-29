import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { ScanAction, ScanLog } from '../types';

interface ScanLogsViewProps {
  logs: ScanLog[];
  loading: boolean;
}

const ACTION_META: Record<ScanAction, { label: string; cls: string }> = {
  check_in: { label: 'Check In', cls: 'text-emerald-700' },
  check_out: { label: 'Check Out', cls: 'text-slate-700' },
  verified: { label: 'Verified', cls: 'text-blue-700' },
  denied: { label: 'Denied', cls: 'text-rose-700' },
};

function formatTimestamp(ts: ScanLog['scannedAt']): string {
  if (!ts) return 'Pending...';
  try {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(ts.toDate());
  } catch {
    return '—';
  }
}

export function ScanLogsView({ logs, loading }: ScanLogsViewProps) {
  const [query, setQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<'all' | ScanAction>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((log) => {
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (!q) return true;
      return (
        log.passCode.toLowerCase().includes(q) ||
        log.holderName.toLowerCase().includes(q) ||
        log.gate.toLowerCase().includes(q) ||
        log.verifiedByEmail.toLowerCase().includes(q)
      );
    });
  }, [logs, query, actionFilter]);

  const handleExportCsv = () => {
    const headers = ['Timestamp', 'Pass Code', 'Holder Name', 'Action', 'Gate', 'Verified By'];
    const rows = filtered.map((l) => [
      formatTimestamp(l.scannedAt),
      l.passCode,
      l.holderName,
      l.action,
      l.gate,
      l.verifiedByEmail,
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `qr-pass-scan-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search code, holder, gate, operator..."
              className="w-full h-9 pl-9 pr-3 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'check_in', 'check_out', 'denied'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setActionFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  actionFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {key === 'all' ? 'All' : ACTION_META[key].label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={filtered.length === 0}
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-40 whitespace-nowrap cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download CSV</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="text-sm font-semibold text-slate-900">No scan events logged</h3>
            <p className="text-xs text-slate-500 mt-1">
              Checkpoint check-ins, check-outs, and denied scans will appear here in real time.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Timestamp</th>
                  <th className="py-3 px-4">Pass Code</th>
                  <th className="py-3 px-4">Holder</th>
                  <th className="py-3 px-4">Outcome</th>
                  <th className="py-3 px-4">Gate</th>
                  <th className="py-3 px-5">Verified By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((log) => {
                  const meta = ACTION_META[log.action];
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {formatTimestamp(log.scannedAt)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                        {log.passCode}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {log.holderName}
                      </td>
                      <td className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${meta.cls}`}>
                        {meta.label}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {log.gate}
                      </td>
                      <td className="py-3 px-5 text-xs text-slate-500 whitespace-nowrap">
                        {log.verifiedByEmail}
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
