import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  getDefaultValidUntil,
  PASS_TYPES,
  validatePassDraft,
} from '../lib/validation';
import type { PassType, QrPass } from '../types';
import type { CreatePassInput } from '../services/firestoreService';

interface PassFormModalProps {
  open: boolean;
  editingPass: QrPass | null;
  onClose: () => void;
  onSubmit: (data: CreatePassInput) => Promise<void>;
}

export function PassFormModal({
  open,
  editingPass,
  onClose,
  onSubmit,
}: PassFormModalProps) {
  const [holderName, setHolderName] = useState('');
  const [holderEmail, setHolderEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [passType, setPassType] = useState<PassType>('Visitor');
  const [accessZone, setAccessZone] = useState('Main Entrance');
  const [validUntil, setValidUntil] = useState(getDefaultValidUntil());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingPass) {
      setHolderName(editingPass.holderName);
      setHolderEmail(editingPass.holderEmail);
      setOrganization(editingPass.organization);
      setPassType(editingPass.passType);
      setAccessZone(editingPass.accessZone);
      setValidUntil(editingPass.validUntil);
      setNotes(editingPass.notes);
    } else {
      setHolderName('');
      setHolderEmail('');
      setOrganization('');
      setPassType('Visitor');
      setAccessZone('Main Entrance');
      setValidUntil(getDefaultValidUntil());
      setNotes('');
    }
  }, [open, editingPass]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validatePassDraft({
      holderName,
      holderEmail,
      organization,
      accessZone,
      validUntil,
      notes,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        holderName: holderName.trim(),
        holderEmail: holderEmail.trim(),
        organization: organization.trim(),
        passType,
        accessZone: accessZone.trim(),
        validUntil: validUntil.trim(),
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save QR pass.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pass-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="pass-modal-title" className="text-base font-semibold text-slate-900">
              {editingPass ? 'Edit QR Pass' : 'Issue New QR Pass'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {editingPass
                ? `Updating pass ${editingPass.passCode}`
                : 'A unique scannable QR code will be generated automatically.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="holderName" className="block text-xs font-medium text-slate-700 mb-1.5">
                Holder Full Name
              </label>
              <input
                id="holderName"
                type="text"
                required
                minLength={BLUEPRINT_LIMITS.holderNameMin}
                maxLength={BLUEPRINT_LIMITS.holderNameMax}
                value={holderName}
                onChange={(e) => setHolderName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label htmlFor="holderEmail" className="block text-xs font-medium text-slate-700 mb-1.5">
                Holder Email
              </label>
              <input
                id="holderEmail"
                type="email"
                maxLength={BLUEPRINT_LIMITS.emailMax}
                value={holderEmail}
                onChange={(e) => setHolderEmail(e.target.value)}
                placeholder="name@organization.org"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="organization" className="block text-xs font-medium text-slate-700 mb-1.5">
                Organization / Department
              </label>
              <input
                id="organization"
                type="text"
                maxLength={BLUEPRINT_LIMITS.organizationMax}
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="e.g. Engineering Faculty"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label htmlFor="passType" className="block text-xs font-medium text-slate-700 mb-1.5">
                Pass Category
              </label>
              <select
                id="passType"
                value={passType}
                onChange={(e) => setPassType(e.target.value as PassType)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
              >
                {PASS_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="accessZone" className="block text-xs font-medium text-slate-700 mb-1.5">
                Access Zone / Gate
              </label>
              <input
                id="accessZone"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.accessZoneMax}
                value={accessZone}
                onChange={(e) => setAccessZone(e.target.value)}
                placeholder="e.g. Gate A, Main Hall"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label htmlFor="validUntil" className="block text-xs font-medium text-slate-700 mb-1.5">
                Valid Until
              </label>
              <input
                id="validUntil"
                type="date"
                required
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="notes" className="block text-xs font-medium text-slate-700 mb-1.5">
              Checkpoint Notes (Optional)
            </label>
            <textarea
              id="notes"
              rows={2}
              maxLength={BLUEPRINT_LIMITS.notesMax}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Special clearance instructions or host contact..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900 resize-none"
            />
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? 'Saving...'
                : editingPass
                ? 'Save Changes'
                : 'Generate QR Pass'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
