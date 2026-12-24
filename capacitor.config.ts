import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.myinsurepath.os',
  appName: 'SurePath',
  webDir: 'dist',
  // v2.8.21 — eksplisit: WebView Android tidak boleh pinch-zoom (komplain
  // owner "di app masih bisa di zoom"). Default Capacitor 6+ memang false,
  // tapi kebijakan "app terasa native" disematkan di sini agar tidak
  // bergantung pada default upstream; lock runtime (services/appViewport.ts)
  // tetap lapisan keduanya.
  android: {
    zoomEnabled: false,
  },
  // v2.67.0 — iOS. The pages already lay themselves out under the notch with
  // viewport-fit=cover and env(safe-area-inset-*), so the WebView must not add
  // its own inset on top (that would leave a double gap).
  ios: {
    contentInset: 'never',
    // Long-press link previews make a web page out of the app; the screens
    // have their own actions.
    allowsLinkPreview: false,
  },
  plugins: {
    // Hidden by services/nativeBridge.ts once React has painted; the timer is
    // only the fallback if the app fails to start.
    SplashScreen: {
      launchShowDuration: 3000,
      launchAutoHide: true,
      backgroundColor: '#FFFFFF',
      showSpinner: false,
    },
  },
};

export default config;
