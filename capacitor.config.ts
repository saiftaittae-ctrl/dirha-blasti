import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.dirhablasti.app',
  appName: 'Dirha Blasti',
  webDir: 'dist',
  // Set VITE_APP_URL to the deployed HTTPS app URL before syncing/building.
  ...(process.env.VITE_APP_URL ? { server: { url: process.env.VITE_APP_URL, cleartext: false } } : {}),
  android: { allowMixedContent: false },
};

export default config;
