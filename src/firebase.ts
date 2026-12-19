/**
 * Firebase ONLY — Auth (email), Firestore, FCM push.
 * No Supabase. No credentials are invented here: fill .env from .env.example
 * with the values from YOUR Firebase console (see README), and drop
 * google-services.json in the project root before an EAS Android build.
 *
 * When env values are missing the app runs in clearly-labelled LOCAL DEMO
 * state so screens can be tested; nothing leaves the phone.
 */
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  app = initializeApp(config as Record<string, string>);
  auth = getAuth(app);
  db = getFirestore(app);
}

export { app, auth, db };

/**
 * TODO Phase 1.5 (after Osas creates the Firebase project):
 * - createUserWithEmailAndPassword / signInWithEmailAndPassword via `auth`
 * - Firestore collections: users, vehicles, invites, journeys, messages, alerts
 * - FCM: register device token on login; owner Start GPS = push to driver token.
 *   (FCM on Android needs google-services.json + a dev/EAS build, not Expo Go.)
 */
