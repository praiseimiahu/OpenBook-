import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getDutyStatus, startDuty as startDutyEngine, stopDuty as stopDutyEngine, type DutyStatus, type PermissionState } from './gps/duty';
import type { ChatMessage, User, VehicleType, Worker } from './types';
import { isFirebaseConfigured } from './firebase';

/**
 * Phase 1 local state. When Firebase is configured (see README) these
 * actions are replaced by Firebase Auth + Firestore writes; until then
 * everything is LOCAL DEMO state on the phone, clearly labelled in UI.
 * Empty invite slots count as nothing until a rider registers.
 */
interface Invite { type: VehicleType; code: string; link: string }

interface Store {
  demo: boolean;
  user: User | null;
  workers: Worker[];
  invite: Invite | null;
  messages: ChatMessage[];
  dutyOn: boolean;
  myJourneys: number;
  login: (email: string) => void;
  createOwner: (name: string, email: string) => void;
  joinAsDriver: (name: string, email: string, code: string) => boolean;
  logout: () => void;
  switchProfile: () => void;
  generateInvite: (type: VehicleType) => void;
  deleteInvite: () => void;
  sendMessage: (text: string) => void;
  deleteMessage: (id: string) => void;
  unreadForWorker: (workerId: string) => number;
  unreadForType: (type: VehicleType) => number;
  driverUnread: number;
  markChatRead: (workerId: string) => void;
  dutyStatus: DutyStatus | null;
  refreshDuty: () => Promise<void>;
  startDuty: () => Promise<PermissionState>;
  stopDuty: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

const now = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const makeCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [workers] = useState<Worker[]>([{ id: 'bike-man', name: 'Bike man', type: 'bike', status: 'off', lastSeen: '—', journeysToday: 0 }]); // demo worker; real workers come from Firestore
  const [invite, setInvite] = useState<Invite | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [dutyStatus, setDutyStatus] = useState<DutyStatus | null>(null);
  const dutyOn = dutyStatus?.onDuty ?? false;
  const myJourneys = dutyStatus?.journeys ?? 0;
  const refreshDuty = useCallback(async () => { setDutyStatus(await getDutyStatus().catch(() => null)); }, []);
  useEffect(() => { void refreshDuty(); const t = setInterval(() => { void refreshDuty(); }, 5000); return () => clearInterval(t); }, [refreshDuty]);

  const value = useMemo<Store>(() => ({
    demo: !isFirebaseConfigured,
    user, workers, invite, messages, dutyOn, myJourneys,
    login: (email) => setUser({ name: email.split('@')[0] || 'Owner', email, role: 'owner' }),
    createOwner: (name, email) => setUser({ name, email, role: 'owner' }),
    joinAsDriver: (name, email, code) => {
      if (!code.trim()) return false;
      // Demo: type comes from the pending invite if present, else bike.
      setUser({ name, email, role: 'driver', type: invite?.type ?? 'bike', bossName: 'Boss' });
      setInvite(null);
      return true;
    },
    logout: () => { setUser(null); },
    switchProfile: () => setUser((u) => {
      if (!u) return u;
      return u.role === 'owner'
        ? { name: 'Bike man', email: 'bike@example.com', role: 'driver', type: 'bike', bossName: u.name }
        : { name: u.bossName ?? 'Owner', email: 'owner@example.com', role: 'owner' };
    }),
    generateInvite: (type) => {
      const code = makeCode();
      setInvite({ type, code, link: `openbook://invite/${code}` });
    },
    deleteInvite: () => setInvite(null),
    sendMessage: (text) => {
      if (!text.trim() || !user) return;
      setMessages((m) => [...m, { id: String(Date.now()), from: user.role, text: text.trim(), at: now(), workerId: 'bike-man', read: false }]);
    },
    // Delete removes for BOTH sides (Firestore delete in real backend).
    deleteMessage: (id) => setMessages((m) => m.filter((x) => x.id !== id)),
    // Unread red dots: owner sees driver messages unread; driver sees owner replies unread.
    unreadForWorker: (workerId) => messages.filter((m) => m.workerId === workerId && m.from === 'driver' && !m.read).length,
    unreadForType: (type) => workers.filter((w) => w.type === type).reduce((n, w) => n + messages.filter((m) => m.workerId === w.id && m.from === 'driver' && !m.read).length, 0),
    driverUnread: messages.filter((m) => m.from === 'owner' && !m.read).length,
    markChatRead: (workerId) => setMessages((m) => m.map((x) => (x.workerId === workerId && x.from !== user?.role ? { ...x, read: true } : x))),
    dutyStatus, refreshDuty,
    startDuty: async () => {
      const type = user?.role === 'driver' ? (user.type ?? 'bike') : 'bike';
      const { permissions } = await startDutyEngine({ type, driverEmail: user?.email ?? null, ownerEmail: null, startedBy: 'driver' });
      await refreshDuty();
      return permissions;
    },
    stopDuty: async () => { await stopDutyEngine(); await refreshDuty(); },
  }), [user, workers, invite, messages, dutyOn, myJourneys, dutyStatus, refreshDuty]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
