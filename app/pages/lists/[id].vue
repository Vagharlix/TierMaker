<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { ItemSize, TitleLanguage } from '#shared/types/tierlist'
import { downloadListCsv, downloadListJson } from '~/utils/exportFile'
import { downloadBlob, exportTierListPng, fileNameFor } from '~/utils/exportPng'
import { CATEGORY_LABELS } from '~/utils/tierPresets'

const route = useRoute()
const store = useTierlistStore()
const toast = useToast()
const exporting = ref(false)
const includeUnranked = ref(false)
const importOpen = ref(false)

useHead({ title: () => (store.ready ? `${store.list.title} · TierMaker` : 'TierMaker') })

watch(() => route.params.id, id => store.open(String(id)), { immediate: true })
onBeforeRouteLeave(() => store.flush())

const sizeItems: { label: string, value: ItemSize }[] = [
  { label: 'Small', value: 'small' },
  { label: 'Medium', value: 'medium' },
  { label: 'Large', value: 'large' },
]
const languageItems: { label: string, value: TitleLanguage }[] = [
  { label: 'English', value: 'english' },
  { label: 'Romaji', value: 'romaji' },
  { label: 'Native', value: 'native' },
]

const saveLabel = computed(() => ({
  saved: 'Saved',
  pending: 'Saving…',
  saving: 'Saving…',
  error: 'Not saved',
})[store.saveState])

async function exportPng() {
  exporting.value = true
  try {
    const result = await exportTierListPng(store.list, { includeUnranked: includeUnranked.value })
    downloadBlob(result.blob, fileNameFor(store.list.title, 'png'))
    if (result.missingCovers) {
      toast.add({
        title: `${result.missingCovers} cover${result.missingCovers > 1 ? 's' : ''} could not be loaded`,
        description: 'They are drawn as a coloured box with the title.',
        color: 'warning',
      })
    }
  }
  catch (error) {
    toast.add({ title: 'Export failed', description: error instanceof Error ? error.message : String(error), color: 'error' })
  }
  finally {
    exporting.value = false
  }
}

/**
 * Sharing stays simple (no account, no server storage): a file to send. The .json file is the
 * tierlist itself, which the friend opens with "Import file"; the image is for showing it.
 */
const shareItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: 'Tierlist file (.json)',
      description: 'To send: your friend opens it with Import file, in My tierlists, and can edit it.',
      icon: 'i-lucide-file-json',
      onSelect: () => downloadListJson(store.list),
    },
    {
      label: 'Image (.png)',
      description: 'To post or send as a picture.',
      icon: 'i-lucide-image',
      disabled: !store.list.tiers.length,
      onSelect: () => void exportPng(),
    },
  ],
  [
    { label: 'Spreadsheet (.csv)', icon: 'i-lucide-sheet', onSelect: () => downloadListCsv(store.list) },
  ],
])
</script>

