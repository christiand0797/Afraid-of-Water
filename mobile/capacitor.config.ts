import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.christiand0797.pawsitive',
  appName: 'Pawsitive',
  webDir: 'www',
  backgroundColor: '#f6efe6',
  plugins: {
    // The Worker API does not send CORS headers. Native HTTP keeps the login
    // and state sync working from capacitor://localhost without changing it.
    CapacitorHttp: {
      enabled: true,
    },
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#f6efe6',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
  },
};

export default config;
