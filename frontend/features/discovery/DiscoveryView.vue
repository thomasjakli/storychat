<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { discoveryFields, MAX_DISCOVERY_IDEA_LENGTH } from '../../../shared/discovery.ts';
import type {
  DiscoveryFields,
  DiscoveryPackage,
  DiscoveryRequest,
  DiscoveryShelf,
} from '../../../shared/discovery.ts';
import type { Story } from '../../../shared/contracts.ts';
import { ApiError, errorMessage } from '../../../shared/errors.ts';
import ModalDialog from '../../components/ModalDialog.vue';
import { useApplication } from '../../composables/useApplication.ts';
import { locale, t } from '../../composables/useLocale.ts';
import { requestId } from '../../services/requestId.ts';

const app = useApplication();
const current = app.navigation.capture();
type Item = DiscoveryShelf['items'][number];
const shelf = ref<DiscoveryShelf | null>(null);
const selected = ref<Item | null>(null);
const fields = ref<DiscoveryFields | null>(null);
const savedFields = ref('');
const hasDraft = ref(false);
const setupDraft = (id: string) => 'discovery-setup:' + id;
const dirty = computed(() =>
  fields.value ? JSON.stringify(fields.value) !== savedFields.value : hasDraft.value,
);
watch(
  fields,
  (value) => {
    if (!value || !selected.value || !current()) return;
    const key = setupDraft(selected.value.id);
    if (dirty.value) app.drafts.write(key, { ...value });
    else app.drafts.clear(key);
  },
  { deep: true, flush: 'post' },
);
const personaId = ref('');
const personaName = ref('');
const busy = ref(false);
const error = ref('');
const loadError = ref('');
const refreshError = ref('');
const submitting = ref(false);
const requestDraft = 'discovery-request';
const reconciling = ref(
  app.drafts.read<{ id: string; language: 'en' | 'de'; idea?: string }>(requestDraft),
);
const ideaDraft = 'discovery-idea';
const ideaDialog = ref(false);
const ideaText = ref(app.drafts.read<string>(ideaDraft) ?? '');
watch(ideaText, (value) => {
  if (!current()) return;
  if (value) app.drafts.write(ideaDraft, value);
  else app.drafts.clear(ideaDraft);
});
const heading = ref<HTMLElement>();
const editor = ref<HTMLFieldSetElement>();
let timer: ReturnType<typeof setTimeout>;
let loadSequence = 0;
const labels: Record<keyof DiscoveryFields, string> = {
  title: 'Story title',
  characterName: 'Character name',
  hook: 'Character hook',
  genre: 'Genre',
  expectations: 'Content expectations',
  premise: 'Premise',
  role: 'What your character knows',
  situation: 'Opening situation',
  definition: 'Character history and personality',
  intro: 'Story introduction',
  opening: 'Opening scene',
  background: 'Fixed background and who knows it',
  beliefs: 'Character beliefs and motivations',
  directions: 'Possible directions',
};
const expandedFields = ['definition', 'background', 'beliefs', 'directions'] as const;
const editFields = [
  ...new Set([...expandedFields, ...Object.keys(discoveryFields)]),
] as (keyof DiscoveryFields)[];
const editRows: Partial<Record<keyof DiscoveryFields, number>> = {
  definition: 9,
  background: 6,
  beliefs: 6,
  directions: 6,
};
async function load() {
  const sequence = ++loadSequence;
  loadError.value = '';
  try {
    const result = await app.api.request<DiscoveryShelf>('/api/discovery?language=' + locale.value);
    if (!current() || sequence !== loadSequence) return;
    shelf.value = result;
    if (result.request?.status === 'pending') schedulePoll(result.request.id);
  } catch (e) {
    if (current() && sequence === loadSequence) loadError.value = errorMessage(e);
  }
}
watch(locale, load);
onMounted(async () => {
  await load();
  if (current() && reconciling.value) await poll(reconciling.value.id);
});
onBeforeUnmount(() => clearTimeout(timer));
function clearRequest(id: string) {
  if (reconciling.value?.id !== id) return;
  reconciling.value = null;
  app.drafts.clear(requestDraft);
}
function schedulePoll(id: string) {
  clearTimeout(timer);
  if (current()) timer = setTimeout(() => void poll(id), 750);
}
async function poll(id: string) {
  try {
    const value = await app.api.request<{ request: DiscoveryRequest | null }>(
      '/api/discovery/batches/' + id,
    );
    if (!current()) return;
    if (!value.request) {
      refreshError.value = 'Discovery was not accepted. Try again when ready.';
      return;
    }
    clearRequest(id);
    refreshError.value = '';
    if (value.request.status === 'pending') {
      if (shelf.value) shelf.value.request = value.request;
      schedulePoll(id);
    } else await load();
  } catch {
    if (!current()) return;
    refreshError.value = 'Reconnect to check the discovery request.';
  }
}
async function generate(idea?: string) {
  if (!shelf.value?.available || submitting.value) return;
  if (shelf.value.request?.status === 'pending') {
    if (refreshError.value) await poll(shelf.value.request.id);
    return;
  }
  submitting.value = true;
  refreshError.value = '';
  const { id, ...input } = reconciling.value ?? {
    id: requestId(),
    language: locale.value,
    ...(idea === undefined ? {} : { idea }),
  };
  reconciling.value = { id, ...input };
  app.drafts.write(requestDraft, reconciling.value);
  try {
    const { request } = await app.api.request<{ request: DiscoveryRequest }>(
      '/api/discovery/batches/' + id,
      'POST',
      input,
    );
    if (!current()) return;
    shelf.value.request = request;
    clearRequest(id);
    schedulePoll(id);
  } catch (e) {
    if (!current()) return;
    if (e instanceof ApiError && e.status > 0) {
      clearRequest(id);
      refreshError.value = errorMessage(e);
    } else await poll(id);
  } finally {
    submitting.value = false;
  }
}
async function submitIdea() {
  const idea = ideaText.value.trim();
  if (
    !idea ||
    !shelf.value?.available ||
    submitting.value ||
    reconciling.value ||
    shelf.value.request?.status === 'pending'
  )
    return;
  ideaDialog.value = false;
  void generate(idea);
  await nextTick();
  if (current()) heading.value?.focus({ preventScroll: true });
}
function preview(item: Item) {
  selected.value = item;
  fields.value = null;
  hasDraft.value = !!app.drafts.read(setupDraft(item.id));
  personaId.value = '';
  personaName.value = '';
  error.value = '';
}
function close() {
  selected.value = null;
  error.value = '';
}
function discardSetup() {
  if (!selected.value || !fields.value) return;
  app.drafts.clear(setupDraft(selected.value.id));
  hasDraft.value = false;
  fields.value = JSON.parse(savedFields.value);
}
async function act(action: 'reveal' | 'save' | 'start' | 'keep' | 'unkeep' | 'dismiss') {
  if (!selected.value || busy.value) return;
  const path = '/api/discovery/' + selected.value.id;
  busy.value = true;
  error.value = '';
  try {
    if (action === 'start') {
      const story = await app.api.request<Story>(path + '/start', 'POST', {
        personaId: personaId.value,
        personaName: personaName.value,
      });
      if (current()) app.navigate('story/' + story.id);
    } else if (action === 'keep' || action === 'unkeep' || action === 'dismiss') {
      await app.api.request(path + '/disposition', 'PUT', { action });
      if (action === 'dismiss') close();
      else if (selected.value) selected.value.kept = action === 'keep';
      await load();
      if (action === 'dismiss' && current()) heading.value?.focus({ preventScroll: true });
    } else {
      const {
        id,
        version: _version,
        ...editable
      } = await app.api.request<DiscoveryPackage>(
        path,
        action === 'save' ? 'PUT' : 'GET',
        action === 'save' ? fields.value : undefined,
      );
      savedFields.value = JSON.stringify(editable);
      fields.value =
        action === 'reveal'
          ? (app.drafts.read<DiscoveryFields>(setupDraft(id)) ?? editable)
          : editable;
      if (action === 'save') {
        app.drafts.clear(setupDraft(id));
        hasDraft.value = false;
        selected.value = { ...selected.value, ...editable, id };
        await load();
      }
    }
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
    if (action === 'reveal' && fields.value) {
      await nextTick();
      const firstField = editor.value?.querySelector('textarea');
      if (firstField) {
        firstField.focus();
        firstField.setSelectionRange(0, 0);
        firstField.scrollTop = 0;
      }
    }
  }
}
</script>

