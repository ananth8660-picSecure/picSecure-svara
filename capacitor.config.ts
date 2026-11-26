import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'in.picsecure.svara',
  appName: 'PicSecure Svara',
  webDir: 'www/browser',
  android: { backgroundColor: '#060d1c' },
  plugins: {
    // Live updates, self-hosted and manual: the app checks its own signed manifest (src/app/core/update.service.ts).
    // Empty URLs: no update checks, statistics or channel calls to any third-party server.
    CapacitorUpdater: {
      autoUpdate: false,
      updateUrl: '',
      statsUrl: '',
      channelUrl: '',
      appReadyTimeout: 15000,
      autoDeleteFailed: true,
      autoDeletePrevious: true,
      resetWhenUpdate: true,
      shakeMenu: false
    }
  }
};
export default config;
