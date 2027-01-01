<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue';
import type { DefinitionSummary } from '../../../shared/contracts.ts';
import { errorMessage } from '../../../shared/errors.ts';
import ModalDialog from '../../components/ModalDialog.vue';
import { useApplication } from '../../composables/useApplication.ts';
import { t } from '../../composables/useLocale.ts';

const props = defineProps<{
  currentName: string;
  blocked: boolean;
  save: (personaId: string) => Promise<unknown>;
}>();
const emit = defineEmits<{ close: [] }>();
const app = useApplication();
const personas = ref<DefinitionSummary[]>([]);
const personaId = ref('');
const loading = ref(true);
const loadError = ref('');
const saveError = ref('');
const saving = ref(false);
const saveButton = ref<HTMLButtonElement>();

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    const library = await app.refreshLibrary();
    personas.value = library.personas.filter((persona) => !persona.archived);
  } catch (error) {
    loadError.value = errorMessage(error);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

async function submit() {
  if (!personaId.value || props.blocked || saving.value) return;
  saving.value = true;
  saveError.value = '';
  try {
    await props.save(personaId.value);
    emit('close');
  } catch (error) {
    saveError.value = errorMessage(error);
  } finally {
    saving.value = false;
    if (saveError.value) {
      await nextTick();
      if (document.activeElement === document.body) saveButton.value?.focus();
    }
  }
}
</script>

<template>
  <ModalDialog class="persona-dialog" title="Player persona" :busy="saving" @close="emit('close')">
    <p class="hint current-persona">
      {{ t('Current persona') }}
      <strong data-content>{{ currentName }}</strong>
    </p>
    <p v-if="loading" class="hint" role="status">{{ t('Loading library personas…') }}</p>
    <template v-else-if="loadError">
      <p class="form-error" role="alert">{{ t(loadError) }}</p>
      <button class="quiet" type="button" @click="load">{{ t('Try again') }}</button>
    </template>
    <p v-else-if="!personas.length" class="hint">
      {{ t('Create a persona in the library to choose it here.') }}
    </p>
    <form v-else class="persona-picker" @submit.prevent="submit">
      <label>
        {{ t('Library persona') }}
        <select
          v-model="personaId"
          required
          :disabled="saving"
          :title="personas.find((persona) => persona.id === personaId)?.name"
        >
          <option value="" disabled>{{ t('Choose a persona') }}</option>
          <option v-for="persona in personas" :key="persona.id" :value="persona.id">
            {{ persona.name }}
          </option>
        </select>
      </label>
      <p class="hint">
        {{ t('This story saves a copy for future replies. Earlier messages keep their labels.') }}
      </p>
      <p v-if="blocked" class="hint" role="status">
        {{ t('Finish the current reply or thought before saving.') }}
      </p>
      <p v-if="saveError" class="form-error" role="alert">{{ t(saveError) }}</p>
      <button ref="saveButton" class="primary" :disabled="!personaId || blocked || saving">
        {{ t('Save persona') }}
      </button>
    </form>
  </ModalDialog>
</template>

<style scoped>
.persona-dialog :deep(.dialog-heading h2) {
  font-size: 1.4rem;
}
.current-persona {
  overflow-wrap: anywhere;
}
.current-persona strong {
  display: block;
}
.persona-picker {
  display: grid;
  justify-items: start;
  gap: 10px;
}
.persona-picker label {
  width: 100%;
  min-width: 0;
}
.persona-picker select {
  text-overflow: ellipsis;
}
.persona-picker .primary {
  transition: none;
}
</style>
