# OpenBook — Android app (Phase 1 scaffold)

Expo React Native + TypeScript. **Firebase ONLY** (Auth email, Firestore, FCM push). No Supabase.
Charcoal / red-orange / cream, route-book logo. Payments are OUT of first APK (settled).

## What Phase 1 includes
- One-screen landing: small logo/word, Log in / Create account / driver invite inside the box.
- Email login + owner create + driver invite signup, password eye 👁️/🙈 everywhere.
- Owner Home: Invite a driver (type dropdown 🏍️🚕🚌🛺, Generate link, **Copy link copies only the link**, Delete), four structures list with people counts. Empty invite slot counts as nothing.
- Driver Home: **Talk to boss on top** (🛠️ Breakdown ⛽ Fuel 🚧 Traffic 📵 No network, 🎤 Hold to talk), journeys at bottom, **no money tiles**.
- GPS screen: Start/Stop duty on top, per-type reading (bike pickup→drop-off, keke loading runs, taxi hires+km, bus Zone A↔B stops). Screen-off counting is Phase 2.
- Profile clean + ••• menu (Switch profile, Log out). Chat with long-press delete for both sides.
- Bottom tabs: Home | 📖 GPS Map | Profile.
- **LOCAL DEMO state** until Firebase is configured — banner shows in app, nothing leaves the phone.

## Run locally
```bash
npm install
npm run typecheck
npx expo start        # scan QR with Expo Go for UI check
```
Note: background GPS + FCM need a development/EAS build, not Expo Go (Phase 2).

## Firebase — WIRED (project openbook-390b1, package com.osas.openbook)
- `google-services.json` in project root (gitignored), referenced by
  `app.json` android.googleServicesFile. Config values extracted into
  `.env` (gitignored) + public identifiers in `app.json` extra.firebase.
- Real Auth email/password (owner create, driver invite signup, login,
  logout, AsyncStorage session persistence), Firestore users/vehicles/
  invites/messages with read flags + red dots, offline GPS queue drains
  to journeys/gaps/dutyLogs/dutyPoints, push-token registration on login
  (native FCM token stored on users/{uid}.pushTokens; sending pushes
  needs a server sender — Cloud Function/FCM HTTP v1 — not in app).
- Demo fallback only if Firebase config is missing entirely.

### Still to enable in Firebase console (Osas)
1. **Authentication → Sign-in method → Email/Password → Enable → Save.**
   Without this, create/login fail with operation-not-allowed.
2. **Firestore Database → Create database → Production mode → Enable.**
   Without this, all reads/writes fail.
3. **Publish rules:** Firestore → Rules → paste `firestore.rules` →
   Publish. (Or `firebase deploy --only firestore:rules` with Firebase CLI.)
   Default production rules deny everything until this is done.

## Firebase setup — exact steps for Osas (reference)
1. Go to https://console.firebase.google.com → **Add project** → name it `OpenBook` → create.
2. In the project: **Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save.**
3. **Build → Firestore Database → Create database → Production mode → choose a region → Enable.**
4. **Project settings (⚙️) → Your apps → Add app → Web (</>)** → nickname `OpenBook Web` → Register. Copy the `firebaseConfig` values into `.env` (copy `.env.example` first):
   `apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId` → matching `EXPO_PUBLIC_FIREBASE_*` names.
5. **Project settings → Your apps → Add app → Android** → package name `com.osas.openbook` → Register → **download `google-services.json`** → put it in this folder root (`openbook-app/google-services.json`). Do not commit it.
   - Confirm the package name before Play Store; changing it later means a new Android app entry in Firebase.
6. **Build → Cloud Messaging** is enabled with the project; FCM device tokens are wired in Phase 2 (owner Start GPS push).
7. Restart Expo after editing `.env`. The LOCAL DEMO banner disappears when Firebase values are present.

## Build the test APK (EAS) — next steps
1. Create a free Expo account at https://expo.dev, then:
```bash
npm install -g eas-cli   # or use npx eas-cli@latest
eas login
eas init                 # writes the real projectId into app.json (replaces REPLACE_WITH_EAS_PROJECT_ID)
```
2. Make sure `google-services.json` is in the project root and `.env` is filled.
3. Build a shareable APK:
```bash
eas build -p android --profile preview
```
4. EAS returns a download link/QR. Send the APK to friends on WhatsApp; they allow "install unknown apps" for WhatsApp/Files, install, and test.
5. Later: `eas build -p android --profile production` for Play Store AAB ($25 Google dev account).

## Honesty rules (carried from prototype)
- GPS follows the phone, not the vehicle; gaps visible to both sides, never invented location.
- Estimate labelled; difference to discuss, not theft.
- No secret tracking: owner Start GPS agreed at signup, rider sees ON DUTY and can stop.
- Mini-bus stays inside Bus. Driver signup invite-only.

## Phase 2 — Background GPS duty (bike first) ✅ code complete, needs dev/EAS build to prove
- `expo-location` + `expo-task-manager` + `expo-notifications` + AsyncStorage offline queue + `expo-battery`/`expo-network` duty log.
- Start/Stop duty in GPS screen. Permissions in order: notifications → foreground Precise location → background "Allow all the time" (Android sends user to Settings). Foreground service notification: **"OpenBook on duty"**.
- Background task (`src/gps/duty.ts`, registered in `index.ts`): screen-off fixes → counting engine → AsyncStorage queue → Firestore drain when network returns (`dutyPoints`, `journeys`, `gaps`, `dutyLogs`). Data off = counting continues, queue uploads later.
- Bike counting (`src/gps/counting.ts`, pure/tested): stop→move = pickup, move→still ≥90s + leg ≥250m = drop-off counted; still <90s = traffic, leg continues. Keke/taxi/bus: same engine, own thresholds/words (runs/hires/trips), marked `provisional` until Phase 3 route tuning.
- Gaps: no fix >3 min on duty, task errors, services off → visible gap record both sides. GPS off / app killed / phone off all infer as `no_fix` — explained, never invented location, never theft proof.
- Duty log: battery %/state start+end, network start+end, points, journeys, gaps, uploaded KB.
- Unread red dots: owner structure row → worker row → opening chat clears; driver Talk to boss dot for unread owner reply. (Demo store; Firestore read flags in Phase 1.5 wiring.)

### Expo Go vs dev/EAS build — honest
- Expo Go: UI + foreground location only. **Background location task and FCM push do NOT work in Expo Go on Android** (TaskManager unavailable there).
- Proof needs a development build (`eas build --profile development`) or preview APK (`eas build -p android --profile preview`), installed on a real phone.

### Tecno / Infinix / itel test steps (per phone)
1. Install APK, allow install-unknown-apps. Open OpenBook, join as bike driver (invite) or Switch profile demo.
2. GPS Map → Start duty → allow notifications, Precise + While using, then Location → **Allow all the time**.
3. Settings → Apps → OpenBook → Battery → **Unrestricted**; Phone Master → Autostart **on**; remove from sleeping/deep-sleeping apps; power saving off during test.
4. Confirm "OpenBook on duty" notification is showing. Screen off, phone in pocket.
5. Ride/walk: still 1 min → move ≥500m → traffic stop 30s → move → still ≥2 min. Expect **1 journey**. Repeat for 2nd.
6. Turn data off mid-duty, keep moving, turn data back on: queue count falls, journeys remain.
7. Turn GPS off 5 min on duty, back on: gap appears. Kill app from recents / restart phone: note whether counting resumes or gap shows (vendor power managers differ — record brand/model/Android).
8. Stop duty. Record battery % start/end, journeys counted vs real, gaps, stress. Compare per phone before owner trial.
