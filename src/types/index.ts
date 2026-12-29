import type { Timestamp } from 'firebase/firestore';

export type PassType = 'Visitor' | 'Event' | 'VIP' | 'Staff' | 'Campus';
export type PassStatus = 'active' | 'checked_in' | 'expired' | 'revoked';
export type ScanAction = 'check_in' | 'check_out' | 'verified' | 'denied';
export type DonationCurrency = 'USD' | 'INR' | 'EUR' | 'GBP';
export type DonationCadence = 'one_time' | 'monthly';
export type PaymentGatewayType = 'stripe' | 'razorpay' | 'sandbox';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  role: 'member';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface QrPass {
  id: string;
  ownerId: string;
  passCode: string;
  holderName: string;
  holderEmail: string;
  organization: string;
  passType: PassType;
  accessZone: string;
  status: PassStatus;
  validUntil: string;
  checkInCount: number;
  notes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ScanLog {
  id: string;
  passId: string;
  ownerId: string;
  passCode: string;
  holderName: string;
  action: ScanAction;
  gate: string;
  verifiedByEmail: string;
  scannedAt: Timestamp | null;
}

export interface DonationRecord {
  id: string;
  donorUid: string;
  donorName: string;
  donorEmail: string;
  amount: number;
  currency: DonationCurrency;
  cadence: DonationCadence;
  cause: string;
  gateway: PaymentGatewayType;
  transactionId: string;
  receiptNumber: string;
  status: 'completed';
  message: string;
  isAnonymous: boolean;
  createdAt: Timestamp | null;
}

export interface SupporterEntry {
  id: string;
  donorUid: string;
  displayName: string;
  amount: number;
  currency: DonationCurrency;
  cadence: DonationCadence;
  cause: string;
  message: string;
  isPublic: boolean;
  createdAt: Timestamp | null;
}

export interface PaymentGatewayConfig {
  stripeConfigured: boolean;
  razorpayConfigured: boolean;
  sandboxAvailable: boolean;
  mode: 'live' | 'sandbox';
}

export interface VerifiedPaymentReceipt {
  verified: boolean;
  gateway: PaymentGatewayType;
  paymentMethod?: string;
  transactionId: string;
  receiptNumber: string;
  amount: number;
  currency: DonationCurrency;
  cadence: DonationCadence;
  cause: string;
  donorName: string;
  donorEmail: string;
  message: string;
  isAnonymous: boolean;
  verifiedAt: string;
}

export type ActiveRoute = 'dashboard' | 'passes' | 'scanner' | 'logs' | 'donate';
