import { COUNTER_CONFIGS, JOURNEY_WORD, type CounterConfig, type CounterState, type GapRecord, type GpsPoint, type JourneyRecord } from './types';
import type { VehicleType } from '../types';

/**
 * Pure counting engine — no native imports, unit-testable with recorded traces.
 * Bike: stop→move = pickup, move→real stop (still >= realStopSeconds,
 * leg >= minLegMeters) = drop-off counted. Short still periods are traffic.
 * Keke/taxi/bus run the same engine with own thresholds/words and are
 * marked provisional until Phase 3 route tuning (loading points, hire km,
 * fixed Zone A↔B stops). GPS counts journeys, not passengers or money.
 */

export function haversineMeters(a: GpsPoint, b: GpsPoint): number {
  const R = 6371000;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const la1 = (a.latitude * Math.PI) / 180;
  const la2 = (b.latitude * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function initialCounterState(): CounterState {
  return { phase: 'waiting', legStart: null, legDistanceMeters: 0, lastPoint: null, stillSince: null, stillPoint: null, journeys: 0 };
}

export interface FeedResult {
  state: CounterState;
  journey: JourneyRecord | null;
  gap: GapRecord | null;
  accepted: boolean;
}

const uid = (p: string) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function speedOf(prev: GpsPoint | null, point: GpsPoint): number {
  if (point.speedMps != null && point.speedMps >= 0) return point.speedMps;
  if (!prev) return 0;
  const dt = (point.at - prev.at) / 1000;
  if (dt <= 0) return 0;
  return haversineMeters(prev, point) / dt;
}

export function feedPoint(
  prevState: CounterState,
  point: GpsPoint,
  dutyId: string,
  config: CounterConfig,
): FeedResult {
  const state: CounterState = { ...prevState };
  let gap: GapRecord | null = null;

  // Gap: silence while on duty. Reason is inferred, never invented —
  // GPS off, app killed by power manager, and phone off all look like this.
  if (state.lastPoint && point.at - state.lastPoint.at > config.gapSeconds * 1000) {
    gap = {
      id: uid('gap'), dutyId, startedAt: state.lastPoint.at, endedAt: point.at,
      reason: 'no_fix',
      detail: `No GPS fix for ${Math.round((point.at - state.lastPoint.at) / 60000)} min while on duty (GPS off, app killed, or phone off — to explain, not an accusation).`,
    };
    // A leg interrupted by a gap is not counted: we did not see the drop-off.
    state.phase = 'waiting';
    state.legStart = null;
    state.legDistanceMeters = 0;
    state.stillSince = null;
    state.stillPoint = null;
  }

  if (point.accuracy != null && point.accuracy > config.maxAccuracyMeters) {
    return { state, journey: null, gap, accepted: false };
  }

  const speed = speedOf(state.lastPoint, point);
  const step = state.lastPoint ? haversineMeters(state.lastPoint, point) : 0;
  let journey: JourneyRecord | null = null;

  if (state.phase === 'waiting') {
    if (speed >= config.moveSpeedMps) {
      state.phase = 'moving';
      state.legStart = state.lastPoint ?? point; // pickup = last still point
      state.legDistanceMeters = step;
      state.stillSince = null;
      state.stillPoint = null;
    }
  } else if (state.phase === 'moving' || state.phase === 'stopped_candidate') {
    if (speed >= config.moveSpeedMps) {
      // Moving (again). If we were in a short stop, it was traffic — leg continues.
      state.phase = 'moving';
      state.legDistanceMeters += step;
      state.stillSince = null;
      state.stillPoint = null;
    } else if (speed <= config.stillSpeedMps) {
      if (state.stillSince == null) {
        state.stillSince = point.at;
        state.stillPoint = point;
        state.phase = 'stopped_candidate';
      }
      const stillSeconds = (point.at - state.stillSince) / 1000;
      if (stillSeconds >= config.realStopSeconds) {
        if (state.legStart && state.legDistanceMeters >= config.minLegMeters) {
          journey = {
            id: uid('journey'), dutyId, type: config.type, word: JOURNEY_WORD[config.type],
            startedAt: state.legStart.at, endedAt: state.stillSince,
            start: state.legStart, end: state.stillPoint ?? point,
            distanceMeters: Math.round(state.legDistanceMeters),
            durationSeconds: Math.round((state.stillSince - state.legStart.at) / 1000),
            provisional: config.type !== 'bike',
          };
          state.journeys += 1;
        }
        state.phase = 'waiting';
        state.legStart = null;
        state.legDistanceMeters = 0;
        state.stillSince = null;
        state.stillPoint = null;
      }
    } else {
      // Between still and moving (slow crawl): keep leg alive, reset still timer.
      state.legDistanceMeters += step;
      state.stillSince = null;
      state.stillPoint = null;
      if (state.phase === 'stopped_candidate') state.phase = 'moving';
    }
  }

  state.lastPoint = point;
  return { state, journey, gap, accepted: true };
}

export function counterFor(type: VehicleType): CounterConfig {
  return COUNTER_CONFIGS[type];
}
