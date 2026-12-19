import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CounterState, DutyLog, QueueItem } from './types';
import type { VehicleType } from '../types';

/**
 * Offline-first duty storage. Everything the background task records lands
 * here first (works with data off / no network), then the uploader drains
 * the queue to Firestore when network returns. Queue is capped so a phone
 * offline for days cannot fill storage; journeys/gaps/duty are never
 * dropped, only raw points are trimmed oldest-first.
 */
const KEYS = {
  duty: 'openbook.duty.v1',
  counter: 'openbook.counter.v1',
  queue: 'openbook.queue.v1',
  context: 'openbook.dutyContext.v1',
} as const;

export interface DutyContext {
  dutyId: string;
  type: VehicleType;
  driverEmail: string | null;
  ownerEmail: string | null;
  driverId?: string | null;
  ownerId?: string | null;
  vehicleId?: string | null;
}

const MAX_QUEUE = 5000;

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export const dutyStorage = {
  getDuty: () => readJson<DutyLog>(KEYS.duty),
  setDuty: (d: DutyLog | null) => (d ? writeJson(KEYS.duty, d) : AsyncStorage.removeItem(KEYS.duty)),
  getCounter: () => readJson<CounterState>(KEYS.counter),
  setCounter: (c: CounterState | null) => (c ? writeJson(KEYS.counter, c) : AsyncStorage.removeItem(KEYS.counter)),
  getContext: () => readJson<DutyContext>(KEYS.context),
  setContext: (c: DutyContext | null) => (c ? writeJson(KEYS.context, c) : AsyncStorage.removeItem(KEYS.context)),
  getQueue: async (): Promise<QueueItem[]> => (await readJson<QueueItem[]>(KEYS.queue)) ?? [],
  async enqueue(items: QueueItem[]): Promise<number> {
    if (!items.length) return (await this.getQueue()).length;
    let queue = [...(await this.getQueue()), ...items];
    if (queue.length > MAX_QUEUE) {
      const keep = queue.filter((q) => q.kind !== 'point');
      const points = queue.filter((q) => q.kind === 'point');
      queue = [...keep, ...points.slice(-(MAX_QUEUE - keep.length))].sort((a, b) => a.createdAt - b.createdAt);
    }
    await writeJson(KEYS.queue, queue);
    return queue.length;
  },
  async removeFromQueue(ids: string[]): Promise<void> {
    const drop = new Set(ids);
    const queue = (await this.getQueue()).filter((q) => !drop.has(q.id));
    await writeJson(KEYS.queue, queue);
  },
};
