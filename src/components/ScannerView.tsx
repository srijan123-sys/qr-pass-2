import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  ScanLine,
  ShieldAlert,
} from 'lucide-react';
import type { QrPass, ScanAction } from '../types';

interface ScannerViewProps {
  passes: QrPass[];
  onRecordScan: (pass: QrPass, gate: string, action: ScanAction) => Promise<void>;
}

interface ScanResultBanner {
  type: 'success' | 'warning' | 'error';
  headline: string;
  detail: string;
  pass?: QrPass;
}

const GATES = ['Main Entrance', 'Gate A', 'VIP Lounge', 'Auditorium Desk', 'Campus North Gate'];

export function ScannerView({ passes, onRecordScan }: ScannerViewProps) {
  const [manualCode, setManualCode] = useState('');
  const [selectedGate, setSelectedGate] = useState(GATES[0]);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResultBanner | null>(null);
  const [processing, setProcessing] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const lastScannedCodeRef = useRef<string>('');

  const stopCamera = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const extractPassCode = (rawInput: string): string => {
    const trimmed = rawInput.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as { code?: string };
        if (parsed.code) return parsed.code.trim().toUpperCase();
      } catch {
        // Fall back to regex extraction
      }
    }
    const match = trimmed.toUpperCase().match(/QRP-[A-Z0-9]{6,12}/);
    return match ? match[0] : trimmed.toUpperCase();
  };

  const verifyCode = async (rawValue: string) => {
    const code = extractPassCode(rawValue);
    if (!code) return;

    setProcessing(true);
    try {
      const matched = passes.find((p) => p.passCode.toUpperCase() === code);
      if (!matched) {
        setResult({
          type: 'error',
          headline: 'Pass not found',
          detail: `No pass with code ${code} exists in your registry.`,
        });
        return;
      }

      const today = new Date().toISOString().slice(0, 10);
      if (matched.status === 'revoked') {
        await onRecordScan(matched, selectedGate, 'denied');
        setResult({
          type: 'error',
          headline: 'Access denied — Pass revoked',
          detail: `${matched.holderName} (${matched.passCode}) has been revoked and cannot enter ${selectedGate}.`,
          pass: matched,
        });
        return;
      }

      if (matched.status === 'expired' || matched.validUntil < today) {
        await onRecordScan(matched, selectedGate, 'denied');
        setResult({
          type: 'warning',
          headline: 'Access denied — Pass expired',
          detail: `${matched.holderName}'s pass expired on ${matched.validUntil}.`,
          pass: matched,
        });
        return;
      }

      const nextAction: ScanAction = matched.status === 'checked_in' ? 'check_out' : 'check_in';
      await onRecordScan(matched, selectedGate, nextAction);

      setResult({
        type: 'success',
        headline:
          nextAction === 'check_in'
            ? `Check-In approved — ${matched.holderName}`
            : `Check-Out recorded — ${matched.holderName}`,
        detail: `${matched.passCode} · ${matched.passType} · Cleared for ${matched.accessZone} via ${selectedGate}.`,
        pass: matched,
      });
      setManualCode('');
    } catch (err) {
      setResult({
        type: 'error',
        headline: 'Verification error',
        detail: err instanceof Error ? err.message : 'Unable to record scan in database.',
      });
    } finally {
      setProcessing(false);
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    lastScannedCodeRef.current = '';
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not supported in this browser. Use manual pass code lookup below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      requestAnimationFrame(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => {
              detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
            };
          }
        ).BarcodeDetector;

        if (BarcodeDetectorCtor) {
          const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
          scanTimerRef.current = window.setInterval(async () => {
            if (!videoRef.current || videoRef.current.readyState < 2) return;
            try {
              const detected = await detector.detect(videoRef.current);
              const raw = detected[0]?.rawValue;
              if (raw && raw !== lastScannedCodeRef.current) {
                lastScannedCodeRef.current = raw;
                await verifyCode(raw);
              }
            } catch {
              // Ignore single-frame decode misses
            }
          }, 600);
        } else {
          setCameraError(
            'Camera preview is active, but automatic QR decoding requires a Chromium browser. Enter or select a pass code on the right to verify.'
          );
        }
      });
    } catch {
      setCameraError(
        'Camera permission was denied or no camera is connected. You can still verify passes immediately using the code scanner.'
      );
      stopCamera();
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    await verifyCode(manualCode);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Camera Scanner Frame */}
      <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Live Camera Checkpoint</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Point device camera at any QR Pass code to verify instantly.
            </p>
          </div>
          <button
            type="button"
            onClick={cameraActive ? stopCamera : startCamera}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              cameraActive
                ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            {cameraActive ? (
              <>
                <CameraOff className="w-3.5 h-3.5" />
                <span>Stop Camera</span>
              </>
            ) : (
              <>
                <Camera className="w-3.5 h-3.5" />
                <span>Start Camera</span>
              </>
            )}
          </button>
        </div>

        <div className="p-6">
          <div className="relative aspect-4/3 bg-slate-950 rounded-lg overflow-hidden flex items-center justify-center">
            {cameraActive ? (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-48 h-48 border-2 border-white/80 rounded-lg" />
                </div>
              </>
            ) : (
              <div className="text-center px-6">
                <ScanLine className="w-10 h-10 text-slate-500 mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-200">Camera standby</p>
                <p className="text-xs text-slate-400 mt-1 max-w-xs">
                  Click &ldquo;Start Camera&rdquo; to activate live QR scanning at {selectedGate}.
                </p>
              </div>
            )}
          </div>

          {cameraError && (
            <p className="mt-4 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
              {cameraError}
            </p>
          )}
        </div>
      </section>

      {/* Right: Gate Selector, Manual Verification & Result */}
      <section className="lg:col-span-6 space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Checkpoint Verification Desk</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select your active gate and verify a pass code or simulate a checkpoint scan.
            </p>
          </div>

          <div>
            <label htmlFor="gate-select" className="block text-xs font-medium text-slate-700 mb-1.5">
              Active Checkpoint Gate
            </label>
            <select
              id="gate-select"
              value={selectedGate}
              onChange={(e) => setSelectedGate(e.target.value)}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
            >
              {GATES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-3">
            <label htmlFor="manual-pass-code" className="block text-xs font-medium text-slate-700">
              Enter Pass Code or Paste QR Payload
            </label>
            <div className="flex items-center gap-2">
              <input
                id="manual-pass-code"
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="QRP-XXXXXXXX"
                className="flex-1 h-10 px-3 text-sm font-mono uppercase border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
              />
              <button
                type="submit"
                disabled={processing || !manualCode.trim()}
                className="h-10 px-4 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {processing ? 'Checking...' : 'Verify'}
              </button>
            </div>
          </form>

          {/* Quick-Test Existing Passes */}
          {passes.length > 0 && (
            <div className="pt-4 border-t border-slate-200">
              <p className="text-xs font-medium text-slate-700 mb-2.5">
                Quick Checkpoint Scan (Active Registry)
              </p>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {passes.slice(0, 6).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 py-2 px-3 rounded-lg border border-slate-200 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {p.holderName}
                      </p>
                      <p className="text-xs font-mono text-slate-500 tabular-nums">
                        {p.passCode} · {p.status.replace('_', ' ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => verifyCode(p.passCode)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {p.status === 'checked_in' ? 'Scan Out' : 'Scan In'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Verification Outcome Panel */}
        {result && (
          <div
            role="status"
            className={`rounded-xl border p-5 ${
              result.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : result.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-rose-50 border-rose-200 text-rose-950'
            }`}
          >
            <div className="flex items-start gap-3">
              {result.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              ) : result.type === 'warning' ? (
                <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
              )}
              <div>
                <h3 className="text-sm font-semibold">{result.headline}</h3>
                <p className="text-xs mt-1 leading-relaxed opacity-90">{result.detail}</p>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
