// https://nuxt.com/docs/api/configuration/nuxt-config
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

  typescript: {
    strict: true,
  },

  nitro: {
    preset: 'node-server',
    storage: {
      // Disk cache for proxied cover images (mount this folder as a Docker volume).
      'img-cache': { driver: 'fs', base: './.data/img-cache' },
    },
  },

  eslint: {
    config: { stylistic: false },
  },
})
