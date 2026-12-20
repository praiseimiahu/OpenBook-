import { Platform } from 'react-native';
import * as Battery from 'expo-battery';
import * as Location from 'expo-location';
import * as Network from 'expo-network';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { counterFor, feedPoint, initialCounterState } from './counting';
import { dutyStorage } from './storage';
import { drainQueue } from './upload';
import type { DutyLog, GpsPoint, QueueItem } from './types';
import type { VehicleType } from '../types';

export const LOCATION_TASK = 'openbook-background-location';

const uid = (p: string) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function toPoint(loc: Location.LocationObject): GpsPoint {
  return {
    latitude: loc.coords.latitude,
    longitude: loc.coords.longitude,
    accuracy: loc.coords.accuracy,
    speedMps: loc.coords.speed,
    heading: loc.coords.heading,
    altitude: loc.coords.altitude,
    at: loc.timestamp,
  };
}

async function batterySnapshot(): Promise<{ percent: number | null; state: string | null }> {
  try {
    const [level, state] = await Promise.all([Battery.getBatteryLevelAsync(), Battery.getBatteryStateAsync()]);
    return {
      percent: level >= 0 ? Math.round(level * 100) : null,
      state: Battery.BatteryState[state] ?? String(state),
    };
  } catch {
    return { percent: null, state: null };
  }
}

async function networkSnapshot(): Promise<string | null> {
  try {
    const n = await Network.getNetworkStateAsync();
    return `${n.type ?? 'UNKNOWN'} connected=${String(n.isConnected)} internet=${String(n.isInternetReachable)}`;
  } catch {
    return null;
  }
}

/**
 * Background location task — defined at module scope (imported from index.ts
 * before the app registers) so Android can wake it screen-off / app in
 * background. Each batch: feed the counting engine, persist counter + duty
 * log, enqueue point/journey/gap for Firestore, then try to drain the queue.
 * Works fully offline; upload is best-effort and never blocks counting.
 */
if (!TaskManager.isTaskDefined(LOCATION_TASK)) {
  TaskManager.defineTask(LOCATION_TASK, async ({ data, error }) => {
    const context = await dutyStorage.getContext();
    const duty = await dutyStorage.getDuty();
    if (!context || !duty || duty.endedAt) return;

    if (error) {
      await dutyStorage.enqueue([{
        id: uid('gap'), kind: 'gap', dutyId: duty.dutyId, createdAt: Date.now(),
        payload: { id: uid('gap'), dutyId: duty.dutyId, startedAt: duty.lastPointAt ?? Date.now(), endedAt: Date.now(), reason: 'task_error', detail: error.message },
      }]);
      duty.gaps += 1;
      await dutyStorage.setDuty(duty);
      return;
    }

    const locations = (data as { locations?: Location.LocationObject[] } | undefined)?.locations ?? [];
    if (!locations.length) return;

    let counter = (await dutyStorage.getCounter()) ?? initialCounterState();
    const config = counterFor(context.type);
    const items: QueueItem[] = [];

    for (const loc of locations) {
      const point = toPoint(loc);
      const result = feedPoint(counter, point, duty.dutyId, config);
      counter = result.state;
      duty.pointsRecorded += 1;
      duty.lastPointAt = point.at;
      duty.lastLatitude = point.latitude;
      duty.lastLongitude = point.longitude;
      items.push({ id: uid('point'), kind: 'point', dutyId: duty.dutyId, createdAt: point.at, payload: point });
      if (result.gap) {
        duty.gaps += 1;
        items.push({ id: result.gap.id, kind: 'gap', dutyId: duty.dutyId, createdAt: result.gap.startedAt, payload: result.gap });
      }
      if (result.journey) {
        duty.journeysCounted += 1;
        items.push({ id: result.journey.id, kind: 'journey', dutyId: duty.dutyId, createdAt: result.journey.endedAt, payload: result.journey });
      }
    }

    await dutyStorage.setCounter(counter);
    await dutyStorage.enqueue(items);
    const drained = await drainQueue();
    if (drained.bytes) duty.uploadedBytes += drained.bytes;
    await dutyStorage.setDuty(duty);
  });
}

export interface PermissionState {
  servicesOn: boolean;
  foreground: string;
  background: string;
  notifications: string;
  precise: boolean | null;
}

export async function getPermissionState(): Promise<PermissionState> {
  const [servicesOn, fg, bg, notif] = await Promise.all([
    Location.hasServicesEnabledAsync().catch(() => false),
    Location.getForegroundPermissionsAsync().catch(() => null),
    Location.getBackgroundPermissionsAsync().catch(() => null),
    Notifications.getPermissionsAsync().catch(() => null),
  ]);
  // Android 12+ approximate-only grant shows as foreground granted with
  // coarse accuracy; expo exposes it via android.accuracy when present.
  const androidAccuracy = (fg as unknown as { android?: { accuracy?: string } } | null)?.android?.accuracy;
  return {
    servicesOn,
    foreground: fg?.status ?? 'unknown',
    background: bg?.status ?? 'unknown',
    notifications: notif?.status ?? 'unknown',
    precise: androidAccuracy ? androidAccuracy === 'fine' : null,
  };
}

/**
 * Permission flow, in Android's required order:
 * 1) notifications channel + permission (foreground-service notification),
 * 2) foreground precise location ("While using the app" + Precise),
 * 3) background location ("Allow all the time" — Android sends the user to
 *    Settings for this on Android 11+; guidance text is shown in the UI).
 * Returns the final state; duty can start foreground-only but screen-off
 * counting needs background granted — UI must say so plainly.
 */
