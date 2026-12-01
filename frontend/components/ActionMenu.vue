<script setup lang="ts">
import { ref } from 'vue';
defineProps<{ label?: string; summaryClass?: string }>();
const menu = ref<HTMLDetailsElement>();
function activate(event: MouseEvent) {
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (!button || button.disabled || !menu.value) return;
  // Close before the action runs so dialogs restore focus to the visible trigger.
  menu.value.open = false;
  menu.value.querySelector('summary')?.focus({ preventScroll: true });
}
</script>
<template>
  <details ref="menu" class="action-menu">
    <summary :class="summaryClass" :aria-label="label"><slot name="summary" /></summary>
    <div class="action-menu-list" @click.capture="activate"><slot /></div>
  </details>
</template>
