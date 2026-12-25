# Dirha Blasti — Android APK preparation

This is the original React + Express application prepared for an Android wrapper using Capacitor.

## Important before building

This is not a standalone offline Android app. AI, media generation, workspace, and other `/api/...` features are provided by the Express server. Deploy the existing full-stack app to an HTTPS host first. Keep provider API keys on the server; never put them in the APK.

Set `VITE_APP_URL` to the deployed app URL before generating/syncing the Android project. The Android app will open the hosted app inside its WebView so same-origin `/api/...` requests reach the server.

## Generate Android project

Requirements: Node.js 20+, Android Studio, Android SDK, and a compatible JDK.

```bash
npm install
npm run build
npx cap add android
```

Set the deployed HTTPS URL, then sync and open Android Studio:

```bash
export VITE_APP_URL=https://YOUR-DEPLOYED-APP.example
npx cap sync android
npx cap open android
```

In Android Studio choose **Build > Build Bundle(s) / APK(s) > Build APK(s)**. The debug APK is normally created under `android/app/build/outputs/apk/debug/`.

For a release APK, configure a signing key in Android Studio and choose **Generate Signed Bundle / APK > APK**.

## Notes

- `VITE_APP_URL` must be the real HTTPS URL of the full Express + React app, not a static-only frontend host.
- Do not commit `.env` or provider secrets into the Android project.
- The environment used to prepare this archive does not include Android SDK/Gradle and could not download npm packages, so an APK binary could not be compiled here.


## Security scan fixes (December 2026)
- File names are reduced to a single allowlisted filename component and resolved only inside app-owned storage directories.
- Keyframe output paths use the same safe resolver.
- Log format strings are constant.
- Capacitor dependencies are aligned to v8.6.0 for the SwapLab build image.
