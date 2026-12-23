import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.mirvisual',
  appName: 'MIR visual',
  webDir: 'dist',
  plugins: { SystemBars: { initialViewportFitValueHint: 'cover' } },
};

export default config;
