import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';

function version(): string {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  let court = sha ? sha.slice(0, 7) : '';
  if (!court) {
    try {
      court = execSync('git rev-parse --short HEAD').toString().trim();
    } catch {
      court = 'local';
    }
  }
  const jour = new Date().toISOString().slice(0, 10);
  return `${court} · ${jour}`;
}

export default defineConfig({
  root: 'app',
  publicDir: 'public',
  define: { __VERSION__: JSON.stringify(version()) },
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  plugins: [
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg,glb,mp3,ogg,webp,jpg}'] },
      manifest: {
        name: 'EscapeMau',
        short_name: 'EscapeMau',
        description: "Jeu d'escape room en 3D : trouve, assemble, actionne.",
        lang: 'fr',
        start_url: '/',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#0e0c09',
        theme_color: '#0e0c09',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-masque-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
