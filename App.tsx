import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { StoreProvider, useStore } from './src/store';
import { Chat, CreateAccount, DriverHome, GpsScreen, InviteSignup, Landing, Login, OwnerHome, Profile, StructurePage, WorkerDashboard, type Route } from './src/screens';
import { colors } from './src/theme';

function Shell() {
  const { user, authReady, totalUnread } = useStore();
  const insets = useSafeAreaInsets();
  const [route, setRoute] = useState<Route>('landing');
  const nav = (r: Route) => setRoute(r);
  const inApp = !!user && ['home', 'gps', 'profile', 'chat', 'worker', 'structure'].includes(route);
  useEffect(() => { // persisted session lands straight Home; signed-out lands on landing
    if (!authReady) return;
    if (user && ['landing', 'login', 'create', 'invite'].includes(route)) setRoute('home');
    if (!user && ['home', 'gps', 'profile', 'chat', 'worker', 'structure'].includes(route)) setRoute('landing');
  }, [authReady, user, route]);
  return (
    <View style={[local.root, { paddingTop: insets.top + 8 }]}>
      <StatusBar style="light" />
      {inApp && (
        <View style={local.header}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Image source={require('./assets/openbook-logo.png')} style={{ width: 28, height: 28, borderRadius: 7 }} resizeMode="cover" accessibilityLabel="OpenBook logo" />
            <Text style={{ color: colors.cream, fontSize: 16, fontWeight: '800' }}>OpenBook</Text>
          </View>
          <Text style={{ color: colors.creamDim, fontSize: 13 }}>{user.name} · {user.role === 'owner' ? 'Owner' : 'Driver'}</Text>
          {route === 'gps' ? (
            <View>
              <Text style={{ fontSize: 18, lineHeight: 22 }}>🔔</Text>
              {totalUnread > 0 && <View style={local.dot}><Text style={local.dotText}>{totalUnread}</Text></View>}
            </View>
          ) : (
            <Pressable onPress={() => nav('profile')} accessibilityLabel="Profile">
              {user.photoUri
                ? <Image source={{ uri: user.photoUri }} style={{ width: 36, height: 36, borderRadius: 18 }} />
                : <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>{user.name.split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase()}</Text>
                  </View>}
            </Pressable>
          )}
        </View>
      )}
      <View style={{ flex: 1 }}>
        {route === 'landing' && <Landing nav={nav} />}
        {route === 'login' && <Login nav={nav} />}
        {route === 'create' && <CreateAccount nav={nav} />}
        {route === 'invite' && <InviteSignup nav={nav} />}
        {route === 'home' && user?.role === 'owner' && <OwnerHome nav={nav} />}
        {route === 'home' && user?.role === 'driver' && <DriverHome nav={nav} />}
        {route === 'gps' && <GpsScreen />}
        {route === 'profile' && <Profile nav={nav} />}
        {route === 'chat' && <Chat nav={nav} />}
        {route === 'worker' && <WorkerDashboard nav={nav} />}
        {route === 'structure' && <StructurePage nav={nav} />}
      </View>
      {inApp && (
        <View style={[local.tabs, { paddingBottom: insets.bottom + 10 }]}>
          {([['home', '🏠', 'Home'], ['gps', '📖', 'GPS Map']] as [Route, string, string][]).map(([r, icon, label]) => (
            <Pressable key={r} onPress={() => nav(r)} style={local.tab}>
              <View>
                <Text style={{ fontSize: r === 'gps' ? 22 : 19 }}>{icon}</Text>
                {r === 'home' && totalUnread > 0 && (
                  <View style={local.dot}><Text style={local.dotText}>{totalUnread}</Text></View>
                )}
              </View>
              <Text style={{ color: route === r ? colors.red : colors.creamDim, fontWeight: '700', fontSize: 13 }}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export default function App() {
  return (<SafeAreaProvider><StoreProvider><Shell /></StoreProvider></SafeAreaProvider>);
}

const local = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.charcoal },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10, borderBottomColor: colors.line, borderBottomWidth: 1 },
  tabs: { flexDirection: 'row', justifyContent: 'center', gap: 24, borderTopColor: colors.line, borderTopWidth: 1, backgroundColor: colors.charcoalSoft, paddingTop: 8 },
  tab: { width: 110, alignItems: 'center', gap: 2, paddingVertical: 4 },
  dot: { position: 'absolute', top: -4, right: -14, backgroundColor: '#E03131', borderRadius: 10, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  dotText: { color: '#fff', fontSize: 11, fontWeight: '800' },
});
