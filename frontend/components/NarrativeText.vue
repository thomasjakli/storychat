<script setup lang="ts">
import { computed } from 'vue';
import { parse } from '../../shared/narration.ts';
const props = defineProps<{ text: string }>();
const parts = computed(() =>
  parse(props.text)
    .map((p) => ({ ...p, text: p.text.replace(/^\n+|\n+$/g, '') }))
    .filter((p) => p.text.trim()),
);
</script>
<template>
  <div class="message-text" data-content>
    <span
      v-for="(part, index) in parts"
      :key="index"
      :class="part.narration ? 'narration-span narration-block' : 'speech-block'"
    >
      {{ part.text }}
    </span>
  </div>
</template>
