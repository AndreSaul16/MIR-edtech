import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    // React 19 Compiler: elimina la necesidad de useMemo/useCallback manuales.
    reactCompiler: true,
  },
  // El Service Worker se sirve desde /public o vía route; permitimos headers para PWA.
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};

export default nextConfig;