export async function requestDutyPermissions(): Promise<PermissionState> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('openbook-duty', {
      name: 'OpenBook on duty',
      importance: Notifications.AndroidImportance.LOW,
      vibrationPattern: [0],
      lightColor: '#E4572E',
    }).catch(() => undefined);
  }
  await Notifications.requestPermissionsAsync().catch(() => undefined);
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status === 'granted') {
    await Location.requestBackgroundPermissionsAsync().catch(() => undefined);
  }
  return getPermissionState();
}

export interface StartDutyOptions {
  type: VehicleType;
  driverEmail: string | null;
  ownerEmail: string | null;
  driverId?: string | null;
  ownerId?: string | null;
  vehicleId?: string | null;
  startedBy: 'driver' | 'owner_request';
}

export async function startDuty(opts: StartDutyOptions): Promise<{ duty: DutyLog; permissions: PermissionState }> {
  const permissions = await requestDutyPermissions();
  if (permissions.foreground !== 'granted') {
    throw new Error('Location permission not granted. Allow Precise location so journeys can count.');
  }
  if (!permissions.servicesOn) {
    throw new Error('Phone location (GPS) is off. Turn on Location in phone settings, then Start duty.');
  }

  const existing = await dutyStorage.getDuty();
  if (existing && !existing.endedAt) return { duty: existing, permissions };

  const dutyId = uid('duty');
  const [battery, network] = await Promise.all([batterySnapshot(), networkSnapshot()]);
  const duty: DutyLog = {
    dutyId, type: opts.type, startedAt: Date.now(), endedAt: null, startedBy: opts.startedBy,
    batteryStartPercent: battery.percent, batteryEndPercent: null,
    batteryStateStart: battery.state, batteryStateEnd: null,
    networkStart: network, networkEnd: null,
    uploadedBytes: 0, pointsRecorded: 0, journeysCounted: 0, gaps: 0,
    lastPointAt: null, lastLatitude: null, lastLongitude: null,
  };
  await dutyStorage.setContext({ dutyId, type: opts.type, driverEmail: opts.driverEmail, ownerEmail: opts.ownerEmail, driverId: opts.driverId ?? null, ownerId: opts.ownerId ?? null, vehicleId: opts.vehicleId ?? null });
  await dutyStorage.setCounter(initialCounterState());
  await dutyStorage.setDuty(duty);
  await dutyStorage.enqueue([{ id: uid('duty'), kind: 'duty', dutyId, createdAt: duty.startedAt, payload: { ...duty, event: 'started' } }]);

  const already = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
  if (!already) {
    await Location.startLocationUpdatesAsync(LOCATION_TASK, {
      // Battery-smart: balanced accuracy, point every ~20s or 50m,
      // deferred batching; still periods naturally produce few points.
      // Counting thresholds unchanged (accuracy filter 60m).
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 20000,
      distanceInterval: 50,
      deferredUpdatesInterval: 60000,
      deferredUpdatesDistance: 100,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'OpenBook on duty',
        notificationBody: 'Counting journeys by GPS. Tap Stop duty in OpenBook to end.',
        notificationColor: '#E4572E',
        killServiceOnDestroy: false,
      },
    });
  }
  void drainQueue();
  return { duty, permissions };
}

export async function stopDuty(): Promise<DutyLog | null> {
  const started = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
  if (started) await Location.stopLocationUpdatesAsync(LOCATION_TASK).catch(() => undefined);

  const duty = await dutyStorage.getDuty();
  if (!duty) return null;
  const [battery, network] = await Promise.all([batterySnapshot(), networkSnapshot()]);
  duty.endedAt = Date.now();
  duty.batteryEndPercent = battery.percent;
  duty.batteryStateEnd = battery.state;
  duty.networkEnd = network;
  await dutyStorage.enqueue([{ id: uid('duty'), kind: 'duty', dutyId: duty.dutyId, createdAt: duty.endedAt, payload: { ...duty, event: 'ended' } }]);
  const drained = await drainQueue();
  if (drained.bytes) duty.uploadedBytes += drained.bytes;
  await dutyStorage.setDuty(duty);
  await dutyStorage.setContext(null);
  await dutyStorage.setCounter(null);
  return duty;
}

export interface DutyStatus {
  duty: DutyLog | null;
  onDuty: boolean;
  taskRunning: boolean;
  phase: string;
  journeys: number;
  queued: number;
  lastPointAt: number | null;
  gapNow: boolean;
}

export async function getDutyStatus(): Promise<DutyStatus> {
  const [duty, counter, queue, taskRunning] = await Promise.all([
    dutyStorage.getDuty(),
    dutyStorage.getCounter(),
    dutyStorage.getQueue(),
    Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false),
  ]);
  const onDuty = Boolean(duty && !duty.endedAt);
  const gapNow = Boolean(onDuty && duty?.lastPointAt && Date.now() - duty.lastPointAt > 180000);
  return {
    duty, onDuty, taskRunning,
    phase: counter?.phase ?? 'waiting',
    journeys: duty?.journeysCounted ?? counter?.journeys ?? 0,
    queued: queue.length,
    lastPointAt: duty?.lastPointAt ?? null,
    gapNow,
  };
}
