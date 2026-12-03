import { defineStore } from 'pinia'
import type { Category, MediaSummary, Tier, TierList } from '#shared/types/tierlist'
import { SAMPLE_NOVELS } from '~/utils/sampleData'
import { CATEGORY_LABELS, type TierPreset } from '~/utils/tierPresets'
import * as ops from '~/utils/tierlistOps'

/** The tierlist being edited. Persistence (IndexedDB through Dexie) comes in phase 1. */
export const useTierlistStore = defineStore('tierlist', () => {
  const list = ref<TierList>(ops.createTierList('novel'))
  const selectedItemId = ref<string | null>(null)
  /** Last action, read out by an aria-live region for screen reader users. */
  const announcement = ref('')

  const selectedItem = computed(() =>
    selectedItemId.value ? list.value.items[selectedItemId.value] ?? null : null)
  const itemCount = computed(() => Object.keys(list.value.items).length)

  // The modification date follows the content, whichever action or drag changed it.
  watch(
    () => [list.value.title, list.value.tiers, list.value.unrankedItemIds, list.value.items, list.value.settings],
    () => { list.value.updatedAt = new Date().toISOString() },
    { deep: true },
  )

  function containerName(container: ops.ContainerId): string {
    if (container === null) return 'Unranked'
    return `tier ${list.value.tiers.find(tier => tier.id === container)?.label || '(unnamed)'}`
  }

  function itemTitle(itemId: string): string {
    const item = list.value.items[itemId]
    return item ? ops.displayTitle(item.media, list.value.settings.titleLanguage) : 'Item'
  }

  function announceLocation(itemId: string) {
    const location = ops.locateItem(list.value, itemId)
    if (!location) return
    announcement.value = `${itemTitle(itemId)}: ${containerName(location.container)}, position ${location.index + 1}`
  }

  function moveItem(itemId: string, container: ops.ContainerId, index?: number) {
    if (ops.moveItem(list.value, itemId, container, index)) announceLocation(itemId)
  }

  /** Replace the ids of a tier or of the reserve; used by drag and drop (vue-draggable-plus v-model). */
  function setContainerItems(container: ops.ContainerId, itemIds: string[]) {
    const ids = ops.containerItems(list.value, container)
    if (ids) ids.splice(0, ids.length, ...itemIds)
  }

  function moveItemVertically(itemId: string, delta: -1 | 1) {
    if (ops.moveItemVertically(list.value, itemId, delta)) announceLocation(itemId)
  }

  function moveItemHorizontally(itemId: string, delta: -1 | 1) {
    if (ops.moveItemHorizontally(list.value, itemId, delta)) announceLocation(itemId)
  }

  function removeItem(itemId: string) {
    const title = itemTitle(itemId)
    if (!ops.removeItem(list.value, itemId)) return
    if (selectedItemId.value === itemId) selectedItemId.value = null
    announcement.value = `${title} removed`
  }

  function addMedia(media: MediaSummary): ops.AddMediaResult {
    const result = ops.addMedia(list.value, media)
    if (result.status === 'added') announcement.value = `${itemTitle(result.item.id)} added to Unranked`
    return result
  }

  function addTier(preset?: Partial<TierPreset>, index?: number): Tier {
    return ops.addTier(list.value, preset, index)
  }

  function removeTier(tierId: string) {
    ops.removeTier(list.value, tierId)
  }

  function clearTier(tierId: string) {
    const tier = list.value.tiers.find(t => t.id === tierId)
    if (!tier) return
    list.value.unrankedItemIds.push(...tier.itemIds.splice(0))
  }

  function moveTier(tierId: string, delta: -1 | 1) {
    ops.moveTier(list.value, tierId, delta)
  }

  function updateTier(tierId: string, patch: Partial<Pick<Tier, 'label' | 'color'>>) {
    const tier = list.value.tiers.find(t => t.id === tierId)
    if (tier) Object.assign(tier, patch)
  }

  function select(itemId: string | null) {
    selectedItemId.value = itemId
  }

  /** Start a new, empty list. A list holds a single category (decision Q2). */
  function reset(category: Category) {
    list.value = ops.createTierList(category)
    selectedItemId.value = null
    announcement.value = `New ${CATEGORY_LABELS[category]} tierlist`
  }

  function loadSample() {
    reset('novel')
    list.value.title = 'Light novels (sample)'
    for (const media of SAMPLE_NOVELS) ops.addMedia(list.value, media)
    announcement.value = `Sample loaded: ${SAMPLE_NOVELS.length} items in Unranked`
  }

  return {
    list, selectedItemId, selectedItem, itemCount, announcement,
    moveItem, setContainerItems, announceLocation, moveItemVertically, moveItemHorizontally, removeItem, addMedia,
    addTier, removeTier, clearTier, moveTier, updateTier, select, reset, loadSample, itemTitle,
  }
})
