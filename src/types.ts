export type VehicleType = 'bike' | 'taxi' | 'bus' | 'keke';
export type Role = 'owner' | 'driver';

export interface User {
  uid?: string;
  vehicleId?: string; // driver: his vehicle; owner: undefined
  ownerId?: string; // driver: his boss uid
  name: string;
  email: string;
  role: Role;
  type?: VehicleType; // driver only
  bossName?: string; // driver only
  photoUri?: string;
}

export interface Worker {
  id: string; // vehicleId
  driverId?: string;
  name: string;
  type: VehicleType;
  plate?: string;
  status: 'moving' | 'stopped' | 'gap' | 'off';
  lastSeen: string;
  journeysToday: number;
}

export interface ChatMessage {
  id: string;
  from: Role;
  text: string;
  at: string;
  /** worker thread this belongs to (demo: 'bike-man'); Firestore: vehicle/driver id */
  workerId: string;
  /** read by the other side (demo flag; Firestore uses readByOwner/readByDriver) */
  read: boolean;
  readByOwner?: boolean;
  readByDriver?: boolean;
}

export const TYPE_META: Record<
  VehicleType,
  { emoji: string; label: string; people: string; journeyWord: string; gpsReading: string; gpsSteps: string[] }
> = {
  bike: {
    emoji: '🏍️',
    label: 'Bike',
    people: 'Bike riders',
    journeyWord: 'journeys',
    gpsReading: 'Pickup → drop-off = 1 journey',
    gpsSteps: ['Waiting for passenger', 'Moving with passenger', 'Stopped — drop-off counted'],
  },
  taxi: {
    emoji: '🚕',
    label: 'Taxi',
    people: 'Taxi drivers',
    journeyWord: 'hires',
    gpsReading: 'Pickup → destination = 1 hire, with km',
    gpsSteps: ['Waiting for hire', 'On hire', 'Arrived — hire counted'],
  },
  bus: {
    emoji: '🚌',
    label: 'Bus',
    people: 'Bus drivers',
    journeyWord: 'trips',
    gpsReading: 'Zone A ↔ Zone B fixed route, stops along the way = 1 trip',
    gpsSteps: ['Waiting at Zone', 'On route, passing stops', 'Arrived — trip counted'],
  },
  keke: {
    emoji: '🛺',
    label: 'Keke',
    people: 'Keke riders',
    journeyWord: 'runs',
    gpsReading: 'Loading point → loading point = 1 run',
    gpsSteps: ['Waiting at loading point', 'Moving to next point', 'Arrived — run counted'],
  },
};

export const TYPE_ORDER: VehicleType[] = ['bike', 'taxi', 'bus', 'keke'];
