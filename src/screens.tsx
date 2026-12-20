import React, { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Animated, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'react-native';
import { Btn, DemoBanner, Field, Logo, PasswordField, styles } from './components';
import { colors } from './theme';
import { TYPE_META, TYPE_ORDER, type VehicleType } from './types';
import { useStore } from './store';

export type Route = 'landing' | 'login' | 'create' | 'invite' | 'home' | 'gps' | 'profile' | 'chat' | 'worker' | 'structure';
type Nav = (r: Route) => void;

/** One phone screen, no scroll: small logo/word, all actions inside the box. */
export function Landing({ nav }: { nav: Nav }) {
  const { demo } = useStore();
  return (
    <View style={[styles.screen, { justifyContent: 'center' }]}>
      <View style={[styles.card, { alignItems: 'center', gap: 12 }]}>
        <Logo size={64} />
        <Text style={{ color: colors.cream, fontSize: 28, fontWeight: '800' }}>OpenBook</Text>
        <Text style={styles.body}>Same book for owner and driver</Text>
        <Text style={{ fontSize: 22 }}>🏍️  🚕  🚌  🛺</Text>
        <View style={{ alignSelf: 'stretch', gap: 10 }}>
          <Btn label="Log in" onPress={() => nav('login')} />
          <Btn label="Create account" kind="dark" onPress={() => nav('create')} />
          <Btn label="I have a driver invite link" kind="ghost" onPress={() => nav('invite')} />
        </View>
        {demo && <DemoBanner />}
      </View>
    </View>
  );
}

const emailOk = (e: string) => /.+@.+\..+/.test(e.trim());

/** Keyboard never covers fields: form scrolls up above keyboard. */
function AuthWrap({ children }: { children: React.ReactNode }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.charcoal }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.screen, { flexGrow: 1, justifyContent: 'center' }]}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Login({ nav }: { nav: Nav }) {
  const { login, demo } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  return (
    <AuthWrap>
      <View style={styles.card}>
        <Text style={styles.title}>Log in</Text>
        <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@email.com" keyboardType="email-address" />
        <PasswordField value={password} onChangeText={setPassword} />
        <Btn label="Log in" onPress={async () => {
          if (!emailOk(email) || password.length < 6) return Alert.alert('Check email and password (6+ characters)');
          try { await login(email.trim(), password); nav('home'); }
          catch (e) { Alert.alert('Log in failed', e instanceof Error ? e.message : 'Try again'); }
        }} />
        <Btn label="Back" kind="ghost" onPress={() => nav('landing')} />
        {demo && <DemoBanner />}
      </View>
    </AuthWrap>
  );
}

export function CreateAccount({ nav }: { nav: Nav }) {
  const { createOwner, demo } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  return (
    <AuthWrap>
      <View style={styles.card}>
        <Text style={styles.title}>Create account</Text>
        <Text style={styles.muted}>Owner account. Drivers join only by boss invite link.</Text>
        <Field label="Name" value={name} onChangeText={setName} placeholder="Your name" autoCapitalize="words" />
        <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@email.com" keyboardType="email-address" />
        <PasswordField value={password} onChangeText={setPassword} />
        <PasswordField label="Confirm password" value={confirm} onChangeText={setConfirm} />
        <Btn label="Create account" onPress={async () => {
          if (!name.trim() || !emailOk(email) || password.length < 6) return Alert.alert('Fill name, email and password (6+ characters)');
          if (password !== confirm) return Alert.alert('Passwords do not match');
          try { await createOwner(name.trim(), email.trim(), password); nav('home'); }
          catch (e) { Alert.alert('Create account failed', e instanceof Error ? e.message : 'Try again'); }
        }} />
        <Btn label="Back" kind="ghost" onPress={() => nav('landing')} />
        {demo && <DemoBanner />}
      </View>
    </AuthWrap>
  );
}

