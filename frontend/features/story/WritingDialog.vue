<script setup lang="ts">
import { reactive, ref } from 'vue';
import type { WritingControls } from '../../../shared/contracts.ts';
import { errorMessage } from '../../../shared/errors.ts';
import ModalDialog from '../../components/ModalDialog.vue';
import { t } from '../../composables/useLocale.ts';
const props = defineProps<{
    controls: WritingControls;
    save: (controls: WritingControls) => Promise<unknown>;
    size: number;
  }>(),
  emit = defineEmits<{ close: []; persona: []; size: [value: number] }>();
const form = reactive({ ...props.controls }),
  busy = ref(false),
  error = ref('');
const sizes = [85, 100, 115, 130, 150];
const tones = ['Natural', 'Warm', 'Playful', 'Serious', 'Romantic'];
async function submit() {
  busy.value = true;
  try {
    await props.save({ ...form });
    emit('close');
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <ModalDialog class="story-settings" title="Story settings" :busy="busy" @close="emit('close')">
    <button class="quiet" type="button" :disabled="busy" @click="emit('persona')">
      {{ t('Player persona') }}
    </button>
    <form id="controls-form" @submit.prevent="submit">
      <label>
        {{ t('Tone') }}
        <select v-model="form.tone">
          <option v-for="tone in [...new Set([...tones, form.tone])]" :key="tone" :value="tone">
            {{ t(tone) }}
          </option>
        </select>
      </label>
      <label>
        {{ t('Narrative detail') }}
        <select v-model="form.detail">
          <option value="minimal">{{ t('Minimal') }}</option>
          <option value="balanced">{{ t('Balanced') }}</option>
          <option value="rich">{{ t('Rich') }}</option>
        </select>
      </label>
      <label>
        {{ t('Response length') }}
        <select v-model="form.length">
          <option value="short">{{ t('Short') }}</option>
          <option value="medium">{{ t('Medium') }}</option>
          <option value="long">{{ t('Long') }}</option>
        </select>
      </label>
      <p class="hint">
        {{
          t(
            'Character behavior and boundaries take priority. Tone shapes compatible atmosphere; detail and length guide description, not how much the character must speak.',
          )
        }}
      </p>
      <p v-if="error" class="form-error" role="alert">{{ t(error) }}</p>
      <button class="primary" :disabled="busy">{{ t('Save preferences') }}</button>
    </form>
    <details class="chat-reading">
      <summary>{{ t('Reading preferences') }}</summary>
      <div class="reading-buttons">
        <button
          class="quiet"
          :disabled="size <= 85"
          @click="emit('size', sizes[Math.max(0, sizes.indexOf(size) - 1)])"
        >
          {{ t('Decrease text size') }}
        </button>
        <span>{{ size }}%</span>
        <button
          class="quiet"
          :disabled="size >= 150"
          @click="emit('size', sizes[Math.min(sizes.length - 1, sizes.indexOf(size) + 1)])"
        >
          {{ t('Increase text size') }}
        </button>
        <button class="quiet" @click="emit('size', 100)">{{ t('Reset to default') }}</button>
      </div>
    </details>
  </ModalDialog>
</template>

<style scoped>
.story-settings :deep(.dialog-heading h2) {
  font-size: 1.4rem;
  overflow-wrap: anywhere;
}
</style>
