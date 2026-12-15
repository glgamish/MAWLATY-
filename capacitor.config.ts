import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mawlaty.app',
  appName: 'Mawlaty',
  webDir: 'public',
  server: {
    url: 'http://192.168.1.9:3000', // 🔹 رابط جهازك المحلي (سنغيره لاحقاً إلى Vercel)
    cleartext: true // 🔹 مهم جداً للسماح باتصالات HTTP
  }
};

export default config;