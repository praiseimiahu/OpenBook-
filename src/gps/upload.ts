import * as Network from 'expo-network';
import { addDoc, collection } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import { dutyStorage } from './storage';
import type { QueueItem } from './types';

/**
 * Drains the offline queue to Firestore (Firebase ONLY).
 * Collections: dutyPoints, journeys, gaps, dutyLogs — each doc carries
 * dutyId + driver/owner email from the duty context so owner and driver
 * read the same book. Without Firebase configured (local demo) or without
 * network, items stay queued on the phone — counting never blocks on upload.
 * Returns bytes uploaded this run (for the duty data log).
 */
const COLLECTION: Record<QueueItem['kind'], string> = {
  point: 'dutyPoints',
  journey: 'journeys',
  gap: 'gaps',
  duty: 'dutyLogs',
};

let draining = false;

export async function drainQueue(): Promise<{ uploaded: number; bytes: number; remaining: number }> {
  const queue = await dutyStorage.getQueue();
  if (draining || !queue.length) return { uploaded: 0, bytes: 0, remaining: queue.length };
  if (!isFirebaseConfigured || !db) return { uploaded: 0, bytes: 0, remaining: queue.length };

  const net = await Network.getNetworkStateAsync().catch(() => null);
  if (net && net.isConnected === false) return { uploaded: 0, bytes: 0, remaining: queue.length };

  draining = true;
  const context = await dutyStorage.getContext();
  const done: string[] = [];
  let bytes = 0;
  try {
    for (const item of queue.slice(0, 200)) {
      const doc = {
        kind: item.kind,
        dutyId: item.dutyId,
        createdAt: item.createdAt,
        driverEmail: context?.driverEmail ?? null,
        ownerEmail: context?.ownerEmail ?? null,
        driverId: context?.driverId ?? null,
        ownerId: context?.ownerId ?? null,
        vehicleId: context?.vehicleId ?? null,
        payload: item.payload as Record<string, unknown>,
      };
      // firestore.rules: only the signed-in driver writes; driver + his owner read.
      await addDoc(collection(db, COLLECTION[item.kind]), doc);
      bytes += JSON.stringify(doc).length;
      done.push(item.id);
    }
  } catch {
    // Network dropped mid-drain: keep the rest queued, retry next fix/foreground.
  } finally {
    draining = false;
    if (done.length) await dutyStorage.removeFromQueue(done);
  }
  const remaining = (await dutyStorage.getQueue()).length;
  return { uploaded: done.length, bytes, remaining };
}
