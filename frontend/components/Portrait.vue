<script setup lang="ts">
import type { DefinitionSummary } from '../../shared/contracts.ts';
defineProps<{ record: DefinitionSummary; thumbnail?: boolean }>();
</script>
<template>
  <div class="portrait" :class="{ 'character-placeholder': !record.cover }">
    <img
      v-if="record.cover"
      class="character-cover"
      alt=""
      loading="lazy"
      :src="'/api/media/' + encodeURIComponent(record.cover) + (thumbnail ? '/thumbnail' : '')"
      :style="{
        objectPosition: `${(record.focalPoint?.x ?? 0.5) * 100}% ${(record.focalPoint?.y ?? 0.5) * 100}%`,
      }"
    />
    <span v-else aria-hidden="true">✦</span>
  </div>
</template>
