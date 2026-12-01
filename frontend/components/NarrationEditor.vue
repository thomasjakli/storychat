<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { attach } from '../../shared/narration.ts';
import { t } from '../composables/useLocale.ts';
defineProps<{ label: string }>();
const model = defineModel<string>({ required: true });
const textarea = ref<HTMLTextAreaElement>(),
  button = ref<HTMLButtonElement>(),
  limited = ref(false);
onMounted(() => {
  if (textarea.value && button.value)
    attach(textarea.value, button.value, () => (limited.value = true));
});
</script>
<template>
  <label>
    {{ t(label) }}
    <textarea ref="textarea" v-model="model" required maxlength="8000" rows="6"></textarea>
  </label>
  <div class="narration-toolbar">
    <button ref="button" class="quiet" type="button">{{ t('Mark as narration') }}</button>
  </div>
  <p v-if="limited" class="form-error" role="alert">
    {{ t('This reply is too long to add narration markers.') }}
  </p>
</template>
