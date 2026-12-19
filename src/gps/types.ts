import type { VehicleType } from '../types';

export interface GpsPoint {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  speedMps: number | null;
  heading: number | null;
  altitude: number | null;
  /** epoch ms from the phone GPS fix */
  at: number;
}

export type DutyPhase = 'off' | 'waiting' | 'moving' | 'stopped_candidate' | 'gap';

export interface JourneyRecord {
  id: string;
  dutyId: string;
  type: VehicleType;
  /** own words: journey (bike) / run (keke) / hire (taxi) / trip (bus) */
  word: string;
  startedAt: number;
  endedAt: number;
  start: GpsPoint;
  end: GpsPoint;
  distanceMeters: number;
  durationSeconds: number;
  /** true for keke/taxi/bus until Phase 3 counting is tuned on real routes */
  provisional: boolean;
}

export type GapReason =
  | 'no_fix' // no GPS points arrived while on duty (GPS off / tunnel / app killed / phone off — inferred)
  | 'poor_accuracy'
  | 'task_error'
  | 'services_off';

export interface GapRecord {
  id: string;
  dutyId: string;
  startedAt: number;
  endedAt: number | null;
  reason: GapReason;
  detail: string;
}

export interface DutyLog {
  dutyId: string;
  type: VehicleType;
  startedAt: number;
  endedAt: number | null;
  startedBy: 'driver' | 'owner_request';
  batteryStartPercent: number | null;
  batteryEndPercent: number | null;
  batteryStateStart: string | null;
  batteryStateEnd: string | null;
  networkStart: string | null;
  networkEnd: string | null;
  /** bytes actually uploaded by OpenBook this duty (queue payloads only; OS data use is not readable) */
  uploadedBytes: number;
  pointsRecorded: number;
  journeysCounted: number;
  gaps: number;
  lastPointAt: number | null;
  lastLatitude: number | null;
  lastLongitude: number | null;
}

export type QueueKind = 'point' | 'journey' | 'gap' | 'duty';

export interface QueueItem {
  id: string;
  kind: QueueKind;
  dutyId: string;
  createdAt: number;
  payload: unknown;
}

export interface CounterState {
  phase: DutyPhase;
  /** where the current movement leg began (pickup candidate) */
  legStart: GpsPoint | null;
  legDistanceMeters: number;
  lastPoint: GpsPoint | null;
  /** when the phone first became still in the current stop */
  stillSince: number | null;
  stillPoint: GpsPoint | null;
  journeys: number;
}

export interface CounterConfig {
  type: VehicleType;
  /** speed at/above which phone counts as moving */
  moveSpeedMps: number;
  /** speed below which phone counts as still */
  stillSpeedMps: number;
  /** still this long = real stop (drop-off), shorter = traffic filter */
  realStopSeconds: number;
  /** leg must travel at least this far to count (kills GPS jitter hops) */
  minLegMeters: number;
  /** ignore fixes worse than this accuracy for counting */
  maxAccuracyMeters: number;
  /** no fix for this long while on duty = gap */
  gapSeconds: number;
}

export const COUNTER_CONFIGS: Record<VehicleType, CounterConfig> = {
  // Bike first, tuned first. ~11 km/h moving, ~4 km/h still, 90s real stop.
  bike: { type: 'bike', moveSpeedMps: 3, stillSpeedMps: 1.2, realStopSeconds: 90, minLegMeters: 250, maxAccuracyMeters: 60, gapSeconds: 180 },
  // Phase 3 stubs: same engine, own thresholds/words, provisional until route-tuned.
  keke: { type: 'keke', moveSpeedMps: 2.5, stillSpeedMps: 1.2, realStopSeconds: 75, minLegMeters: 200, maxAccuracyMeters: 60, gapSeconds: 180 },
  taxi: { type: 'taxi', moveSpeedMps: 3.5, stillSpeedMps: 1.2, realStopSeconds: 120, minLegMeters: 400, maxAccuracyMeters: 60, gapSeconds: 180 },
  bus: { type: 'bus', moveSpeedMps: 3, stillSpeedMps: 1.2, realStopSeconds: 60, minLegMeters: 500, maxAccuracyMeters: 60, gapSeconds: 180 },
};

export const JOURNEY_WORD: Record<VehicleType, string> = {
  bike: 'journey',
  keke: 'run',
  taxi: 'hire',
  bus: 'trip',
};
