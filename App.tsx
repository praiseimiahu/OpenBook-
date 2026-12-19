import React, { useEffect, useState } from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { StoreProvider, useStore } from './src/store';
import { Chat, CreateAccount, DriverHome, GpsScreen, InviteSignup, Landing, Login, OwnerHome, Profile, WorkerDashboard, type Route } from './src/screens';
import { colors } from './src/theme';

function Shell() {
  const { user, authReady, totalUnread } = useStore();
  const [route, setRoute] = useState<Route>('landing');
  const nav = (r: Route) => setRoute(r);
  const inApp = !!user && ['home', 'gps', 'profile', 'chat', 'worker'].includes(route);
  useEffect(() => { // persisted session lands straight Home; signed-out lands on landing
    if (!authReady) return;
    if (user && ['landing', 'login', 'create', 'invite'].includes(route)) setRoute('home');
    if (!user && ['home', 'gps', 'profile', 'chat', 'worker'].includes(route)) setRoute('landing');
  }, [authReady, user, route]);
  return (
    <SafeAreaView style={local.root}>
      <StatusBar style="light" />
      {inApp && (
        <View style={local.header}>
          <Text style={{ color: colors.cream, fontSize: 18, fontWeight: '800' }}>OpenBook</Text>
          <Text style={{ color: colors.creamDim }}>{user.name} · {user.role === 'owner' ? 'Owner' : 'Driver'}</Text>
          <Text style={{ fontSize: 18 }}>🔔</Text>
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
      </View>
      {inApp && (
        <View style={local.tabs}>
          {([['home', '🏠', 'Home'], ['gps', '📖', 'GPS Map'], ['profile', '👤', 'Profile']] as [Route, string, string][]).map(([r, icon, label]) => (
            <Pressable key={r} onPress={() => nav(r)} style={local.tab}>
              <View>
                <Text style={{ fontSize: r === 'gps' ? 26 : 20 }}>{icon}</Text>
                {r === 'home' && totalUnread > 0 && (
                  <View style={local.dot}><Text style={local.dotText}>{totalUnread}</Text></View>
                )}
              </View>
              <Text style={{ color: route === r ? colors.red : colors.creamDim, fontWeight: '700', fontSize: 13 }}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (<StoreProvider><Shell /></StoreProvider>);
}

const local = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.charcoal },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12, borderBottomColor: colors.line, borderBottomWidth: 1 },
  tabs: { flexDirection: 'row', borderTopColor: colors.line, borderTopWidth: 1, backgroundColor: colors.charcoalSoft, paddingVertical: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 4 },
  dot: { position: 'absolute', top: -4, right: -14, backgroundColor: '#E03131', borderRadius: 10, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  dotText: { color: '#fff', fontSize: 11, fontWeight: '800' },
});
