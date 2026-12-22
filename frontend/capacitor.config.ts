import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Change this before the first App Store / Play Store upload if you prefer
  // another id. It cannot be changed after the app is published.
  appId: 'kz.bolu.app',
  appName: 'Bolu',
  // Output of `npm run build:mobile` (Next.js static export).
  webDir: 'out',
  plugins: {
    // Send fetch() through the native HTTP stack, so requests to the API are
    // not blocked by CORS or by http:// (cleartext) rules inside the WebView.
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