export function InviteSignup({ nav }: { nav: Nav }) {
  const { joinAsDriver, demo } = useStore();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  return (
    <AuthWrap>
      <View style={styles.card}>
        <Text style={styles.title}>Driver invite</Text>
        <Text style={styles.muted}>Paste the link/code your boss sent. You land in your own dashboard.</Text>
        <Field label="Invite link or code" value={code} onChangeText={setCode} placeholder="openbook://invite/XXXXXX" />
        <Field label="Name" value={name} onChangeText={setName} placeholder="Your name" autoCapitalize="words" />
        <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@email.com" keyboardType="email-address" />
        <PasswordField value={password} onChangeText={setPassword} />
        <PasswordField label="Confirm password" value={confirm} onChangeText={setConfirm} />
        <Btn label="Join" onPress={async () => {
          if (!name.trim() || !emailOk(email) || password.length < 6) return Alert.alert('Fill every field (password 6+ characters)');
          if (password !== confirm) return Alert.alert('Passwords do not match');
          try { await joinAsDriver(name.trim(), email.trim(), password, code); nav('home'); }
          catch (e) { Alert.alert('Join failed', e instanceof Error ? e.message : 'Try again'); }
        }} />
        <Btn label="Back" kind="ghost" onPress={() => nav('landing')} />
        {demo && <DemoBanner />}
      </View>
    </AuthWrap>
  );
}

