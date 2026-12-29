import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { Timestamp, Unsubscribe } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  clampString,
  generateDocId,
  generatePassCode,
  getDefaultValidUntil,
} from '../lib/validation';
import type {
  DonationRecord,
  PassStatus,
  PassType,
  QrPass,
  ScanAction,
  ScanLog,
  SupporterEntry,
  VerifiedPaymentReceipt,
} from '../types';

function toMillis(ts: Timestamp | null | undefined): number {
  if (!ts) return 0;
  try {
    return ts.toMillis();
  } catch {
    return 0;
  }
}

export function subscribeUserPasses(
  uid: string,
  onData: (passes: QrPass[]) => void
): Unsubscribe {
  const path = 'passes';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: QrPass[] = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<QrPass, 'id'>),
      }));
      items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeScanLogs(
  uid: string,
  onData: (logs: ScanLog[]) => void
): Unsubscribe {
  const path = 'scanLogs';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: ScanLog[] = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<ScanLog, 'id'>),
      }));
      items.sort((a, b) => toMillis(b.scannedAt) - toMillis(a.scannedAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserDonations(
  uid: string,
  onData: (donations: DonationRecord[]) => void
): Unsubscribe {
  const path = 'donations';
  const q = query(collection(db, path), where('donorUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: DonationRecord[] = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<DonationRecord, 'id'>),
      }));
      items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeSupporters(
  onData: (supporters: SupporterEntry[]) => void
): Unsubscribe {
  const path = 'supporters';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(25));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SupporterEntry[] = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<SupporterEntry, 'id'>),
      }));
      items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export interface CreatePassInput {
  holderName: string;
  holderEmail: string;
  organization: string;
  passType: PassType;
  accessZone: string;
  validUntil: string;
  notes: string;
}

