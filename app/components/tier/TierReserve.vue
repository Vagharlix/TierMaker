<script setup lang="ts">
import { VueDraggable } from 'vue-draggable-plus'
import { ITEM_DRAG_OPTIONS } from '~/utils/dragOptions'
import { ITEM_SIZES } from '~/utils/tierPresets'

const store = useTierlistStore()
const minHeight = computed(() => `${ITEM_SIZES[store.list.settings.itemSize].height}px`)

const itemIds = computed({
  get: () => store.list.unrankedItemIds,
  set: ids => store.setContainerItems(null, ids),
})

function onDragEnd(event: { item: HTMLElement }) {
  if (event.item.dataset.itemId) store.announceLocation(event.item.dataset.itemId)
}
</script>

<template>
  <TierContextMenu>
    <section aria-labelledby="unranked-heading" class="flex min-h-0 flex-1 flex-col rounded-md border border-dashed border-accented">
      <header class="flex items-center justify-between px-3 py-2">
        <h2 id="unranked-heading" class="text-sm font-semibold">
          Unranked <span class="font-normal text-muted">({{ store.list.unrankedItemIds.length }})</span>
        </h2>
        <p class="hidden text-xs text-muted md:block">
          Drag covers into a tier, or press <UKbd value="1" />–<UKbd value="9" />
        </p>
      </header>
      <VueDraggable
        v-model="itemIds"
        v-bind="ITEM_DRAG_OPTIONS"
        class="flex min-h-0 flex-1 flex-wrap content-start overflow-y-auto px-1 pb-1"
        :style="{ minHeight }"
        data-container="unranked"
        aria-label="Unranked"
        role="group"
        @end="onDragEnd"
      >
        <TierItemCard v-for="id in store.list.unrankedItemIds" :key="id" :item-id="id" />
      </VueDraggable>
      <p v-if="!store.itemCount" class="px-3 pb-3 text-sm text-muted">
        Nothing to rank yet. Search for a work above, or import your list.
      </p>
    </section>
  </TierContextMenu>
</template>
