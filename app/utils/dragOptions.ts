/**
 * SortableJS options shared by every tier and by the Unranked pool.
 *
 * `forceFallback` makes SortableJS emulate dragging with pointer events instead of the native
 * HTML5 drag and drop API: mouse, touch and pen then behave the same, the dragged cover follows
 * the pointer instead of a browser-generated ghost image, and automated browser tests can drive
 * it (they cannot drive native drag and drop reliably).
 */
export const ITEM_DRAG_OPTIONS = {
  group: 'items',
  animation: 150,
  // Touch: hold briefly before dragging so the page can still scroll with a swipe.
  delay: 150,
  delayOnTouchOnly: true,
  touchStartThreshold: 4,
  forceFallback: true,
  // The dragged clone lives in <body> so `overflow: hidden` on the board cannot clip it.
  fallbackOnBody: true,
  // A few pixels of movement before a drag starts, so a click still selects the cover.
  fallbackTolerance: 3,
  ghostClass: 'tier-ghost',
  dragClass: 'tier-dragging',
} as const

/** Whole tiers, dragged by their handle only, so that covers keep their own drag. */
export const TIER_DRAG_OPTIONS = {
  group: 'tiers',
  handle: '.tier-handle',
  animation: 150,
  forceFallback: true,
  fallbackOnBody: true,
  fallbackTolerance: 3,
  ghostClass: 'tier-ghost',
  dragClass: 'tier-dragging',
} as const
