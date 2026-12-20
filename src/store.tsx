import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword, deleteUser, onAuthStateChanged,
  signInWithEmailAndPassword, signOut, updateProfile,
} from 'firebase/auth';
import {
  addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query,
  serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { getDutyStatus, startDuty as startDutyEngine, stopDuty as stopDutyEngine, type DutyStatus, type PermissionState } from './gps/duty';
import type { ChatMessage, User, VehicleType, Worker } from './types';
import { auth, db, isFirebaseConfigured } from './firebase';
import { notifyIncoming, registerPushToken } from './push';

/**
 * Real backend: Firebase Auth (email) + Firestore. Collections:
 *  users/{uid}      name,email,role,ownerId?,vehicleId?,type?,bossName?,pushTokens[]
 *  vehicles/{id}    ownerId,driverId|null,driverName,type,plate,status,lastSeenAt,journeysToday,gpsStartRequestedAt
 *  invites/{code}   ownerId,ownerName,type,vehicleId,status:pending|redeemed|revoked
 *  messages/{id}    vehicleId,ownerId,driverId,fromRole,fromUid,text,createdAt,readByOwner,readByDriver
 *  journeys|gaps|dutyLogs|dutyPoints  drained from offline queue (gps/upload.ts)
 * Empty invite slots (driverId null) count as nothing everywhere.
 * Demo fallback only when Firebase config is missing entirely.
 */
interface Invite { type: VehicleType; code: string; link: string; vehicleId?: string }

interface Store {
  demo: boolean;
  authReady: boolean;
  user: User | null;
  workers: Worker[];
  invite: Invite | null;
  messages: ChatMessage[];
  selectedWorker: Worker | null;
  selectWorker: (w: Worker | null) => void;
  selectedType: VehicleType | null;
  selectType: (t: VehicleType | null) => void;
  setPhoto: (uri: string) => Promise<void>;
  dutyOn: boolean;
  myJourneys: number;
  login: (email: string, password: string) => Promise<void>;
  createOwner: (name: string, email: string, password: string) => Promise<void>;
  joinAsDriver: (name: string, email: string, password: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  switchProfile: () => void;
  generateInvite: (type: VehicleType) => Promise<void>;
  deleteInvite: () => Promise<void>;
  sendMessage: (text: string) => Promise<void>;
  deleteMessage: (id: string) => Promise<void>;
  unreadForWorker: (workerId: string) => number;
  unreadForType: (type: VehicleType) => number;
  driverUnread: number;
  totalUnread: number;
  markChatRead: (workerId: string) => void;
  requestGpsStart: (worker: Worker) => Promise<void>;
  dutyStatus: DutyStatus | null;
  refreshDuty: () => Promise<void>;
  startDuty: () => Promise<PermissionState>;
  stopDuty: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);
const now = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const makeCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const friendly = (e: unknown): Error => {
  const m = e instanceof Error ? e.message : String(e);
  if (m.includes('auth/email-already-in-use')) return new Error('That email already has an account. Log in instead.');
  if (m.includes('auth/invalid-credential') || m.includes('auth/wrong-password') || m.includes('auth/user-not-found')) return new Error('Email or password is wrong.');
  if (m.includes('auth/weak-password')) return new Error('Password must be at least 6 characters.');
  if (m.includes('auth/network-request-failed')) return new Error('No network. Check data and try again.');
  if (m.includes('permission-denied')) return new Error('Firestore rules refused this. Publish firestore.rules (see README) and enable Firestore + Email/Password in Firebase console.');
  return e instanceof Error ? e : new Error(m);
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const demo = !isFirebaseConfigured || !auth || !db;
  const [authReady, setAuthReady] = useState(demo);
  const [user, setUser] = useState<User | null>(null);
  const [workers, setWorkers] = useState<Worker[]>(demo ? [{ id: 'bike-man', name: 'Bike man', type: 'bike', status: 'off', lastSeen: '—', journeysToday: 0 }] : []);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedWorker, setSelectedWorker] = useState<Worker | null>(null);
  const [selectedType, setSelectedType] = useState<VehicleType | null>(null);
  const [dutyStatus, setDutyStatus] = useState<DutyStatus | null>(null);
  const userRef = useRef<User | null>(null);
  const seenMsgRef = useRef<Set<string> | null>(null);
  useEffect(() => { userRef.current = user; }, [user]);
  const dutyOn = dutyStatus?.onDuty ?? false;
  const myJourneys = dutyStatus?.journeys ?? 0;
  const refreshDuty = useCallback(async () => { setDutyStatus(await getDutyStatus().catch(() => null)); }, []);
  useEffect(() => { void refreshDuty(); const t = setInterval(() => { void refreshDuty(); }, 5000); return () => clearInterval(t); }, [refreshDuty]);

  // Session persistence: Firebase restores the signed-in user on launch.
  useEffect(() => {
    if (demo || !auth || !db) return;
    return onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) { setUser(null); setWorkers([]); setMessages([]); setInvite(null); setAuthReady(true); return; }
      try {
        const snap = await getDoc(doc(db!, 'users', fbUser.uid));
        if (snap.exists()) {
          const d = snap.data();
          setUser({ uid: fbUser.uid, name: d.name, email: d.email, role: d.role, type: d.type, bossName: d.bossName, vehicleId: d.vehicleId, ownerId: d.ownerId, photoUri: d.photoUri });
          void registerPushToken(fbUser.uid);
        }
      } catch { /* rules/console not ready yet; stay signed out in UI */ }
      setAuthReady(true);
    });
  }, [demo]);

  // Live fleet + messages + pending invite (owner) / own vehicle + messages (driver).
  useEffect(() => {
    if (demo || !db || !user?.uid) return;
    const firestore = db;
    const unsubs: (() => void)[] = [];
    const msgQuery = user.role === 'owner'
      ? query(collection(firestore, 'messages'), where('ownerId', '==', user.uid))
      : query(collection(firestore, 'messages'), where('driverId', '==', user.uid));
    unsubs.push(onSnapshot(msgQuery, (snap) => {
      const incoming = snap.docs.filter((d) => seenMsgRef.current && !seenMsgRef.current.has(d.id) && d.data().fromRole !== user.role);
      incoming.forEach((d) => { void notifyIncoming(user.role === 'owner' ? '💬 Talk to boss' : '💬 Message from boss', String(d.data().text ?? '')); });
      seenMsgRef.current = new Set(snap.docs.map((d) => d.id));
      setMessages(snap.docs.slice().sort((a, b) => (a.data().createdAt?.toMillis?.() ?? Date.now()) - (b.data().createdAt?.toMillis?.() ?? Date.now())).map((d) => {
        const m = d.data();
        return {
          id: d.id, from: m.fromRole, text: m.text, workerId: m.vehicleId,
          at: m.createdAt?.toDate ? m.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
          read: user.role === 'owner' ? Boolean(m.readByOwner) : Boolean(m.readByDriver),
          readByOwner: Boolean(m.readByOwner), readByDriver: Boolean(m.readByDriver),
        } as ChatMessage;
      }));
    }, () => undefined));
    if (user.role === 'owner') {
      unsubs.push(onSnapshot(query(collection(firestore, 'vehicles'), where('ownerId', '==', user.uid)), (snap) => {
        setWorkers(snap.docs.filter((d) => d.data().driverId).map((d) => {
          const v = d.data();
          return {
            id: d.id, driverId: v.driverId, name: v.driverName ?? 'Driver', type: v.type, plate: v.plate,
            status: v.status ?? 'off',
            lastSeen: v.lastSeenAt ? new Date(v.lastSeenAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—',
            journeysToday: v.journeysToday ?? 0,
          } as Worker;
        }));
      }, () => undefined));
      unsubs.push(onSnapshot(query(collection(firestore, 'invites'), where('ownerId', '==', user.uid)), (snap) => {
        const d = snap.docs.find((x) => x.data().status === 'pending');
        setInvite(d ? { type: d.data().type, code: d.id, link: `openbook://invite/${d.id}`, vehicleId: d.data().vehicleId } : null);
      }, () => undefined));
    }
    return () => unsubs.forEach((u) => u());
  }, [demo, user?.uid, user?.role]);

  const value = useMemo<Store>(() => ({
    demo, authReady, user, workers, invite, messages, selectedWorker,
    selectWorker: setSelectedWorker,
    selectedType,
    selectType: setSelectedType,
    setPhoto: async (uri) => {
      setUser((u) => (u ? { ...u, photoUri: uri } : u));
      if (!demo && db && user?.uid) await updateDoc(doc(db, 'users', user.uid), { photoUri: uri }).catch(() => undefined);
    },
    dutyOn, myJourneys,
    login: async (email, password) => {
      if (demo) { setUser({ name: email.split('@')[0] || 'Owner', email, role: 'owner' }); return; }
      try { await signInWithEmailAndPassword(auth!, email.trim().toLowerCase(), password); }
      catch (e) { throw friendly(e); }
    },
    createOwner: async (name, email, password) => {
      if (demo) { setUser({ name, email, role: 'owner' }); return; }
      try {
        const cred = await createUserWithEmailAndPassword(auth!, email.trim().toLowerCase(), password);
        await updateProfile(cred.user, { displayName: name }).catch(() => undefined);
        await setDoc(doc(db!, 'users', cred.user.uid), {
          name, email: email.trim().toLowerCase(), role: 'owner', pushTokens: [], createdAt: serverTimestamp(),
        });
        setUser({ uid: cred.user.uid, name, email: email.trim().toLowerCase(), role: 'owner' });
        void registerPushToken(cred.user.uid);
      } catch (e) { throw friendly(e); }
    },
    joinAsDriver: async (name, email, password, code) => {
      const clean = code.trim().split('/').pop()?.toUpperCase() ?? '';
      if (!clean) throw new Error('Invite code missing. Paste the link your boss sent.');
      if (demo) {
        setUser({ name, email, role: 'driver', type: invite?.type ?? 'bike', bossName: 'Boss' });
        setInvite(null); return;
      }
      let cred;
      try {
        cred = await createUserWithEmailAndPassword(auth!, email.trim().toLowerCase(), password);
        const invSnap = await getDoc(doc(db!, 'invites', clean));
        if (!invSnap.exists() || invSnap.data().status !== 'pending') throw new Error('This invite link is not valid or was deleted. Ask your boss for a fresh link.');
        const inv = invSnap.data();
        await setDoc(doc(db!, 'users', cred.user.uid), {
          name, email: email.trim().toLowerCase(), role: 'driver', type: inv.type,
          ownerId: inv.ownerId, bossName: inv.ownerName ?? 'Boss', vehicleId: inv.vehicleId,
          pushTokens: [], createdAt: serverTimestamp(),
        });
        await updateDoc(doc(db!, 'vehicles', inv.vehicleId), {
          driverId: cred.user.uid, driverName: name, status: 'off', joinedAt: serverTimestamp(),
        });
        await updateDoc(doc(db!, 'invites', clean), { status: 'redeemed', redeemedBy: cred.user.uid, redeemedAt: serverTimestamp() });
        setUser({ uid: cred.user.uid, name, email: email.trim().toLowerCase(), role: 'driver', type: inv.type, bossName: inv.ownerName, vehicleId: inv.vehicleId, ownerId: inv.ownerId });
        void registerPushToken(cred.user.uid);
      } catch (e) {
        if (cred && !(e instanceof Error && e.message.includes('auth/'))) await deleteUser(cred.user).catch(() => undefined);
        throw friendly(e);
      }
    },
    logout: async () => {
      if (!demo && auth) await signOut(auth).catch(() => undefined);
      setUser(null); setSelectedWorker(null);
    },
    switchProfile: () => {
      if (!demo) return; // real accounts: log out and log in as the other person
      setUser((u) => (!u ? u : u.role === 'owner'
        ? { name: 'Bike man', email: 'bike@example.com', role: 'driver', type: 'bike', bossName: u.name }
        : { name: u.bossName ?? 'Owner', email: 'owner@example.com', role: 'owner' }));
    },
    generateInvite: async (type) => {
      const code = makeCode();
      if (demo || !user?.uid) { setInvite({ type, code, link: `openbook://invite/${code}` }); return; }
      try {
        const vehicle = await addDoc(collection(db!, 'vehicles'), {
          ownerId: user.uid, driverId: null, driverName: null, type, plate: null,
          status: 'off', journeysToday: 0, createdAt: serverTimestamp(),
        });
        await setDoc(doc(db!, 'invites', code), {
          ownerId: user.uid, ownerName: user.name, type, vehicleId: vehicle.id,
          status: 'pending', createdAt: serverTimestamp(),
        });
        setInvite({ type, code, link: `openbook://invite/${code}`, vehicleId: vehicle.id });
      } catch (e) { throw friendly(e); }
    },
    deleteInvite: async () => {
      if (!demo && invite) {
        await updateDoc(doc(db!, 'invites', invite.code), { status: 'revoked' }).catch(() => undefined);
        if (invite.vehicleId) await deleteDoc(doc(db!, 'vehicles', invite.vehicleId)).catch(() => undefined);
      }
      setInvite(null);
    },
    sendMessage: async (text) => {
      if (!text.trim() || !user) return;
      if (demo) {
        setMessages((m) => [...m, { id: String(Date.now()), from: user.role, text: text.trim(), at: now(), workerId: 'bike-man', read: false, readByOwner: user.role === 'owner', readByDriver: user.role === 'driver' }]);
        return;
      }
      const vehicleId = user.role === 'owner' ? selectedWorker?.id : user.vehicleId;
      const driverId = user.role === 'owner' ? selectedWorker?.driverId : user.uid;
      const ownerId = user.role === 'owner' ? user.uid : user.ownerId;
      if (!vehicleId || !driverId || !ownerId) throw new Error('Open a worker first, then message.');
      const tempId = `temp-${Date.now()}`;
      setMessages((m) => [...m, { id: tempId, from: user.role, text: text.trim(), at: now(), workerId: vehicleId, read: true, readByOwner: user.role === 'owner', readByDriver: user.role === 'driver' }]);
      try {
        await addDoc(collection(db!, 'messages'), {
        vehicleId, ownerId, driverId, fromRole: user.role, fromUid: user.uid,
        text: text.trim(), createdAt: serverTimestamp(),
          readByOwner: user.role === 'owner', readByDriver: user.role === 'driver',
        });
      } catch (e) {
        setMessages((m) => m.filter((x) => x.id !== tempId));
        throw friendly(e);
      }
    },
    deleteMessage: async (id) => {
      if (demo) { setMessages((m) => m.filter((x) => x.id !== id)); return; }
      await deleteDoc(doc(db!, 'messages', id)); // gone for both sides
    },
    unreadForWorker: (workerId) => messages.filter((m) => m.workerId === workerId && m.from === 'driver' && !m.readByOwner).length,
    unreadForType: (type) => workers.filter((w) => w.type === type)
      .reduce((n, w) => n + messages.filter((m) => m.workerId === w.id && m.from === 'driver' && !m.readByOwner).length, 0),
    driverUnread: messages.filter((m) => m.from === 'owner' && !m.readByDriver).length,
    totalUnread: user?.role === 'owner'
      ? messages.filter((m) => m.from === 'driver' && !m.readByOwner).length
      : messages.filter((m) => m.from === 'owner' && !m.readByDriver).length,
    markChatRead: (workerId) => {
      const me = userRef.current;
      if (!me) return;
      if (demo) {
        setMessages((m) => m.map((x) => (x.workerId === workerId && x.from !== me.role ? { ...x, read: true, readByOwner: true, readByDriver: true } : x)));
        return;
      }
      const field = me.role === 'owner' ? 'readByOwner' : 'readByDriver';
      const unread = messages.filter((m) => m.workerId === workerId && m.from !== me.role && !(me.role === 'owner' ? m.readByOwner : m.readByDriver));
      if (!unread.length || !db) return;
      const batch = writeBatch(db);
      unread.forEach((m) => batch.update(doc(db!, 'messages', m.id), { [field]: true }));
      void batch.commit().catch(() => undefined);
    },
    requestGpsStart: async (worker) => {
      if (demo) return;
      // Records the request; rider phone picks it up / push sender notifies.
      // Cannot force-start an offline/off phone — request waits.
      await updateDoc(doc(db!, 'vehicles', worker.id), { gpsStartRequestedAt: Date.now(), gpsStartRequestedBy: user?.uid ?? null });
    },
    dutyStatus, refreshDuty,
    startDuty: async () => {
      const type = user?.role === 'driver' ? (user.type ?? 'bike') : 'bike';
      const { permissions } = await startDutyEngine({
        type, driverEmail: user?.email ?? null, ownerEmail: null, startedBy: 'driver',
        driverId: user?.uid ?? null, ownerId: user?.ownerId ?? null, vehicleId: user?.vehicleId ?? null,
      });
      await refreshDuty();
      return permissions;
    },
    stopDuty: async () => { await stopDutyEngine(); await refreshDuty(); },
  }), [demo, authReady, user, workers, invite, messages, selectedWorker, selectedType, dutyOn, myJourneys, dutyStatus, refreshDuty]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