export async function createQrPass(uid: string, input: CreatePassInput): Promise<string> {
  const passId = generateDocId('pass');
  const path = `passes/${passId}`;
  const passCode = generatePassCode();

  try {
    await setDoc(doc(db, 'passes', passId), {
      ownerId: uid,
      passCode,
      holderName: clampString(input.holderName, BLUEPRINT_LIMITS.holderNameMax),
      holderEmail: clampString(input.holderEmail, BLUEPRINT_LIMITS.emailMax),
      organization: clampString(input.organization, BLUEPRINT_LIMITS.organizationMax),
      passType: input.passType,
      accessZone: clampString(input.accessZone, BLUEPRINT_LIMITS.accessZoneMax),
      status: 'active',
      validUntil: clampString(input.validUntil, 32),
      checkInCount: 0,
      notes: clampString(input.notes, BLUEPRINT_LIMITS.notesMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return passId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateQrPassDetails(
  passId: string,
  input: CreatePassInput
): Promise<void> {
  const path = `passes/${passId}`;
  try {
    await updateDoc(doc(db, 'passes', passId), {
      holderName: clampString(input.holderName, BLUEPRINT_LIMITS.holderNameMax),
      holderEmail: clampString(input.holderEmail, BLUEPRINT_LIMITS.emailMax),
      organization: clampString(input.organization, BLUEPRINT_LIMITS.organizationMax),
      passType: input.passType,
      accessZone: clampString(input.accessZone, BLUEPRINT_LIMITS.accessZoneMax),
      validUntil: clampString(input.validUntil, 32),
      notes: clampString(input.notes, BLUEPRINT_LIMITS.notesMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function transitionPassStatus(
  passId: string,
  nextStatus: Extract<PassStatus, 'revoked' | 'expired'>
): Promise<void> {
  const path = `passes/${passId}`;
  try {
    await updateDoc(doc(db, 'passes', passId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteQrPass(passId: string): Promise<void> {
  const path = `passes/${passId}`;
  try {
    await deleteDoc(doc(db, 'passes', passId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordPassScan(params: {
  pass: QrPass;
  ownerId: string;
  operatorEmail: string;
  gate: string;
  action: ScanAction;
}): Promise<void> {
  const { pass, ownerId, operatorEmail, gate, action } = params;
  const logId = generateDocId('log');
  const passRef = doc(db, 'passes', pass.id);
  const logRef = doc(db, 'scanLogs', logId);

  try {
    const batch = writeBatch(db);

    if (action === 'check_in' && (pass.status === 'active' || pass.status === 'checked_in')) {
      batch.update(passRef, {
        status: 'checked_in',
        checkInCount: pass.checkInCount + 1,
        updatedAt: serverTimestamp(),
      });
    } else if (action === 'check_out' && pass.status === 'checked_in') {
      batch.update(passRef, {
        status: 'active',
        checkInCount: pass.checkInCount,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(logRef, {
      passId: pass.id,
      ownerId,
      passCode: pass.passCode,
      holderName: clampString(pass.holderName, BLUEPRINT_LIMITS.holderNameMax),
      action,
      gate: clampString(gate || 'Main Entrance', BLUEPRINT_LIMITS.gateMax),
      verifiedByEmail: clampString(operatorEmail, BLUEPRINT_LIMITS.emailMax),
      scannedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `passes/${pass.id} & scanLogs/${logId}`);
  }
}

export async function saveVerifiedDonation(
  uid: string,
  receipt: VerifiedPaymentReceipt
): Promise<string> {
  const donationId = generateDocId('don');
  const supporterId = generateDocId('sup');
  const donationRef = doc(db, 'donations', donationId);
  const supporterRef = doc(db, 'supporters', supporterId);

  const sanitizedTxId = receipt.transactionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const sanitizedReceiptNo = receipt.receiptNumber.replace(/[^A-Z0-9-]/g, '').slice(0, 40);
  const publicDisplayName = receipt.isAnonymous
    ? 'Anonymous Supporter'
    : clampString(receipt.donorName || 'Supporter', BLUEPRINT_LIMITS.supporterNameMax);

  try {
    const batch = writeBatch(db);

    batch.set(donationRef, {
      donorUid: uid,
      donorName: clampString(receipt.donorName || 'Supporter', BLUEPRINT_LIMITS.displayNameMax),
      donorEmail: clampString(receipt.donorEmail || 'receipt@qrpass.app', BLUEPRINT_LIMITS.emailMax),
      amount: receipt.amount,
      currency: receipt.currency,
      cadence: receipt.cadence,
      cause: clampString(receipt.cause || 'QR Pass Infrastructure', BLUEPRINT_LIMITS.causeMax),
      gateway: receipt.gateway,
      transactionId: sanitizedTxId,
      receiptNumber: sanitizedReceiptNo,
      status: 'completed',
      message: clampString(receipt.message || '', BLUEPRINT_LIMITS.messageMax),
      isAnonymous: receipt.isAnonymous,
      createdAt: serverTimestamp(),
    });

    batch.set(supporterRef, {
      donorUid: uid,
      displayName: publicDisplayName,
      amount: receipt.amount,
      currency: receipt.currency,
      cadence: receipt.cadence,
      cause: clampString(receipt.cause || 'QR Pass Infrastructure', BLUEPRINT_LIMITS.causeMax),
      message: clampString(receipt.message || '', BLUEPRINT_LIMITS.messageMax),
      isPublic: true,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return donationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `donations/${donationId}`);
  }
}

export async function seedSamplePasses(uid: string): Promise<void> {
  const validUntil = getDefaultValidUntil();
  const samples: CreatePassInput[] = [
    {
      holderName: 'Aarav Sharma',
      holderEmail: 'aarav.sharma@northbridge.edu',
      organization: 'Northbridge Engineering',
      passType: 'VIP',
      accessZone: 'All Zones & Backstage',
      validUntil,
      notes: 'Keynote speaker access for annual summit.',
    },
    {
      holderName: 'Elena Rostova',
      holderEmail: 'elena.r@civicworks.org',
      organization: 'CivicWorks Foundation',
      passType: 'Event',
      accessZone: 'Main Auditorium',
      validUntil,
      notes: 'Panelist pass with media briefing access.',
    },
    {
      holderName: 'Marcus Vance',
      holderEmail: 'mvance@gateops.io',
      organization: 'GateOps Security',
      passType: 'Staff',
      accessZone: 'Gate A & Control Desk',
      validUntil,
      notes: 'Checkpoint supervisor credentials.',
    },
    {
      holderName: 'Priya Nair',
      holderEmail: 'priya.nair@campuslabs.in',
      organization: 'Campus Labs',
      passType: 'Campus',
      accessZone: 'Innovation Wing',
      validUntil,
      notes: 'Visiting researcher day entry.',
    },
  ];

  const batch = writeBatch(db);
  for (const sample of samples) {
    const passId = generateDocId('pass');
    batch.set(doc(db, 'passes', passId), {
      ownerId: uid,
      passCode: generatePassCode(),
      holderName: sample.holderName,
      holderEmail: sample.holderEmail,
      organization: sample.organization,
      passType: sample.passType,
      accessZone: sample.accessZone,
      status: 'active',
      validUntil: sample.validUntil,
      checkInCount: 0,
      notes: sample.notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'passes');
  }
}
