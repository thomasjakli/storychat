<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue';
import { t } from '../composables/useLocale.ts';
defineProps<{ title: string; busy?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
let previous: HTMLElement | null = null;
onMounted(() => {
  previous = document.activeElement as HTMLElement;
  dialog.value?.showModal();
});
onBeforeUnmount(() => {
  dialog.value?.close();
  if (previous?.isConnected) previous.focus({ preventScroll: true });
});
</script>
<template>
  <dialog
    ref="dialog"
    class="context-sheet"
    :aria-label="t(title)"
    @cancel.prevent="!busy && emit('close')"
  >
    <section class="create-form">
      <header class="dialog-heading">
        <h2>{{ t(title) }}</h2>
        <button
          class="quiet icon-button"
          type="button"
          :aria-label="t('Close')"
          :disabled="busy"
          @click="emit('close')"
        >
          ×
        </button>
      </header>
      <slot />
    </section>
  </dialog>
</template>
