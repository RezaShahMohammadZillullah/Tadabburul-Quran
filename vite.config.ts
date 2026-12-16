import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const ACTIVE_SRC_IMAGES = new Set([
  'sanctuary_hero_banner_1795241307868.jpg',
  'quran_sanctuary_backdrop_1795241308205.jpg',
]);

export default defineConfig(() => {
  const rootDir = import.meta.dirname;
  const basePath = (process.env.VITE_BASE_PATH || '/').replace(/\/?$/, '/');
  const isStagingDeployment = process.env.VITE_STAGING_DEPLOYMENT === 'true';
  return {
    base: basePath,
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'academy-staging-metadata',
        transformIndexHtml(html) {
          if (!isStagingDeployment) return html;
          let output = html
            .replace(/<title>[\s\S]*?<\/title>/, '<title>Tadabburul Quran Academy | Vartex Engineering</title>')
            .replace(/<meta\s+name="description"[\s\S]*?\/>/, '<meta name="description" content="Tadabburul Quran Academy — secure Hifz learning, student progress, live audio classes and academy administration by Vartex Engineering." />')
            .replace(/<meta\s+name="keywords"[\s\S]*?\/>/, '')
            .replace(/<meta\s+property="og:[^"]+"[\s\S]*?\/>/g, '')
            .replace(/<meta\s+name="twitter:[^"]+"[\s\S]*?\/>/g, '')
            .replace(/<noscript>[\s\S]*?<\/noscript>/, '<noscript><main><h1>Tadabburul Quran Academy</h1><p>Please enable JavaScript to use the Academy portal.</p></main></noscript>')
            .replace(/<meta\s+name="robots"[^>]*\/>/, '<meta name="robots" content="noindex, nofollow, noarchive" />')
            .replace(/\s*<link rel="canonical"[^>]*\/>/, '')
            .replace(/\s*<link rel="alternate"[^>]*\/>/g, '')
            .replace(/\s*<meta property="og:[^"]*"[^>]*\/>/g, '')
            .replace(/\s*<meta name="twitter:[^"]*"[^>]*\/>/g, '')
            .replace(/\s*<meta name="keywords"[^>]*\/>/, '')
            .replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, '')
            .replace(/<meta name="apple-mobile-web-app-title"[^>]*\/>/, '<meta name="apple-mobile-web-app-title" content="Tadabbur Academy" />');
          return output.replace('</head>', '<meta name="application-name" content="Tadabburul Quran Academy" />\n  </head>');
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'tadabbur-logo.png',
          'vartex-icon.png',
          'vartex-apps-icon.png',
          'Features-and-Settings-Guide.pdf',
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'sw-notifications.js',
        ],
        manifest: {
          id: basePath,
          name: isStagingDeployment ? 'Tadabburul Quran Academy · Vartex Engineering' : 'Tadabburul Quran · তাদাব্বুরুল কুরআন',
          short_name: isStagingDeployment ? 'Tadabbur Academy' : 'Tadabburul Quran',
          description: isStagingDeployment
            ? 'Secure Hifz learning and academy administration by Vartex Engineering.'
            : 'কুরআন, হিফজ ও দৈনন্দিন ইবাদত সঙ্গী — Vartex Engineering কর্তৃক নির্মিত অফলাইন কুরআন, হিফজুল কুরআন, কেবলা কম্পাস ও নামাজের সময়সূচি অ্যাপ।',
          lang: 'bn',
          dir: 'ltr',
          theme_color: '#065F46',
          background_color: '#07110E',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: basePath,
          scope: basePath,
          categories: ['books', 'education', 'lifestyle'],
          shortcuts: [
            {
              name: 'কোরআন পড়ুন',
              short_name: 'কোরআন',
              url: `${basePath}?openTab=quran`,
              icons: [{src: `${basePath}pwa-192x192.png`, sizes: '192x192', type: 'image/png'}],
            },
            {
              name: 'হিফজুল কুরআন',
              short_name: 'হিফজ',
              url: `${basePath}?openTab=hifz`,
              icons: [{src: `${basePath}pwa-192x192.png`, sizes: '192x192', type: 'image/png'}],
            },
          ],
          icons: [
            {
              src: `${basePath}pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${basePath}pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${basePath}pwa-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          importScripts: [`${basePath}sw-notifications.js`],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallbackDenylist: [
            /^\/audio\//,
            /^\/asma-audio\//,
            /^\/asma-bn-audio\//,
            /^\/rabbana-audio\//,
            /^\/bn-audio\//,
            /^\/azkar-audio\//,
            /^\/demo-bn\//,
            /^\/downloads\//,
            /\.(?:mp3|wav|ogg|m4a|zip|pdf|json|xml|txt|md)$/i,
          ],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff,woff2,pdf}'],
          globIgnores: [
            '**/downloads/**',
            '**/asma-audio/**',
            '**/asma-bn-audio/**',
            '**/rabbana-audio/**',
            '**/assets/aistudio/**',
            '**/*.zip',
            '**/vartex_quran_icon_*',
            '**/tadabbur_logo_*',
            '**/tadabbur_green_dome_logo_*',
          ],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: /\/data\/quran-search-index\.json$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'quran-search-index-cache',
                expiration: {
                  maxEntries: 2,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/(?:asma-audio|asma-bn-audio|rabbana-audio|demo-bn\/v1)\/.*\.mp3$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'dua-asma-audio-cache',
                expiration: {
                  maxEntries: 340,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/api\.quran\.com\/api\/v4\/.*/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'quran-api-cache',
                networkTimeoutSeconds: 5,
                expiration: {
                  maxEntries: 500,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/(audio\.qurancdn\.com|verses\.quran\.com|download\.quranicaudio\.com)\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'quran-audio-cache',
                expiration: {
                  maxEntries: 150,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      // Copies actively used src/assets/images into the build outDir without bloating the pack with old drafts.
      (() => {
        let resolvedOutDir = path.resolve(rootDir, 'dist');
        return {
          name: 'copy-unbundled-src-assets',
          apply: 'build' as const,
          configResolved(config: {build: {outDir: string}}) {
            resolvedOutDir = path.resolve(rootDir, config.build.outDir || 'dist');
          },
          closeBundle(error?: Error): void {
            if (error) {
              return;
            }
            const srcImagesDir = path.resolve(rootDir, 'src/assets/images');
            const distImagesDir = path.resolve(resolvedOutDir, 'src/assets/images');
            if (fs.existsSync(resolvedOutDir) && fs.existsSync(srcImagesDir)) {
              fs.mkdirSync(distImagesDir, {recursive: true});
              for (const fileName of ACTIVE_SRC_IMAGES) {
                const srcFile = path.join(srcImagesDir, fileName);
                if (fs.existsSync(srcFile)) {
                  fs.copyFileSync(srcFile, path.join(distImagesDir, fileName));
                }
              }
            }
          },
        };
      })(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
