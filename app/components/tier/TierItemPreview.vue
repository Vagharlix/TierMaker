<script setup lang="ts">
import { PROVIDER_NAMES, sourceUrl } from '~/utils/providers'
import { displayTitle, locateItem } from '~/utils/tierlistOps'

const store = useTierlistStore()
const item = computed(() => store.selectedItem)
const media = computed(() => item.value?.media)
const title = computed(() => media.value ? displayTitle(media.value, store.list.settings.titleLanguage) : '')
const otherTitles = computed(() => {
  const t = media.value?.title
  if (!t) return []
  return [...new Set([t.english, t.romaji, t.native].filter((v): v is string => !!v && v !== title.value))]
})
const location = computed(() => item.value ? locateItem(store.list, item.value.id) : null)
const link = computed(() => media.value ? sourceUrl(media.value.ref, media.value.category) : null)
const facts = computed(() => {
  const m = media.value
  if (!m) return []
  return [m.format, m.year?.toString(), m.countryOfOrigin, m.isAdult ? '18+' : undefined].filter(Boolean) as string[]
})
</script>

<template>
  <section v-if="item && media" aria-label="Selected work" class="flex gap-4 rounded-md border border-default bg-elevated/50 p-3">
    <img
      :src="coverSrc(media.coverUrl)"
      :crossorigin="isCanvasSafe(media.coverUrl) ? 'anonymous' : undefined"
      alt=""
      class="h-36 w-24 shrink-0 rounded-sm object-cover sm:h-44 sm:w-30"
      :style="{ backgroundColor: media.coverColor }"
    >
    <div class="min-w-0 flex-1 space-y-2">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <h2 class="text-lg font-semibold leading-snug">
            {{ title }}
          </h2>
          <p v-for="other in otherTitles" :key="other" class="truncate text-sm text-muted">
            {{ other }}
          </p>
        </div>
        <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" aria-label="Close details" @click="store.select(null)" />
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        <UBadge v-for="fact in facts" :key="fact" :label="fact" color="neutral" variant="subtle" />
        <ULink v-if="link" :to="link" target="_blank" class="text-sm text-primary">
          View on {{ PROVIDER_NAMES[media.ref.provider] }}
          <UIcon name="i-lucide-external-link" class="inline size-3.5 align-[-2px]" />
        </ULink>
      </div>

      <div class="flex flex-wrap items-center gap-1" role="group" aria-label="Move to">
        <span class="mr-1 text-sm text-muted">Move to</span>
        <UButton
          v-for="tier in store.list.tiers"
          :key="tier.id"
          size="xs"
          :variant="location?.container === tier.id ? 'solid' : 'outline'"
          color="neutral"
          :label="tier.label || '(unnamed)'"
          @click="store.moveItem(item.id, tier.id)"
        />
        <UButton
          size="xs"
          :variant="location?.container === null ? 'solid' : 'outline'"
          color="neutral"
          label="Unranked"
          @click="store.moveItem(item.id, null)"
        />
        <UButton size="xs" color="error" variant="ghost" icon="i-lucide-trash-2" label="Remove" class="ml-auto" @click="store.removeItem(item.id)" />
      </div>
    </div>
  </section>
</template>
