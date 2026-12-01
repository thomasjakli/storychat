<script setup lang="ts">
const confirm = (message: string) => window.confirm(message);
import { computed, ref, watch } from 'vue';
import type { LoreEntry, Story } from '../../../shared/contracts.ts';
import { errorMessage } from '../../../shared/errors.ts';
import { requestId } from '../../composables/useStory.ts';
import ModalDialog from '../../components/ModalDialog.vue';
import { t } from '../../composables/useLocale.ts';
export interface LoreDraft extends LoreEntry {
  revision: number;
}
const props = defineProps<{
    story: Story;
    drafts: Map<string, LoreDraft>;
    save: (id: string, data: unknown, remove: boolean) => Promise<Story>;
  }>(),
  emit = defineEmits<{ close: [] }>();
const editor = ref<LoreDraft>({
    id: requestId(),
    title: '',
    text: '',
    revision: props.story.revision,
  }),
  busy = ref(false),
  error = ref('');
const entries = computed(() => {
  const all = new Map(props.story.lore.map((e) => [e.id, e]));
  for (const [id, draft] of props.drafts) all.set(id, draft);
  return [...all.values()];
});
function remember() {
  const e = editor.value,
    saved = props.story.lore.find((s) => s.id === e.id);
  if (saved ? saved.title === e.title && saved.text === e.text : !e.title && !e.text)
    props.drafts.delete(e.id);
  else props.drafts.set(e.id, { ...e });
}
watch(editor, remember, { deep: true, flush: 'sync' });
function select(entry?: LoreEntry) {
  remember();
  editor.value = entry
    ? { ...entry, revision: props.story.revision, ...props.drafts.get(entry.id) }
    : { id: requestId(), title: '', text: '', revision: props.story.revision };
  error.value = '';
}
async function submit(remove = false, id = editor.value.id) {
  remember();
  if (remove && !props.story.lore.some((e) => e.id === id)) {
    props.drafts.delete(id);
    select();
    return;
  }
  busy.value = true;
  try {
    const e = props.drafts.get(id) ?? editor.value;
    const updated = await props.save(
      id,
      remove
        ? { revision: e.revision }
        : { revision: e.revision, title: e.title.trim(), text: e.text.trim() },
      remove,
    );
    props.drafts.delete(id);
    for (const draft of props.drafts.values()) draft.revision = updated.revision;
    editor.value = { id: requestId(), title: '', text: '', revision: updated.revision };
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <ModalDialog
    title="Story lore"
    :busy="busy"
    @close="
      remember();
      emit('close');
    "
  >
    <div id="lore-list">
      <div v-for="entry in entries" :key="entry.id" class="lore-row">
        <div class="lore-identity">
          <strong data-content>{{ entry.title || t('Untitled lore') }}</strong>
          <span class="lore-status">{{ t(drafts.has(entry.id) ? 'Draft' : 'Saved') }}</span>
        </div>
        <button class="quiet" :disabled="busy" @click="select(entry)">
          {{ t('Edit') }}
        </button>
        <button
          class="quiet"
          :disabled="busy"
          @click="confirm(t('Remove this lore?')) && submit(true, entry.id)"
        >
          {{ t('Remove') }}
        </button>
      </div>
    </div>
    <form id="lore-form" @submit.prevent="submit()">
      <label>
        {{ t('Title') }}
        <input id="lore-title" v-model="editor.title" required maxlength="100" :disabled="busy" />
      </label>
      <label>
        {{ t('Background') }}
        <textarea
          id="lore-text"
          v-model="editor.text"
          required
          maxlength="12000"
          rows="10"
          :disabled="busy"
        ></textarea>
      </label>
      <p class="hint">{{ editor.text.length }} / 12000</p>
      <p v-if="error" class="form-error" role="alert">{{ t(error) }}</p>
      <div class="lore-actions">
        <button class="primary" :disabled="busy">{{ t('Save lore') }}</button>
        <button type="button" class="quiet" :disabled="busy" @click="select()">
          {{ t('New entry') }}
        </button>
      </div>
    </form>
  </ModalDialog>
</template>
