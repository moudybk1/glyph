import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  const base = process.env.VITE_BASE_PATH || '/';
  const siteUrl = (
    process.env.VITE_SITE_URL ||
    (base === '/' ? 'https://glyph.bayu9yoga2.workers.dev' : 'https://moudybk1.github.io/glyph')
  ).replace(/\/+$/, '');

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'glyph-site-url-html',
        transformIndexHtml(html) {
          return html.replace(/__GLYPH_SITE_URL__/g, siteUrl);
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        manifest: false,
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,json}'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
        },
      }),
    ],
    build: {
      target: 'es2022',
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'vendor-viem', test: /node_modules[\\/](viem|@noble|@scure|ox)/ },
              { name: 'vendor-qr', test: /node_modules[\\/](html5-qrcode|qrcode)/ },
              { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|motion|framer-motion)/ },
            ],
          },
        },
      },
    },
  };
});
