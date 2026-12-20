import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { arrayUnion, doc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';

/**
 * Push token registration hook. Stores the native FCM device token (and
 * Expo push token when an EAS projectId exists) on users/{uid}.pushTokens.
 * Sending pushes (owner Start GPS, Talk to boss) needs a server sender
 * (Cloud Function / FCM HTTP v1 with service account) — tokens are ready
 * for it; the app itself never holds a server key. No-op in Expo Go /
 * without permission; never blocks login.
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
});

/** Local notification for incoming Talk to boss (app running/background).
 * Killed-app delivery needs server FCM sender using stored pushTokens. */
export async function notifyIncoming(title: string, body: string): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({ content: { title, body, sound: true }, trigger: null });
  } catch { /* best effort */ }
}

export async function registerPushToken(uid: string): Promise<void> {
  if (!db) return;
  try {
    const perm = await Notifications.requestPermissionsAsync();
    if (perm.status !== 'granted') return;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('openbook-duty', {
        name: 'OpenBook duty', importance: 6, // AndroidImportance.HIGH (not re-exported in SDK 58 types)
      }).catch(() => undefined);
    }
    const tokens: string[] = [];
    const device = await Notifications.getDevicePushTokenAsync().catch(() => null);
    if (device?.data) tokens.push(String(device.data));
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    if (projectId && !projectId.startsWith('REPLACE')) {
      const expo = await Notifications.getExpoPushTokenAsync({ projectId }).catch(() => null);
      if (expo?.data) tokens.push(expo.data);
    }
    if (tokens.length) {
      await updateDoc(doc(db, 'users', uid), { pushTokens: arrayUnion(...tokens) });
    }
  } catch {
    // Push is best-effort; login/duty never depend on it.
  }
}
