<script setup lang="ts">
/**
 * Every cover <img> goes through this component, so a given URL is always requested in the
 * same CORS mode. The AniList CDN only sends CORS headers when the request carries an Origin:
 * if one page loads a cover without `crossorigin` and another with it, the browser may reuse
 * the first (non-CORS) response and block the second, which breaks the canvas export.
 */
const props = defineProps<{ url: string }>()

const src = computed(() => coverSrc(props.url))
const crossorigin = computed(() => (isCanvasSafe(props.url) ? 'anonymous' : undefined))
</script>

<template>
  <img :src="src" :crossorigin="crossorigin" alt="" draggable="false" decoding="async">
</template>
