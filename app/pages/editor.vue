<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Category, ItemSize, TitleLanguage } from '#shared/types/tierlist'
import { downloadBlob, exportTierListPng, fileNameFor } from '~/utils/exportPng'
import { CATEGORY_LABELS } from '~/utils/tierPresets'

useHead({ title: 'Editor · TierMaker' })

const store = useTierlistStore()
const toast = useToast()
const exporting = ref(false)
const includeUnranked = ref(false)

function confirmDiscard(): boolean {
  return !store.itemCount || window.confirm('This replaces the current tierlist. Continue?')
}

const newListItems = computed<DropdownMenuItem[]>(() =>
  (Object.keys(CATEGORY_LABELS) as Category[]).map(category => ({
    label: CATEGORY_LABELS[category],
    onSelect: () => confirmDiscard() && store.reset(category),
  })))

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

function loadSample() {
  if (confirmDiscard()) store.loadSample()
}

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
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-4 px-4 py-4">
    <header class="flex flex-wrap items-center gap-2">
      <NuxtLink to="/" class="mr-2 text-lg font-bold">
        TierMaker
      </NuxtLink>
      <UInput
        v-model="store.list.title"
        aria-label="Tierlist title"
        :maxlength="100"
        size="lg"
        variant="ghost"
        class="min-w-48 flex-1 font-semibold"
      />
      <UBadge :label="CATEGORY_LABELS[store.list.category]" color="primary" variant="subtle" />
      <UColorModeButton />
    </header>

    <div class="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Tierlist actions">
      <UDropdownMenu :items="newListItems">
        <UButton icon="i-lucide-file-plus" label="New list" color="neutral" variant="outline" trailing-icon="i-lucide-chevron-down" />
      </UDropdownMenu>
      <UButton icon="i-lucide-flask-conical" label="Load sample" color="neutral" variant="outline" @click="loadSample" />
      <UButton icon="i-lucide-plus" label="Add tier" color="neutral" variant="outline" @click="store.addTier()" />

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

      <div class="ml-auto flex items-center gap-3">
        <USwitch v-model="includeUnranked" label="Include unranked" size="sm" />
        <UButton icon="i-lucide-image-down" label="Export PNG" :loading="exporting" :disabled="!store.list.tiers.length" @click="exportPng" />
      </div>
    </div>

    <TierItemPreview />
    <TierBoard />

    <details class="text-sm text-muted">
      <summary class="cursor-pointer">
        Keyboard shortcuts
      </summary>
      <ul class="mt-2 space-y-1 pl-4">
        <li><UKbd value="1" />–<UKbd value="9" /> move the focused cover to that tier, <UKbd value="0" /> back to Unranked</li>
        <li><UKbd value="alt" /> + arrows move it within or between tiers; arrows alone move the focus</li>
        <li><UKbd value="enter" /> shows its details, <UKbd value="delete" /> removes it; right-click opens the menu</li>
      </ul>
    </details>

    <div class="sr-only" aria-live="polite" aria-atomic="true">
      {{ store.announcement }}
    </div>
  </div>
</template>
