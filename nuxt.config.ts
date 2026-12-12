// https://nuxt.com/docs/api/configuration/nuxt-config
import { SECURITY_HEADERS } from './shared/utils/securityHeaders'

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',

  modules: ['@nuxt/ui', '@pinia/nuxt', '@vueuse/nuxt', '@nuxt/eslint'],

  css: ['~/assets/css/main.css'],

  devtools: { enabled: false },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'TierMaker',
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
      meta: [{ name: 'description', content: 'Personal tierlists for anime, manga, manhwa and light novels. No account needed.' }],
    },
  },

  // Fonts are self-hosted through @fontsource (see main.css): no request to a font CDN.
  ui: { fonts: false },

  // Icons come from the locally installed @iconify-json/lucide set, never from the Iconify API.
  icon: {
    serverBundle: { collections: ['lucide'] },
    clientBundle: { scan: true },
    fallbackToApi: false,
  },

  routeRules: {
    '/': { prerender: true },
    '/about': { prerender: true },
    // Lists live in IndexedDB and are drawn on <canvas>: browser-only rendering.
    '/lists': { ssr: false },
    '/lists/**': { ssr: false },
    '/editor': { redirect: '/lists' },
  },

  // Security headers on every response. Production only: the dev server (Vite) loads code in ways
  // this policy would block.
  $production: {
    routeRules: {
      '/**': { headers: { ...SECURITY_HEADERS } },
    },
  },

  runtimeConfig: {
    // NUXT_IMAGE_CACHE_MAX_MB: size cap of the cover cache on disk (oldest images deleted first).
    imageCacheMaxMb: 1024,
    // NUXT_TRUST_PROXY=true behind a reverse proxy, so the rate limits see each visitor's address.
    trustProxy: false,
  },

  typescript: {
    strict: true,
  },

  nitro: {
    preset: 'node-server',
    storage: {
      // Disk cache for proxied cover images (mount this folder as a Docker volume).
      'img-cache': { driver: 'fs', base: './.data/img-cache' },
      // Search results kept for an hour (defineCachedFunction). The default in-memory store never
      // forgets an entry; this one keeps the most recent 20 MB.
      'cache': { driver: 'lru-cache', max: 5000, maxSize: 20 * 1024 * 1024 },
    },
  },

  eslint: {
    config: { stylistic: false },
  },
})
