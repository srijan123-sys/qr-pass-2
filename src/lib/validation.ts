import type { DonationCurrency, PassType } from '../types';

/**
 * Validation constants and regexes synchronized verbatim with firebase-blueprint.json and firestore.rules.
 */
export const BLUEPRINT_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  passCodePattern: /^QRP-[A-Z0-9]{6,12}$/,
  validUntilPattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  receiptNumberPattern: /^RCP-[A-Z0-9-]+$/,
  displayNameMax: 100,
  holderNameMin: 2,
  holderNameMax: 100,
  emailMax: 150,
  organizationMax: 100,
  accessZoneMax: 60,
  gateMax: 60,
  notesMax: 240,
  messageMax: 240,
  causeMax: 80,
  supporterNameMax: 80,
  amountMin: 1,
  amountMax: 100000,
} as const;

export const PASS_TYPES: PassType[] = ['Visitor', 'Event', 'VIP', 'Staff', 'Campus'];
export const CURRENCIES: DonationCurrency[] = ['USD', 'INR', 'EUR', 'GBP'];

export const CURRENCY_SYMBOLS: Record<DonationCurrency, string> = {
  USD: '$',
  INR: '₹',
  EUR: '€',
  GBP: '£',
};

export const CURRENCY_PRESETS: Record<DonationCurrency, number[]> = {
  USD: [10, 25, 50, 100],
  INR: [250, 500, 1500, 5000],
  EUR: [10, 25, 50, 100],
  GBP: [10, 20, 50, 100],
};

export function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function generatePassCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < 8; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `QRP-${suffix}`;
}

export function generateDocId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${Date.now()}_${hex}`.slice(0, BLUEPRINT_LIMITS.idMaxLength);
}

export function formatCurrency(amount: number, currency: DonationCurrency): string {
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${CURRENCY_SYMBOLS[currency]}${amount.toFixed(2)}`;
  }
}

export function getDefaultValidUntil(): string {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  return date.toISOString().slice(0, 10);
}

export function validatePassDraft(draft: {
  holderName: string;
  holderEmail: string;
  organization: string;
  accessZone: string;
  validUntil: string;
  notes: string;
}): string | null {
  const name = draft.holderName.trim();
  if (name.length < BLUEPRINT_LIMITS.holderNameMin || name.length > BLUEPRINT_LIMITS.holderNameMax) {
    return 'Holder name must be between 2 and 100 characters.';
  }
  if (draft.holderEmail.trim().length > BLUEPRINT_LIMITS.emailMax) {
    return 'Email address is too long.';
  }
  if (draft.accessZone.trim().length < 1 || draft.accessZone.trim().length > BLUEPRINT_LIMITS.accessZoneMax) {
    return 'Access zone is required (max 60 characters).';
  }
  if (!BLUEPRINT_LIMITS.validUntilPattern.test(draft.validUntil.trim())) {
    return 'Expiration date must be in YYYY-MM-DD format.';
  }
  if (draft.notes.trim().length > BLUEPRINT_LIMITS.notesMax) {
    return 'Notes must be 240 characters or fewer.';
  }
  return null;
}