<template>
  <section class="library discovery-view">
    <div class="section-heading library-heading">
      <h1 ref="heading" tabindex="-1">{{ t('Discover') }}</h1>
    </div>
    <p v-if="!shelf && !loadError" role="status">{{ t('Opening your notebook…') }}</p>
    <p v-if="loadError" class="form-error" role="alert">{{ t(loadError) }}</p>
    <button v-if="loadError" class="quiet" @click="load">{{ t('Try again') }}</button>
    <div v-if="shelf" class="discovery-refresh">
      <div class="discovery-actions">
        <button
          class="primary"
          :disabled="
            !shelf.available || submitting || (shelf.request?.status === 'pending' && !refreshError)
          "
          @click="generate()"
        >
          {{
            t(
              refreshError && shelf.request?.status === 'pending'
                ? 'Check discovery request'
                : refreshError && reconciling
                  ? 'Try again'
                  : 'Find me three new stories',
            )
          }}
        </button>
        <button
          class="quiet"
          :disabled="
            !shelf.available || submitting || !!reconciling || shelf.request?.status === 'pending'
          "
          @click="ideaDialog = true"
        >
          {{ t('Create from an idea') }}
        </button>
      </div>
      <p v-if="!shelf.available" class="hint">
        {{ t('A ChatGPT connection is needed to find new stories.') }}
      </p>
      <p v-else-if="submitting || shelf.request?.status === 'pending'" role="status">
        {{ t('Looking for new stories…') }}
      </p>
      <p v-if="refreshError" class="form-error" role="alert">{{ t(refreshError) }}</p>
      <p
        v-else-if="shelf.request?.status === 'failed' || shelf.request?.status === 'interrupted'"
        role="status"
      >
        {{
          t(
            shelf.request.error === 'discovery_timeout'
              ? 'Story discovery took too long. Your previous stories are still here.'
              : 'Discovery did not finish. You can try again.',
          )
        }}
      </p>
    </div>
    <p v-if="shelf && !shelf.items.length">{{ t('No story starters available.') }}</p>
    <div v-if="shelf" class="discovery-list">
      <article v-for="item in shelf.items" :key="item.id" class="discovery-entry">
        <p class="hint" data-content>{{ item.genre }}</p>
        <h2 data-content>{{ item.title }}</h2>
        <p data-content>{{ item.characterName }} · {{ item.hook }}</p>
        <p data-content>{{ item.premise }}</p>
        <button class="quiet" @click="preview(item)">{{ t('Preview story') }}</button>
        <span v-if="item.kept" class="hint">{{ t('Kept') }}</span>
      </article>
    </div>
  </section>
  <ModalDialog
    v-if="ideaDialog"
    class="discovery-idea"
    title="Create from an idea"
    @close="ideaDialog = false"
  >
    <form @submit.prevent="submitIdea">
      <label>
        {{ t('Your story idea') }}
        <textarea
          v-model="ideaText"
          autofocus
          aria-describedby="discovery-idea-hint"
          :maxlength="MAX_DISCOVERY_IDEA_LENGTH"
          :placeholder="
            t('A reserved lighthouse keeper on an island where the tide never comes in.')
          "
          rows="4"
          required
        />
      </label>
      <p id="discovery-idea-hint" class="hint">
        {{ t('A few words about a character, personality, or setting are enough.') }}
      </p>
      <button class="primary" :disabled="!ideaText.trim()">
        {{ t('Generate one story') }}
      </button>
    </form>
  </ModalDialog>
  <ModalDialog
    v-if="selected"
    class="discovery-preview"
    title="Preview story"
    :busy="busy"
    @close="close"
  >
    <h3 data-content>{{ selected.title }}</h3>
    <dl class="discovery-details">
      <template v-for="key in ['expectations', 'role', 'situation'] as const" :key="key">
        <dt>{{ t(labels[key]) }}</dt>
        <dd data-content>{{ selected[key] }}</dd>
      </template>
    </dl>
    <button v-if="!fields" class="quiet" :disabled="busy" @click="act('reveal')">
      {{ t('Reveal spoilers and edit') }}
    </button>
    <form v-else @submit.prevent="act('save')">
      <fieldset ref="editor" :disabled="busy">
        <legend>{{ t('Story setup and spoilers') }}</legend>
        <label v-for="key in editFields" :key="key">
          {{ t(labels[key]) }}
          <textarea
            v-model="fields[key]"
            :maxlength="discoveryFields[key]"
            :rows="editRows[key] ?? (discoveryFields[key] <= 120 ? 1 : 3)"
            required
          />
        </label>
        <button class="quiet">{{ t('Save story setup') }}</button>
        <button v-if="dirty" type="button" class="quiet" @click="discardSetup">
          {{ t('Discard draft') }}
        </button>
      </fieldset>
    </form>
    <p v-if="dirty" class="hint">{{ t('Save your setup changes before starting.') }}</p>
    <form @submit.prevent="!dirty && act('start')">
      <fieldset :disabled="busy || !!dirty">
        <legend>{{ t('Who are you in this story?') }}</legend>
        <label>
          {{ t('Persona') }}
          <select v-model="personaId">
            <option value="">{{ t('Use a name for this story') }}</option>
            <option
              v-for="p in app.library.value.personas.filter((p) => !p.archived)"
              :key="p.id"
              :value="p.id"
            >
              {{ p.name }}
            </option>
          </select>
        </label>
        <label v-if="!personaId">
          {{ t('Persona name') }}
          <input v-model="personaName" maxlength="100" required />
        </label>
        <button class="primary">{{ t('Start story') }}</button>
      </fieldset>
    </form>
    <p v-if="error" class="form-error" role="alert">{{ t(error) }}</p>
    <div class="entry-actions">
      <button
        class="quiet"
        :disabled="busy || !!dirty"
        @click="act(selected.kept ? 'unkeep' : 'keep')"
      >
        {{ t(selected.kept ? 'Remove from kept' : 'Keep for later') }}
      </button>
      <button class="quiet" :disabled="busy || !!dirty" @click="act('dismiss')">
        {{ t('Dismiss story starter') }}
      </button>
    </div>
  </ModalDialog>
</template>