export function OwnerHome({ nav }: { nav: Nav }) {
  const { workers, invite, generateInvite, deleteInvite, demo, unreadForType, selectType } = useStore();
  const [type, setType] = useState<VehicleType>('bike');
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <ScrollView style={{ backgroundColor: colors.charcoal }} contentContainerStyle={styles.scrollContent}>
      {demo && <DemoBanner />}
      <View style={styles.card}>
        <Text style={styles.h2}>Invite a driver</Text>
        <Pressable onPress={() => setOpen((o) => !o)} style={[styles.input, styles.row, { justifyContent: 'space-between' }]}>
          <Text style={{ color: colors.cream, fontSize: 16 }}>{TYPE_META[type].emoji} {TYPE_META[type].label}</Text>
          <Text style={{ color: colors.muted }}>▾</Text>
        </Pressable>
        {open && TYPE_ORDER.map((t) => (
          <Pressable key={t} onPress={() => { setType(t); setOpen(false); }} style={{ paddingVertical: 10 }}>
            <Text style={{ color: colors.cream, fontSize: 16 }}>{TYPE_META[t].emoji} {TYPE_META[t].label}</Text>
          </Pressable>
        ))}
        <Btn label="Generate link" onPress={async () => {
          try { await generateInvite(type); setCopied(false); }
          catch (e) { Alert.alert('Could not generate link', e instanceof Error ? e.message : 'Try again'); }
        }} />
        {invite && (
          <View style={{ gap: 8 }}>
            <View style={styles.input}><Text style={{ color: colors.cream }} selectable>{invite.link}</Text></View>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Btn small label={copied ? 'Copied ✓' : 'Copy link'} onPress={async () => {
                  await Clipboard.setStringAsync(invite.link); // ONLY the link
                  setCopied(true);
                }} />
              </View>
              <View style={{ flex: 1 }}>
                <Btn small kind="ghost" label="Delete" onPress={() => { void deleteInvite(); }} />
              </View>
            </View>
          </View>
        )}
      </View>

      {TYPE_ORDER.map((t) => {
        const typeWorkers = workers.filter((w) => w.type === t);
        const unread = unreadForType(t);
        return (
          <View key={t} style={{ gap: 8 }}>
            <Pressable onPress={() => { selectType(t); nav('structure'); }} style={[styles.card, styles.row, { justifyContent: 'space-between' }]}>
              <View>
                <Text style={styles.h2}>{TYPE_META[t].emoji} {TYPE_META[t].people}</Text>
                <Text style={styles.muted}>{typeWorkers.length} {typeWorkers.length === 1 ? 'person' : 'people'}</Text>
              </View>
              <View style={styles.row}>
                {unread > 0 && <><Text style={{ fontSize: 18 }}>💬</Text><View style={local.dot}><Text style={local.dotText}>{unread}</Text></View></>}
                <Text style={{ color: colors.muted, fontSize: 20 }}>›</Text>
              </View>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

/** Separate page: only this type's workers. Tap worker -> his own page. */
export function StructurePage({ nav }: { nav: Nav }) {
  const { workers, selectedType, unreadForWorker, selectWorker } = useStore();
  const t = selectedType ?? 'bike';
  const typeWorkers = workers.filter((w) => w.type === t);
  return (
    <ScrollView style={{ backgroundColor: colors.charcoal }} contentContainerStyle={styles.scrollContent}>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={styles.title}>{TYPE_META[t].emoji} {TYPE_META[t].people}</Text>
        <Btn small kind="ghost" label="Back" onPress={() => nav('home')} />
      </View>
      <Text style={styles.muted}>{typeWorkers.length} {typeWorkers.length === 1 ? 'person' : 'people'}</Text>
      {typeWorkers.length === 0 && <Text style={styles.body}>No worker has joined yet. Generate an invite link on Home.</Text>}
      {typeWorkers.map((w) => {
        const wUnread = unreadForWorker(w.id);
        return (
          <Pressable key={w.id} onPress={() => { selectWorker(w); nav('worker'); }} style={[styles.card, styles.row, { justifyContent: 'space-between' }]}>
            <View>
              <Text style={styles.h2}>{TYPE_META[w.type].emoji} {w.name}</Text>
              <Text style={styles.muted}>{w.status} · last seen {w.lastSeen}</Text>
            </View>
            <View style={styles.row}>
              {wUnread > 0 && <><Text style={{ fontSize: 18 }}>💬</Text><View style={local.dot}><Text style={local.dotText}>{wUnread}</Text></View></>}
              <Text style={{ color: colors.muted, fontSize: 20 }}>›</Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const QUICK = [
  { emoji: '🛠️', label: 'Breakdown' },
  { emoji: '⛽', label: 'Fuel' },
  { emoji: '🚧', label: 'Traffic' },
  { emoji: '📵', label: 'No network' },
];

export function DriverHome({ nav }: { nav: Nav }) {
  const { user, sendMessage, myJourneys, demo, driverUnread } = useStore();
  const [sent, setSent] = useState('');
  const meta = TYPE_META[user?.type ?? 'bike'];
  return (
    <ScrollView style={{ backgroundColor: colors.charcoal }} contentContainerStyle={[styles.scrollContent, { flexGrow: 1 }]}>
      {demo && <DemoBanner />}
      {/* Talk to boss ON TOP — one tap tells boss everything */}
      <View style={styles.card}>
        <View style={[styles.row, { justifyContent: 'space-between' }]}><Text style={styles.h2}>Talk to boss</Text>{driverUnread > 0 && <View style={local.dot}><Text style={local.dotText}>{driverUnread}</Text></View>}</View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {QUICK.map((q) => (
            <Pressable key={q.label} onPress={() => { void sendMessage(`${q.emoji} ${q.label}`).then(() => setSent(q.label)).catch((e) => Alert.alert('Not sent', e instanceof Error ? e.message : 'Try again')); }}
              style={[styles.btn, styles.btnDark, { flexGrow: 1, flexBasis: '45%' }]}>
              <Text style={styles.btnText}>{q.emoji} {q.label}</Text>
            </Pressable>
          ))}
        </View>
        <Btn kind="ghost" label="🎤 Hold to talk" onPress={() => nav('chat')} />
        {!!sent && <Text style={{ color: colors.green, fontWeight: '700' }}>✓ Sent to boss: {sent}</Text>}
      </View>
      <View style={{ minHeight: 24, flexGrow: 1 }} />
      {/* Journeys at the BOTTOM, reduced. No money tiles. */}
      <View style={[styles.card, { alignItems: 'center' }]}>
        <Text style={{ color: colors.cream, fontSize: 40, fontWeight: '800' }}>{myJourneys}</Text>
        <Text style={styles.muted}>{meta.journeyWord} today · {meta.gpsReading}</Text>
      </View>
    </ScrollView>
  );
}

export function GpsScreen() {
  const { user, dutyOn, dutyStatus, startDuty, stopDuty, refreshDuty, workers } = useStore();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const type = user?.role === 'driver' ? (user.type ?? 'bike') : 'bike';
  const meta = TYPE_META[type];
  useEffect(() => { void refreshDuty(); }, [refreshDuty]);

  const toggle = async () => {
    setBusy(true); setNote('');
    try {
      if (dutyOn) { await stopDuty(); setNote('Duty ended. Journeys and gaps are saved on this phone and upload when network returns.'); }
      else {
        const perms = await startDuty();
        setNote(perms.background === 'granted'
          ? 'ON DUTY. Screen can go off — counting continues. You will see the "OpenBook on duty" notification.'
          : 'ON DUTY, but background location is not "Allow all the time" yet, so screen-off counting may stop. Settings → Apps → OpenBook → Permissions → Location → Allow all the time, and Precise on.');
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not start duty. Check location permission and GPS on.');
    } finally { setBusy(false); }
  };

  const lastSeen = dutyStatus?.lastPointAt ? new Date(dutyStatus.lastPointAt).toLocaleTimeString() : '—';
  const [gpsType, setGpsType] = useState<VehicleType | null>(null);
  const [gpsWorker, setGpsWorker] = useState<string | null>(null);
  if (user?.role === 'owner') {
    // Three-step drill-down: categories -> that type's workers -> worker GPS.
    // Tapping GPS Map remounts this screen, resetting to categories.
    if (!gpsType) return (
      <ScrollView style={{ backgroundColor: colors.charcoal }} contentContainerStyle={styles.scrollContent}>
        <Text style={styles.title}>📖 GPS Map</Text>
        {TYPE_ORDER.map((t) => {
          const n = workers.filter((w) => w.type === t).length;
          return (
            <Pressable key={t} onPress={() => setGpsType(t)} style={[styles.card, styles.row, { justifyContent: 'space-between' }]}>
              <View><Text style={styles.h2}>{TYPE_META[t].emoji} {TYPE_META[t].people}</Text>
              <Text style={styles.muted}>{n} {n === 1 ? 'person' : 'people'} · {TYPE_META[t].gpsReading}</Text></View>
              <Text style={{ color: colors.muted, fontSize: 20 }}>›</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    );
    const typeWorkers = workers.filter((w) => w.type === gpsType);
    const worker = typeWorkers.find((w) => w.id === gpsWorker);
    if (!worker) return (
      <ScrollView style={{ backgroundColor: colors.charcoal }} contentContainerStyle={styles.scrollContent}>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text style={styles.title}>{TYPE_META[gpsType].emoji} {TYPE_META[gpsType].people}</Text>
          <Btn small kind="ghost" label="Back" onPress={() => setGpsType(null)} />
        </View>
        {typeWorkers.length === 0 && <Text style={styles.body}>No worker has joined yet.</Text>}
        {typeWorkers.map((w) => (
          <Pressable key={w.id} onPress={() => setGpsWorker(w.id)} style={[styles.card, styles.row, { justifyContent: 'space-between' }]}>
            <View><Text style={styles.h2}>{TYPE_META[w.type].emoji} {w.name}</Text>
            <Text style={styles.muted}>{w.status === 'moving' ? '🟢 Moving' : w.status === 'stopped' ? '🟡 Stopped' : w.status === 'gap' ? '🔴 GPS gap' : '⚪ Off duty'} · last seen {w.lastSeen}</Text></View>
            <Text style={{ color: colors.muted, fontSize: 20 }}>›</Text>
          </Pressable>
        ))}
      </ScrollView>
    );
    const wm = TYPE_META[worker.type];
    return (
      <ScrollView style={{ backgroundColor: colors.charcoal }} contentContainerStyle={styles.scrollContent}>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text style={styles.title}>{wm.emoji} {worker.name}</Text>
          <Btn small kind="ghost" label="Back" onPress={() => setGpsWorker(null)} />
        </View>
        <View style={styles.card}>
          <Text style={styles.h2}>{worker.status === 'moving' ? '🟢 Moving' : worker.status === 'stopped' ? '🟡 Stopped' : worker.status === 'gap' ? '🔴 GPS gap' : '⚪ Off duty'} · last seen {worker.lastSeen}</Text>
          <Text style={styles.body}>{wm.gpsReading}</Text>
          {wm.gpsSteps.map((step, i) => <Text key={step} style={styles.body}>{i + 1}. {step}</Text>)}
          <View style={[local.map, { alignItems: 'center', justifyContent: 'center' }]}>
            <Text style={{ fontSize: 34 }}>📍 ┄┄ {wm.emoji} ┄┄ 📍</Text>
            <Text style={styles.muted}>Movement map · {worker.journeysToday} {wm.journeyWord} today</Text>
          </View>
          <Text style={styles.muted}>GPS follows his phone. Phone off/left behind shows a gap — never an invented location.</Text>
        </View>
      </ScrollView>
    );
  }
  return (
    <ScrollView style={{ backgroundColor: colors.charcoal }} contentContainerStyle={styles.scrollContent}>
      {/* Start/Stop duty on TOP of GPS screen */}
      <View style={styles.card}>
        <Text style={styles.h2}>{dutyOn ? (dutyStatus?.gapNow ? '🔴 ON DUTY · GPS GAP' : '🟢 ON DUTY · GPS ON') : '⚪ GPS off — not on duty'}</Text>
        <Btn label={busy ? 'Please wait…' : dutyOn ? '■ Stop duty' : '▶ Start duty'} kind={dutyOn ? 'dark' : 'red'} onPress={() => { if (!busy) void toggle(); }} />
        {!!note && <Text style={styles.body}>{note}</Text>}
        <Text style={styles.muted}>
          GPS follows the phone, not the vehicle. Phone left behind/off shows a gap to both sides — never an invented location.
          Counting works offline and uploads when network returns.
        </Text>
        <Text style={styles.muted}>
          {meta.journeyWord} counted: {dutyStatus?.journeys ?? 0} · points: {dutyStatus?.duty?.pointsRecorded ?? 0} · gaps: {dutyStatus?.duty?.gaps ?? 0} · waiting to upload: {dutyStatus?.queued ?? 0} · last GPS: {lastSeen}
        </Text>
        {!!dutyStatus?.duty && (
          <Text style={styles.muted}>
            Battery start: {dutyStatus.duty.batteryStartPercent ?? '—'}%{dutyStatus.duty.batteryEndPercent != null ? ` → end ${dutyStatus.duty.batteryEndPercent}%` : ''} · uploaded: {Math.round(dutyStatus.duty.uploadedBytes / 1024)} KB
          </Text>
        )}
      </View>
      <View style={styles.card}>
        <Text style={styles.h2}>{meta.emoji} {meta.label} GPS</Text>
        <Text style={styles.body}>{meta.gpsReading}</Text>
        {meta.gpsSteps.map((step, i) => (
          <Text key={step} style={styles.body}>{i + 1}. {step}</Text>
        ))}
        <View style={[local.map, { alignItems: 'center', justifyContent: 'center' }]}>
          <Text style={{ fontSize: 34 }}>📍 ┄┄ {meta.emoji} ┄┄ 📍</Text>
          <Text style={styles.muted}>{dutyOn ? `Phase: ${dutyStatus?.phase ?? 'waiting'} · movement map next` : 'Start duty to count movement'}</Text>
        </View>
        <Text style={styles.muted}>Phone setup for screen-off counting: Location = Allow all the time + Precise, Battery = Unrestricted, Autostart on (Tecno/Infinix/itel Phone Master), notifications allowed.</Text>
      </View>
    </ScrollView>
  );
}

export function Profile({ nav }: { nav: Nav }) {
  const { user, workers, logout, switchProfile, demo, setPhoto } = useStore();
  const [menu, setMenu] = useState(false);
  if (!user) return null;
  const initials = user.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  return (
    <ScrollView style={{ backgroundColor: colors.charcoal }} contentContainerStyle={styles.scrollContent}>
      <View style={styles.card}>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <View style={styles.row}>
            <Logo size={36} />
            <Text style={styles.h2}>OpenBook</Text>
          </View>
          <Pressable onPress={() => setMenu((m) => !m)} hitSlop={12}><Text style={{ color: colors.cream, fontSize: 22 }}>•••</Text></Pressable>
        </View>
        {menu && (
          <View style={{ gap: 8 }}>
            {demo && <Btn small kind="dark" label="Switch profile" onPress={() => { switchProfile(); setMenu(false); nav('home'); }} />}
            <Btn small kind="ghost" label="Log out" onPress={async () => { await logout(); nav('landing'); }} />
          </View>
        )}
        <View style={styles.row}>
          <Pressable onPress={async () => {
            const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!perm.granted) return Alert.alert('Allow photo access to add your photo');
            const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
            if (!res.canceled && res.assets[0]) await setPhoto(res.assets[0].uri);
          }}>
            {user.photoUri
              ? <Image source={{ uri: user.photoUri }} style={{ width: 72, height: 72, borderRadius: 36 }} />
              : <View style={local.avatar}><Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>{initials}</Text></View>}
            <Text style={[styles.muted, { textAlign: 'center', marginTop: 4 }]}>Add photo</Text>
          </Pressable>
          <View style={{ gap: 4 }}>
            <Text style={styles.title}>{user.name}</Text>
            <Text style={styles.body}>{user.role === 'owner' ? 'Owner' : 'Driver'}</Text>
            <Text style={styles.muted}>✉️ {user.email}</Text>
            {user.role === 'driver' && (
              <>
                <Text style={styles.body}>{TYPE_META[user.type ?? 'bike'].emoji} {TYPE_META[user.type ?? 'bike'].label} rider</Text>
                {!!user.bossName && <Text style={styles.muted}>👑 Boss: {user.bossName}</Text>}
              </>
            )}
          </View>
        </View>
        {user.role === 'owner' && (
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            {[
              [workers.length, 'Workers'],
              [workers.length, 'Vehicles'],
              [new Set(workers.map((w) => w.type)).size, 'Types'],
            ].map(([n, label]) => (
              <View key={String(label)} style={[local.stat]}>
                <Text style={{ color: colors.cream, fontSize: 24, fontWeight: '800' }}>{n}</Text>
                <Text style={styles.muted}>{label}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

/** Swipe left reveals Delete (both sides); long-press also reveals. */
function SwipeBubble({ mine, text, at, revealed, onReveal, onDelete }: {
  mine: boolean; text: string; at: string; revealed: boolean; onReveal: () => void; onDelete: () => void;
}) {
  const tx = useRef(new Animated.Value(0)).current;
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderMove: (_e, g) => { if (g.dx < 0) tx.setValue(Math.max(g.dx, -96)); },
    onPanResponderRelease: (_e, g) => {
      const open = g.dx < -48;
      Animated.spring(tx, { toValue: open ? -88 : 0, useNativeDriver: true }).start();
      if (open) onReveal();
    },
  })).current;
  useEffect(() => { if (!revealed) Animated.spring(tx, { toValue: 0, useNativeDriver: true }).start(); }, [revealed, tx]);
  return (
    <View style={{ marginVertical: 5 }}>
      {revealed && (
        <Pressable onPress={onDelete} style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 84, backgroundColor: '#B3261E', borderRadius: 16, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>Delete</Text>
        </Pressable>
      )}
      <Animated.View {...pan.panHandlers} style={{ transform: [{ translateX: tx }] }}>
        <Pressable onLongPress={onReveal} style={[local.bubble, mine ? local.mine : local.theirs, { marginVertical: 0 }]}>
          <Text style={{ color: colors.cream, fontSize: 16 }}>{text}</Text>
          <Text style={styles.muted}>{at}</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

export function Chat({ nav }: { nav: Nav }) {
  const { user, messages, sendMessage, deleteMessage, markChatRead, selectedWorker, selectedType } = useStore();
  const threadId = user?.role === 'owner' ? (selectedWorker?.id ?? 'bike-man') : (user?.vehicleId ?? 'bike-man');
  const thread = messages.filter((m) => m.workerId === threadId);
  useEffect(() => { markChatRead(threadId); }, [threadId, messages.length]); // opening chat clears red dots
  const [text, setText] = useState('');
  const [revealed, setRevealed] = useState<string | null>(null);
  const listRef = useRef<FlatList>(null);
  useEffect(() => { // newest message drops in below, thread scrolls to it
    const t = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(t);
  }, [thread.length]);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.charcoal }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <View style={styles.screen}>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={styles.h2}>{user?.role === 'driver' ? '💬 Talk to boss' : `💬 Talk to boss · ${selectedWorker?.name ?? 'driver'}`}</Text>
        <Btn small kind="ghost" label="Back" onPress={() => nav(user?.role === 'owner' && selectedType ? 'structure' : 'home')} />
      </View>
      <Text style={styles.muted}>Swipe a message left to delete it for both sides.</Text>
      <FlatList
        ref={listRef}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 24 }}
        data={thread}
        keyExtractor={(m) => m.id}
        ListEmptyComponent={<Text style={styles.muted}>No messages yet.</Text>}
        renderItem={({ item }) => (
          <SwipeBubble
            mine={item.from === user?.role}
            text={item.text}
            at={item.at}
            revealed={revealed === item.id}
            onReveal={() => setRevealed(item.id)}
            onDelete={() => { void deleteMessage(item.id).catch(() => undefined); setRevealed(null); }}
          />
        )}
      />
      <View style={styles.row}>
        <TextInput value={text} onChangeText={setText} placeholder="Message" placeholderTextColor={colors.muted}
          style={[styles.input, { flex: 1 }]} />
        <Btn small label="Send" onPress={() => { void sendMessage(text).then(() => setText('')).catch((e) => Alert.alert('Not sent', e instanceof Error ? e.message : 'Try again')); }} />
      </View>
    </View>
    </KeyboardAvoidingView>
  );
}

/**
 * Boss dashboard for one worker: Talk to boss chat at the VERY TOP
 * (unread message visible without scrolling), then status, Start GPS,
 * journeys below. Worker/driver dashboard unchanged.
 */
export function WorkerDashboard({ nav }: { nav: Nav }) {
  const { selectedWorker, requestGpsStart, unreadForWorker } = useStore();
  const [note, setNote] = useState('');
  if (!selectedWorker) return null;
  const w = selectedWorker;
  const meta = TYPE_META[w.type];
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}><Chat nav={nav} /></View>
      <View style={[styles.card, { margin: 16, marginTop: 0 }]}>
        <Text style={styles.body}>{meta.emoji} {w.name} · {w.status} · last seen {w.lastSeen}{unreadForWorker(w.id) > 0 ? ' · 🔴 unread' : ''}</Text>
        <Text style={styles.muted}>{w.journeysToday} {meta.journeyWord} today · {meta.gpsReading}</Text>
        <Btn label="▶ Start GPS" onPress={async () => {
          try { await requestGpsStart(w); setNote('Start GPS sent. If his data/phone is off it waits — it cannot force-start an offline phone. He sees ON DUTY and can stop.'); }
          catch (e) { Alert.alert('Start GPS failed', e instanceof Error ? e.message : 'Try again'); }
        }} />
        {!!note && <Text style={styles.muted}>{note}</Text>}
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  dot: { backgroundColor: '#E03131', borderRadius: 11, minWidth: 22, height: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  dotText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  map: { backgroundColor: colors.charcoal, borderColor: colors.line, borderWidth: 1, borderRadius: 16, minHeight: 160, gap: 8, padding: 16 },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center' },
  stat: { backgroundColor: colors.charcoal, borderRadius: 14, padding: 14, alignItems: 'center', flex: 1 },
  bubble: { borderRadius: 16, padding: 12, marginVertical: 5, maxWidth: '85%', gap: 4 },
  mine: { backgroundColor: colors.redDark, alignSelf: 'flex-end' },
  theirs: { backgroundColor: colors.charcoalSoft, alignSelf: 'flex-start' },
});
