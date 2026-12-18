import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mawlaty.app',
  appName: 'Mawlaty',
  webDir: 'public',
  server: {
    url: 'https://mawlaty.vercel.app',
    cleartext: false
  }
};

export default config;