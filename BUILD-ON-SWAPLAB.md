# Dirha Blasti - SwapLab Android build note

The SwapLab log showed that its builder skipped the normal `npm run build`
step (Pre-built web assets mode), then Capacitor failed because `./dist`
did not exist.

This package adds an npm `postinstall` lifecycle script:

    "postinstall": "vite build"

That generates the Vite production web assets in `dist/` immediately after
npm dependencies are installed, before the builder runs `npx cap add android`
or Capacitor sync. The normal `build` script remains `vite build`.

For a local build, run:

    npm install --legacy-peer-deps
    npm run build
    npx cap sync android

Then build the APK from the Android project. This package does not contain a
prebuilt APK. Server-side AI/media features still require the backend to be
deployed and configured with the required environment variables.
