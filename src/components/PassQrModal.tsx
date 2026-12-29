import React, { useRef, useState } from 'react';
import { Check, Copy, Download, Printer, ShieldOff, X } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import type { QrPass } from '../types';

interface PassQrModalProps {
  pass: QrPass | null;
  onClose: () => void;
  onQuickCheckIn: (pass: QrPass) => Promise<void>;
  onRevoke: (pass: QrPass) => Promise<void>;
}

const STATUS_LABELS: Record<QrPass['status'], { label: string; colorClass: string }> = {
  active: { label: 'Active', colorClass: 'text-emerald-700' },
  checked_in: { label: 'Checked In', colorClass: 'text-blue-700' },
  expired: { label: 'Expired', colorClass: 'text-amber-700' },
  revoked: { label: 'Revoked', colorClass: 'text-rose-700' },
};

export function PassQrModal({
  pass,
  onClose,
  onQuickCheckIn,
  onRevoke,
}: PassQrModalProps) {
  const qrContainerRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  if (!pass) return null;

  const qrPayload = JSON.stringify({
    code: pass.passCode,
    holder: pass.holderName,
    type: pass.passType,
    zone: pass.accessZone,
    validUntil: pass.validUntil,
  });

  const statusMeta = STATUS_LABELS[pass.status];
  const isTerminal = pass.status === 'revoked' || pass.status === 'expired';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(pass.passCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in some embedded contexts
    }
  };

  const handleDownloadPng = () => {
    const canvas = qrContainerRef.current?.querySelector('canvas');
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${pass.passCode}-${pass.holderName.replace(/\s+/g, '_').toLowerCase()}.png`;
    link.click();
  };

  const handlePrint = () => {
    window.print();
  };

  const runAction = async (actionKey: string, fn: () => Promise<void>) => {
    setBusyAction(actionKey);
    try {
      await fn();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="qr-modal-title" className="text-base font-semibold text-slate-900">
              Digital Access Pass
            </h2>
            <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
              {pass.passCode}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pass preview"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          {/* QR Canvas Showcase */}
          <div className="flex flex-col items-center py-6 bg-slate-50 border border-slate-200 rounded-lg mb-6">
            <div ref={qrContainerRef} className="bg-white p-3.5 rounded-lg border border-slate-200">
              <QRCodeCanvas
                value={qrPayload}
                size={196}
                level="H"
                includeMargin={false}
                bgColor="#ffffff"
                fgColor="#0f172a"
              />
            </div>
            <div className="mt-4 text-center">
              <p className="text-base font-semibold text-slate-900">{pass.holderName}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {pass.passType}
                <span aria-hidden="true"> · </span>
                {pass.accessZone}
                {pass.organization ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    {pass.organization}
                  </>
                ) : null}
              </p>
            </div>
          </div>

          {/* Structured Key-Value Metadata */}
          <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm pb-5 border-b border-slate-200">
            <div>
              <dt className="text-xs text-slate-500">Status</dt>
              <dd className={`font-semibold mt-0.5 ${statusMeta.colorClass}`}>
                {statusMeta.label}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Valid Until</dt>
              <dd className="font-mono text-slate-900 mt-0.5 tabular-nums">{pass.validUntil}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Check-Ins Logged</dt>
              <dd className="font-mono text-slate-900 mt-0.5 tabular-nums">{pass.checkInCount}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Email</dt>
              <dd className="text-slate-700 mt-0.5 truncate" title={pass.holderEmail || 'None'}>
                {pass.holderEmail || 'Not provided'}
              </dd>
            </div>
          </dl>

          {pass.notes && (
            <p className="text-xs text-slate-600 mt-4 leading-relaxed">
              <span className="font-semibold text-slate-800">Notes: </span>
              {pass.notes}
            </p>
          )}

          {/* Export / Copy Toolbar */}
          <div className="mt-5 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Code'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PNG</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>

          {/* Live Status Operations */}
          {!isTerminal && (
            <div className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => runAction('revoke', () => onRevoke(pass))}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <ShieldOff className="w-3.5 h-3.5" />
                <span>{busyAction === 'revoke' ? 'Revoking...' : 'Revoke Pass'}</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => runAction('checkin', () => onQuickCheckIn(pass))}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'checkin'
                  ? 'Recording...'
                  : pass.status === 'checked_in'
                  ? 'Record Check-Out'
                  : 'Record Check-In'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
