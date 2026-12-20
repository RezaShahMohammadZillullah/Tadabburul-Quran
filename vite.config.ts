import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {buildCoachingConfig} from './src/config/institution';
import {transformCoachingHtml} from './src/config/coachingHtml';

const ACTIVE_SRC_IMAGES = new Set([
  'sanctuary_hero_banner_1795241307868.jpg',
  'quran_sanctuary_backdrop_1795241308205.jpg',
]);

export default defineConfig(({mode}) => {
  const rootDir = import.meta.dirname;
  const isCoaching = mode === 'coaching';
  const env = loadEnv(mode, rootDir, 'VITE_');
  const coachingCfg = buildCoachingConfig({
    nameBn: env.VITE_INSTITUTION_NAME_BN,
    nameEn: env.VITE_INSTITUTION_NAME_EN,
    taglineBn: env.VITE_INSTITUTION_TAGLINE_BN,
    taglineEn: env.VITE_INSTITUTION_TAGLINE_EN,
    brandColor: env.VITE_BRAND_COLOR,
    defaultLanguage: env.VITE_DEFAULT_LANGUAGE,
  });
  const basePath = (process.env.VITE_BASE_PATH || '/').replace(/\/?$/, '/');
  return {
    base: basePath,
    plugins: [
      react(),
      tailwindcss(),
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
          name: isCoaching ? `${coachingCfg.name.en} · ${coachingCfg.name.bn}` : 'Tadabburul Quran · তাদাব্বুরুল কুরআন',
          short_name: isCoaching ? coachingCfg.name.en : 'Tadabburul Quran',
          description: isCoaching
            ? `${coachingCfg.tagline.bn} — ${coachingCfg.tagline.en}`
            : 'কুরআন, হিফজ ও দৈনন্দিন ইবাদত সঙ্গী — Vartex Engineering কর্তৃক নির্মিত অফলাইন কুরআন, হিফজুল কুরআন, কেবলা কম্পাস ও নামাজের সময়সূচি অ্যাপ।',
          lang: isCoaching ? coachingCfg.defaultLanguage : 'bn',
          dir: 'ltr',
          theme_color: isCoaching ? coachingCfg.brandColor : '#065F46',
          background_color: '#07110E',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: basePath,
          scope: basePath,
          categories: isCoaching ? ['education'] : ['books', 'education', 'lifestyle'],
          shortcuts: isCoaching ? [] : [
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
      // Coaching builds replace the Quran SEO/branding head with the institute's own.
      {
        name: 'coaching-html-head',
        transformIndexHtml(html: string) {
          return isCoaching ? transformCoachingHtml(html, coachingCfg) : html;
        },
      },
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