<template>
  <div>
    <AppHeader wide>
      <span
        v-if="store.ready"
        class="mr-2 flex items-center gap-1 text-xs"
        :class="store.saveState === 'error' ? 'text-error' : 'text-muted'"
        role="status"
        data-testid="save-state"
      >
        <UIcon :name="store.saveState === 'error' ? 'i-lucide-cloud-alert' : 'i-lucide-check'" class="size-3.5" />
        {{ saveLabel }}
      </span>
    </AppHeader>

    <main class="mx-auto max-w-screen-2xl space-y-4 px-4 py-4">
      <div v-if="store.status === 'loading' || store.status === 'idle'" class="space-y-2">
        <USkeleton class="h-10 w-1/2" />
        <USkeleton class="h-96" />
      </div>

      <UAlert
        v-else-if="store.status === 'missing' || store.status === 'error'"
        :color="store.status === 'missing' ? 'neutral' : 'error'"
        variant="subtle"
        :title="store.status === 'missing' ? 'This tierlist does not exist in this browser' : 'This tierlist could not be opened'"
        description="Lists are saved in the browser where they were made. Import its .json file to open it here."
        :actions="[{ label: 'My tierlists', to: '/lists', color: 'neutral', variant: 'outline' }]"
      />

      <template v-else>
        <div class="flex flex-wrap items-center gap-2">
          <UInput
            v-model="store.list.title"
            aria-label="Tierlist title"
            :maxlength="200"
            size="xl"
            variant="ghost"
            class="min-w-48 flex-1"
            :ui="{ base: 'font-semibold' }"
          />
          <UBadge :label="CATEGORY_LABELS[store.list.category]" color="primary" variant="subtle" />
        </div>

        <div class="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Tierlist actions">
          <UButton icon="i-lucide-plus" label="Add tier" color="neutral" variant="outline" @click="store.addTier()" />
          <UButton icon="i-lucide-import" label="Import list" color="neutral" variant="outline" @click="importOpen = true" />

          <UPopover>
            <UButton icon="i-lucide-settings-2" label="Display" color="neutral" variant="outline" />
            <template #content>
              <div class="w-64 space-y-3 p-3">
                <UFormField label="Cover size">
                  <USelect v-model="store.list.settings.itemSize" :items="sizeItems" class="w-full" />
                </UFormField>
                <UFormField label="Title language">
                  <USelect v-model="store.list.settings.titleLanguage" :items="languageItems" class="w-full" />
                </UFormField>
                <USwitch v-model="store.list.settings.showTitles" label="Show titles on covers" />
              </div>
            </template>
          </UPopover>

          <div class="ml-auto flex flex-wrap items-center gap-2">
            <USwitch v-model="includeUnranked" label="Include unranked" size="sm" />
            <UButton icon="i-lucide-image-down" label="Export image" :loading="exporting" :disabled="!store.list.tiers.length" @click="exportPng" />
            <UDropdownMenu :items="shareItems" :content="{ align: 'end' }" :ui="{ content: 'w-80', itemDescription: 'whitespace-normal' }">
              <UButton icon="i-lucide-share-2" label="Share" trailing-icon="i-lucide-chevron-down" color="neutral" variant="outline" />
            </UDropdownMenu>
          </div>
        </div>

        <!--
          Wide screens: the tiers on the left, and on the right a column that stays in view with
          the search, the details and Unranked, so that covers can be dragged at any time.
          Narrower windows stack them: search, details, tiers, then Unranked.
        -->
        <div class="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_26rem]">
          <TierBoard class="order-3 lg:order-1" />
          <div class="contents lg:sticky lg:top-4 lg:order-2 lg:flex lg:max-h-[calc(100dvh-2rem)] lg:flex-col lg:gap-4 lg:overflow-y-auto" data-testid="side-column">
            <SearchPanel class="order-1 lg:shrink-0" />
            <TierItemPreview class="order-2 lg:shrink-0" />
            <TierReserve class="order-4 lg:flex lg:min-h-48 lg:flex-1 lg:flex-col" />
          </div>
        </div>

        <details class="text-sm text-muted">
          <summary class="cursor-pointer">
            Keyboard shortcuts
          </summary>
          <ul class="mt-2 space-y-1 pl-4">
            <li><UKbd value="1" />–<UKbd value="9" /> move the focused cover to that tier, <UKbd value="0" /> back to Unranked</li>
            <li><UKbd value="alt" /> + arrows move it within or between tiers; arrows alone move the focus</li>
            <li><UKbd value="enter" /> shows its details, <UKbd value="delete" /> removes it; right-click opens the menu</li>
            <li><UKbd value="/" /> goes to the search box; on a result, <UKbd value="1" />–<UKbd value="9" /> adds it to that tier and <UKbd value="0" /> to Unranked</li>
          </ul>
        </details>
      </template>

      <ImportModal v-if="store.ready" v-model:open="importOpen" />

      <div class="sr-only" aria-live="polite" aria-atomic="true">
        {{ store.announcement }}
      </div>
    </main>
  </div>
</template>
