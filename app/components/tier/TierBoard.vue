<script setup lang="ts">
import type { ContextMenuItem } from '@nuxt/ui'

const store = useTierlistStore()

/** Item under the pointer when the context menu was opened; null on empty space. */
const menuItemId = ref<string | null>(null)

function onContextMenu(event: MouseEvent) {
  const element = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-item-id]')
  menuItemId.value = element?.dataset.itemId ?? null
}

const menuItems = computed<ContextMenuItem[][]>(() => {
  const id = menuItemId.value
  if (!id) {
    return [[{ label: 'Add tier', icon: 'i-lucide-plus', onSelect: () => store.addTier() }]]
  }
  const tierEntries: ContextMenuItem[] = store.list.tiers.map((tier, index) => ({
    label: tier.label || '(unnamed)',
    kbds: index < 9 ? [String(index + 1)] : undefined,
    onSelect: () => store.moveItem(id, tier.id),
  }))
  return [
    [{ type: 'label', label: store.itemTitle(id) }],
    [
      { label: 'Show details', icon: 'i-lucide-info', kbds: ['enter'], onSelect: () => store.select(id) },
      {
        label: 'Move to',
        icon: 'i-lucide-move',
        children: [tierEntries, [{ label: 'Unranked', kbds: ['0'], onSelect: () => store.moveItem(id, null) }]],
      },
    ],
    [{ label: 'Remove', icon: 'i-lucide-trash-2', color: 'error', kbds: ['delete'], onSelect: () => store.removeItem(id) }],
  ]
})
</script>

<template>
  <UContextMenu :items="menuItems">
    <div class="space-y-4" @contextmenu.capture="onContextMenu">
      <div class="overflow-hidden rounded-md border border-default" role="group" aria-label="Tiers">
        <TierRow v-for="(tier, index) in store.list.tiers" :key="tier.id" :tier-id="tier.id" :index="index" />
        <p v-if="!store.list.tiers.length" class="p-4 text-sm text-muted">
          No tiers. Add one from the toolbar.
        </p>
      </div>
      <TierReserve />
    </div>
  </UContextMenu>
</template>
