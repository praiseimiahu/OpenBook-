/**
 * Firebase ONLY — Auth (email), Firestore, FCM push. No Supabase.
 * Config comes from EXPO_PUBLIC_FIREBASE_* (.env, gitignored) with the
 * public app identifiers in app.json `extra.firebase` as fallback so an
 * EAS APK works without env injection. Firebase apiKey/appId identify the
 * app; access is controlled by Auth + firestore.rules, not by hiding them.
 * google-services.json (gitignored, project root) is referenced from
 * app.json android.googleServicesFile for native FCM registration.
 * Demo fallback runs only when no config is present at all.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, initializeAuth, type Auth } from 'firebase/auth';
// getReactNativePersistence is exported by the RN build of firebase/auth
// but missing from its web type declarations in v13 — access it dynamically.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getReactNativePersistence } = require('firebase/auth') as {
  getReactNativePersistence: (storage: unknown) => never;
};
import { getFirestore, type Firestore } from 'firebase/firestore';

const extra = (Constants.expoConfig?.extra?.firebase ?? {}) as Record<string, string | undefined>;
const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? extra.apiKey,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? extra.authDomain,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? extra.projectId,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? extra.storageBucket,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? extra.messagingSenderId,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? extra.appId,
};

export const isFirebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  app = initializeApp(config as Record<string, string>);
  try {
    auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  } catch {
    auth = getAuth(app);
  }
  db = getFirestore(app);
}

export { app, auth, db };
