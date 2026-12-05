<script setup lang="ts">
useHead({ title: 'About · TierMaker' })

const sources = [
  {
    name: 'AniList',
    url: 'https://anilist.co',
    use: 'Anime, manga, manhwa, manhua and light novel search, details and covers; import of public AniList lists.',
    terms: 'https://docs.anilist.co/guide/terms-of-use',
  },
  {
    name: 'MangaUpdates',
    url: 'https://www.mangaupdates.com',
    use: 'Web novel search, details and covers.',
    terms: 'https://api.mangaupdates.com',
  },
  {
    name: 'RanobeDB',
    url: 'https://ranobedb.org',
    use: 'Light novel search, details and covers. Data under the Open Database License (ODbL), used for non-commercial purposes.',
    terms: 'https://ranobedb.org/about',
  },
  {
    name: 'MyAnimeList',
    url: 'https://myanimelist.net',
    use: 'Import of the list export file that you download from MyAnimeList; covers of imported works.',
    terms: 'https://myanimelist.net/about/terms_of_use',
  },
]
</script>

<template>
  <div>
    <AppHeader />
    <main class="mx-auto max-w-3xl space-y-8 px-4 py-8">
      <section class="space-y-3">
        <h1 class="text-3xl font-bold">
          About TierMaker
        </h1>
        <p>
          TierMaker makes personal tierlists of anime, manga, manhwa / manhua / webtoons and light / web novels.
          It is free, has no ads and needs no account.
        </p>
      </section>

      <section class="space-y-3">
        <h2 class="text-xl font-semibold">
          Your data
        </h2>
        <ul class="list-disc space-y-1 pl-5">
          <li>Your tierlists are saved in your browser (IndexedDB) and never sent to our server. Clearing the site's data deletes them: export them (.json) to keep a copy.</li>
          <li>Searches and AniList imports are sent from your browser to AniList. Web novel and light novel searches, and their summaries, go through this site to MangaUpdates and RanobeDB, without any information about you.</li>
          <li>A MyAnimeList export file is read in your browser: only the ids of its works are sent to AniList, to find their covers and titles.</li>
          <li>Covers from MangaUpdates and RanobeDB are relayed and cached by this site so that they can be drawn in exported images.</li>
          <li>There are no cookies, no analytics and no trackers.</li>
        </ul>
      </section>

      <section class="space-y-3">
        <h2 class="text-xl font-semibold">
          Data sources and credits
        </h2>
        <p class="text-muted">
          Titles, summaries and covers come from these sites. Covers and descriptions belong to their respective owners.
        </p>
        <ul class="space-y-3">
          <li v-for="source in sources" :key="source.name" class="rounded-md border border-default p-3">
            <p class="font-semibold">
              <ULink :to="source.url" target="_blank" class="text-primary">
                {{ source.name }}
              </ULink>
            </p>
            <p class="text-sm">
              {{ source.use }}
            </p>
            <ULink :to="source.terms" target="_blank" class="text-xs text-muted underline">
              Terms
            </ULink>
          </li>
        </ul>
        <p class="text-sm text-muted">
          TierMaker is not affiliated with, endorsed by or sponsored by any of these sites.
        </p>
      </section>
    </main>
  </div>
</template>
