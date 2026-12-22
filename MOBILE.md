# Bolu mobile apps (iOS and Android)

The phone apps are the same Next.js frontend, built as a static bundle and
packaged with [Capacitor](https://capacitorjs.com). Every web feature works in
the apps, because it is the same code.

## How it fits together

- `npm run build:mobile` (in `frontend/`) builds the static bundle into `out/`
  and copies it into `frontend/android` and `frontend/ios`.
- Pages that used to have the id in the path now use a query string, so they
  can be built statically: `/group?id=5`, `/group/expenses?id=5`,
  `/join?code=ABC123`. The web build redirects the old `/groups/5` and
  `/join/ABC123` links.
- The app talks to the backend at `NEXT_PUBLIC_API_URL`. A phone cannot reach
  `localhost` on your laptop, so release builds must point at the hosted backend.
- Invite links shared from the app use `NEXT_PUBLIC_SITE_URL` (the public web
  address), because inside the app the page's own address is `localhost`.
- `src/app/components/NativeBridge.tsx` handles the Android back button and
  opens invite links inside the app. In the app, "Copy invite link" opens the
  phone's share sheet.

## Requirements

- Android: Android Studio, and **JDK 21** (`brew install openjdk@21`). Android
  Studio's bundled Java 17 is too old for Capacitor 9.
- iOS: Xcode with an iOS simulator runtime (Xcode > Settings > Components).
- Store releases: an Apple Developer account ($99/year) and a Google Play
  developer account ($25 once).

## Run on the Android emulator against your local backend

```bash
uvicorn backend.main:app --reload
```

```bash
cd frontend
export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
adb reverse tcp:8000 tcp:8000
NEXT_PUBLIC_API_URL=http://localhost:8000 npm run android
```

Debug builds allow plain `http://` (see `android/app/src/debug/AndroidManifest.xml`);
release builds only allow `https://`.

## Run on the iPhone simulator

```bash
cd frontend
NEXT_PUBLIC_API_URL=http://localhost:8000 npm run ios
```

The simulator shares your Mac's network, so `localhost:8000` reaches the local backend.

## App icon and splash screen

The source images are in `frontend/assets/`. After changing them, regenerate:

```bash
cd frontend
npx capacitor-assets generate --android --ios --iconBackgroundColor '#0f8a6e' --splashBackgroundColor '#0f8a6e'
```

## iCloud "file 2" copies

This project sits in an iCloud-synced Desktop folder. iCloud sometimes leaves
copies like `index 2.html` or `config 3.xml`, and Android refuses to build with
them. `npm run build:mobile` deletes them automatically
(`scripts/remove-sync-duplicates.sh`). Moving the project out of Desktop and
Documents (for example to `~/Projects/bolu`) avoids the problem entirely.

## Build against the hosted backend

```bash
cd frontend
NEXT_PUBLIC_API_URL=https://your-backend.onrender.com \
NEXT_PUBLIC_SITE_URL=https://your-site.vercel.app \
npm run build:mobile
npx cap open android   # or: npx cap open ios
```

Then build and sign the release from Android Studio or Xcode.

## Still to do before a store release

- Host the backend and database (see `DEPLOYMENT.md`).
- Add accounts/sign-in: today anyone with the API address can see all groups.
- Universal links / App Links, so tapping an invite link opens the app.
- Confirm the app id `kz.bolu.app` in `capacitor.config.ts` (it can't change
  after the first store upload).
