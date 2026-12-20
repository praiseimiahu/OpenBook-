import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from './theme';

export function Logo({ size = 52 }: { size?: number }) {
  return (
    <Image
      source={require('../assets/openbook-logo.png')}
      style={{ width: size, height: size, borderRadius: 12 }}
      resizeMode="cover"
      accessibilityLabel="OpenBook logo"
    />
  );
}

export function Btn({ label, onPress, kind = 'red', small }: {
  label: string; onPress: () => void; kind?: 'red' | 'dark' | 'ghost'; small?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        kind === 'red' && styles.btnRed,
        kind === 'dark' && styles.btnDark,
        kind === 'ghost' && styles.btnGhost,
        small && styles.btnSmall,
        pressed && { opacity: 0.8 },
      ]}>
      <Text style={[styles.btnText, kind === 'ghost' && { color: colors.cream }, small && { fontSize: 14 }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, value, onChangeText, placeholder, keyboardType, autoCapitalize }: {
  label: string; value: string; onChangeText: (t: string) => void; placeholder?: string;
  keyboardType?: 'default' | 'email-address'; autoCapitalize?: 'none' | 'words';
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value} onChangeText={onChangeText} placeholder={placeholder}
        placeholderTextColor={colors.muted} keyboardType={keyboardType}
        autoCapitalize={autoCapitalize ?? 'none'} style={styles.input}
      />
    </View>
  );
}

/** Password field with eye show/hide — everywhere a password appears. */
export function PasswordField({ value, onChangeText, label = 'Password' }: { value: string; onChangeText: (t: string) => void; label?: string }) {
  const [show, setShow] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.passwordRow}>
        <TextInput
          value={value} onChangeText={onChangeText} placeholder={label}
          placeholderTextColor={colors.muted} secureTextEntry={!show}
          autoCapitalize="none" style={[styles.input, { flex: 1, borderWidth: 0 }]}
        />
        <Pressable onPress={() => setShow((s) => !s)} hitSlop={12} accessibilityLabel={show ? 'Hide password' : 'Show password'}>
          <Text style={{ fontSize: 20 }}>{show ? '🙈' : '👁️'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function DemoBanner() {
  return (
    <View style={styles.demo}>
      <Text style={styles.demoText}>LOCAL DEMO — Firebase not configured yet. Nothing leaves this phone.</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.charcoal, padding: 20, gap: 16 },
  scrollContent: { backgroundColor: colors.charcoal, padding: 20, paddingBottom: 48, gap: 16 },
  card: { backgroundColor: colors.charcoalSoft, borderColor: colors.line, borderWidth: 1, borderRadius: 20, padding: 18, gap: 14 },
  title: { color: colors.cream, fontSize: 26, fontWeight: '800' },
  h2: { color: colors.cream, fontSize: 19, fontWeight: '700' },
  body: { color: colors.creamDim, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13 },
  label: { color: colors.creamDim, fontSize: 13, fontWeight: '600' },
  input: {
    backgroundColor: colors.charcoal, color: colors.cream, borderColor: colors.line,
    borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16,
  },
  passwordRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.charcoal,
    borderColor: colors.line, borderWidth: 1, borderRadius: 12, paddingRight: 14,
  },
  btn: { borderRadius: 14, paddingVertical: 15, alignItems: 'center', justifyContent: 'center' },
  btnRed: { backgroundColor: colors.red },
  btnDark: { backgroundColor: colors.charcoal, borderColor: colors.line, borderWidth: 1 },
  btnGhost: { backgroundColor: 'transparent', borderColor: colors.line, borderWidth: 1 },
  btnSmall: { paddingVertical: 10, paddingHorizontal: 14 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  demo: { backgroundColor: '#4A3517', borderRadius: 10, padding: 10 },
  demoText: { color: '#FFD98A', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
