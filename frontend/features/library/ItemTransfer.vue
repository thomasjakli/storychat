<script setup lang="ts">
import { ref } from 'vue';
import type {
  Definition,
  ItemPreview,
  LibraryKind,
  TransferLimits,
} from '../../../shared/contracts.ts';
import { errorMessage } from '../../../shared/errors.ts';
import ModalDialog from '../../components/ModalDialog.vue';
import { useApplication } from '../../composables/useApplication.ts';
import { t } from '../../composables/useLocale.ts';
const props = defineProps<{ kind: LibraryKind }>(),
  emit = defineEmits<{ imported: [record: Definition] }>(),
  app = useApplication();
const input = ref<HTMLInputElement>(),
  preview = ref<ItemPreview | null>(null),
  value = ref<unknown>(),
  busy = ref(false),
  error = ref('');
let version = 0;
async function select(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  const current = ++version,
    valid = app.navigation.capture();
  try {
    const limits = await app.api.request<TransferLimits>('/api/transfer-limits');
    if (file.size > limits.itemBytes) throw Error('This file is too large.');
    const data: unknown = JSON.parse(await file.text());
    const result = await app.api.request<ItemPreview>('/api/items/preview', 'POST', data);
    if (current !== version || !valid()) return;
    if (result.type !== (props.kind === 'characters' ? 'character' : 'persona'))
      throw Error('Choose a file for this library type.');
    value.value = data;
    preview.value = result;
    error.value = '';
  } catch (e) {
    if (current === version) app.notify(errorMessage(e), true);
  } finally {
    if (input.value) input.value.value = '';
  }
}
async function confirm() {
  busy.value = true;
  const current = version,
    valid = app.navigation.capture();
  try {
    const result = await app.api.request<{ data: Definition }>(
      '/api/items/import',
      'POST',
      value.value,
    );
    if (current === version && valid()) {
      preview.value = null;
      emit('imported', result.data);
      app.notify('Library item imported.');
    }
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <button class="quiet" @click="input?.click()">
    {{ t(kind === 'characters' ? 'Import character' : 'Import persona') }}
  </button>
  <input ref="input" type="file" accept=".json,application/json" hidden @change="select" />
  <ModalDialog
    v-if="preview"
    title="Import preview"
    :busy="busy"
    @close="
      preview = null;
      version++;
    "
  >
    <p>{{ t('This adds a new library item. Existing items and stories stay unchanged.') }}</p>
    <p class="badge">{{ t(preview.status === 'draft' ? 'Draft' : 'Ready') }}</p>
    <img
      v-if="preview.thumbnail && /^data:image\/webp;base64,/.test(preview.thumbnail)"
      class="item-preview-picture"
      :src="preview.thumbnail"
      :alt="t('Cover preview')"
    />
    <div v-for="(field, key) in preview.data" :key="key" class="item-preview">
      <template
        v-if="
          !['id', 'version', 'cover', 'focalPoint'].includes(String(key)) &&
          field !== '' &&
          field !== null
        "
      >
        <h3>{{ t(String(key)[0].toUpperCase() + String(key).slice(1)) }}</h3>
        <p class="character-prose" data-content>
          {{
            Array.isArray(field)
              ? field.join(', ')
              : typeof field === 'object'
                ? JSON.stringify(field)
                : field
          }}
        </p>
      </template>
    </div>
    <p v-if="error" class="form-error" role="alert">{{ t(error) }}</p>
    <button class="primary" :disabled="busy" @click="confirm">
      {{ t('Import as new item') }}
    </button>
  </ModalDialog>
</template>
