<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import type {
  CharacterPage,
  Definition,
  DefinitionSummary,
  LibraryKind,
} from '../../../shared/contracts.ts';
import { errorMessage } from '../../../shared/errors.ts';
import { createEpoch } from '../../../shared/navigation.ts';
import ActionMenu from '../../components/ActionMenu.vue';
import Portrait from '../../components/Portrait.vue';
import NarrativeText from '../../components/NarrativeText.vue';
import { useApplication } from '../../composables/useApplication.ts';
import { t, locale } from '../../composables/useLocale.ts';
import DefinitionEditor from './DefinitionEditor.vue';
import ItemTransfer from './ItemTransfer.vue';
import { downloadJson } from '../../services/download.ts';
const props = defineProps<{ kind: LibraryKind; detail?: Definition | null }>(),
  emit = defineEmits<{ createStory: [selection: { characterId?: string; personaId?: string }] }>(),
  app = useApplication();
const isCharacter = computed(() => props.kind === 'characters');
const defaults = {
  q: '',
  category: '',
  tag: '',
  gender: '',
  sort: 'recent',
  archived: 'active',
  favorites: false,
  offset: 0,
};
const filters = reactive({
  ...defaults,
  ...app.drafts.read<typeof defaults>('filters:' + props.kind),
});
const page = ref<CharacterPage>({ items: [], total: 0, offset: 0, limit: 24, hasMore: false }),
  busy = ref(false),
  editor = ref<Definition | null | false>(false),
  epoch = createEpoch();
const related = ref(false);
const personas = computed(() =>
  app.library.value.personas
    .filter(
      (p) =>
        (filters.archived === 'all' || !!p.archived === (filters.archived === 'archived')) &&
        p.name.toLocaleLowerCase().includes(filters.q.toLocaleLowerCase()),
    )
    .sort((a, b) => a.name.localeCompare(b.name)),
);
const records = computed(() => (isCharacter.value ? page.value.items : personas.value));
const details = computed(() => {
  const d = props.detail;
  if (!d) return [];
  return isCharacter.value
    ? [
        ['Intro', d.intro],
        ['Opening scene', d.opening],
        ['Character definition', d.definition],
        [
          'Gender',
          t(
            {
              woman: 'Woman',
              man: 'Man',
              nonbinary: 'Nonbinary',
              other: 'Other',
              unspecified: 'Unspecified',
            }[d.gender ?? 'unspecified'],
          ),
        ],
        ['Pronouns', d.pronouns],
        ['Category', d.category],
      ]
    : [
        ['Persona details', d.definition],
        ['Likes', d.likes],
        ['Dislikes', d.dislikes],
        ['Age', d.age == null ? '' : String(d.age)],
        [
          'Gender',
          t(
            {
              woman: 'Woman',
              man: 'Man',
              nonbinary: 'Nonbinary',
              other: 'Other',
              unspecified: 'Unspecified',
            }[d.gender ?? 'unspecified'],
          ),
        ],
      ];
});
async function load(reset = false) {
  if (!isCharacter.value) return;
  if (reset) filters.offset = 0;
  epoch.invalidate();
  const current = epoch.capture(),
    valid = app.navigation.capture();
  busy.value = true;
  try {
    const params = new URLSearchParams(Object.entries(filters).map(([k, v]) => [k, String(v)]));
    params.set('limit', '24');
    const result = await app.api.request<CharacterPage>('/api/characters?' + params);
    if (current() && valid()) page.value = result;
  } catch (e) {
    if (current()) app.notify(errorMessage(e), true);
  } finally {
    if (current()) busy.value = false;
  }
}
async function action(record: DefinitionSummary, operation: string) {
  if (
    operation === 'delete' &&
    !confirm(t('Delete this library definition? Existing story snapshots remain unchanged.'))
  )
    return;
  const valid = app.navigation.capture();
  try {
    await app.api.request(
      '/api/' + props.kind + '/' + record.id + (operation === 'duplicate' ? '/duplicate' : ''),
      operation === 'delete' ? 'DELETE' : operation === 'duplicate' ? 'POST' : 'PATCH',
      operation === 'archive'
        ? { archived: !record.archived }
        : operation === 'favorite'
          ? { favorite: !record.favorite }
          : operation === 'duplicate'
            ? {}
            : undefined,
    );
    if (!valid()) return;
    await app.refreshLibrary();
    if (props.detail) app.navigate(props.kind);
    else await load();
  } catch (e) {
    app.notify(errorMessage(e), true);
  }
}
async function saved(record: Definition) {
  editor.value = false;
  await app.refreshLibrary();
  app.navigate((isCharacter.value ? 'character/' : 'persona/') + record.id);
}
async function exportRecord(record: DefinitionSummary) {
  try {
    downloadJson(
      await app.api.request('/api/' + props.kind + '/' + record.id + '/export'),
      'storychat-' + props.kind.slice(0, -1) + '.json',
    );
  } catch (e) {
    app.notify(errorMessage(e), true);
  }
}
function open(record: DefinitionSummary) {
  app.drafts.write('scroll:' + props.kind, scrollY);
  app.navigate((isCharacter.value ? 'character/' : 'persona/') + record.id);
}
watch(filters, () => app.drafts.write('filters:' + props.kind, { ...filters }), { deep: true });
watch(
  () => props.detail,
  () => (related.value = false),
);
onMounted(async () => {
  await load();
  await nextTick();
  if (!props.detail) window.scrollTo(0, app.drafts.read<number>('scroll:' + props.kind) ?? 0);
});
onBeforeUnmount(() => epoch.invalidate());
</script>
<template>
  <section
    :id="
      detail
        ? isCharacter
          ? 'character-view'
          : 'persona-view'
        : isCharacter
          ? 'characters-view'
          : 'personas-view'
    "
    class="library"
  >
    <template v-if="detail">
      <button class="quiet" @click="app.navigate(kind)">
        ← {{ t(isCharacter ? 'Characters' : 'Personas') }}
      </button>
      <Portrait
        v-if="detail.cover"
        :record="detail"
        :class="isCharacter ? 'character-detail-cover' : 'persona-detail-cover'"
      />
      <h1 data-content>{{ detail.name }}</h1>
      <p class="lede" data-content>{{ detail.subtitle }}</p>
      <p class="hint" data-content>{{ detail.tags?.join(' · ') }}</p>
      <div class="character-actions">
        <button
          class="primary"
          :disabled="detail.archived || detail.draft"
          @click="
            emit('createStory', isCharacter ? { characterId: detail.id } : { personaId: detail.id })
          "
        >
          {{ t(isCharacter ? 'Start new story' : 'Use in new story') }}
        </button>
        <button v-if="isCharacter" class="quiet" @click="related = !related">
          {{ t('Continue story') }}
        </button>
        <button class="quiet" @click="editor = detail">{{ t('Edit') }}</button>
        <ActionMenu>
          <template #summary>
            {{ t(isCharacter ? 'More character actions' : 'More persona actions') }}
          </template>
          <button class="quiet" @click="exportRecord(detail)">
            {{ t(isCharacter ? 'Export character' : 'Export persona') }}
          </button>
          <button class="quiet" @click="action(detail, 'duplicate')">
            {{ t('Duplicate') }}
          </button>
          <button class="quiet" @click="action(detail, 'archive')">
            {{ t(detail.archived ? 'Unarchive' : 'Archive') }}
          </button>
          <button class="danger" @click="action(detail, 'delete')">{{ t('Delete') }}</button>
        </ActionMenu>
      </div>
      <p v-if="detail.draft" class="hint">
        {{
          t(
            'This character is a draft. Add a personality and behavior definition before starting a story.',
          )
        }}
      </p>
      <section v-if="related" class="related-stories">
        <h2>{{ t('Related stories') }}</h2>
        <button
          v-for="s in app.library.value.stories.filter((s) => s.character.id === detail!.id)"
          :key="s.id"
          class="story-card"
          @click="app.navigate('story/' + s.id)"
        >
          {{ s.title }}
        </button>
        <p v-if="!app.library.value.stories.some((s) => s.character.id === detail!.id)">
          {{ t('No existing stories for this character.') }}
        </p>
      </section>
      <section
        v-for="[label, value] in details.filter(([, v]) => v)"
        :key="label"
        class="character-section"
      >
        <h2>{{ t(label ?? '') }}</h2>
        <NarrativeText v-if="label === 'Opening scene'" :text="value ?? ''" />
        <p v-else class="character-prose" data-content>{{ value }}</p>
      </section>
      <details v-if="detail.origin && Object.keys(detail.origin).length" class="character-section">
        <summary>{{ t('Attribution') }}</summary>
        <p v-for="(value, key) in detail.origin" :key="key" data-content>{{ key }}: {{ value }}</p>
      </details>
    </template>
    <template v-else>
      <div class="section-heading library-heading">
        <h1>{{ t(isCharacter ? 'Characters' : 'Personas') }}</h1>
        <button
          v-if="!isCharacter || app.library.value.characters.length"
          :id="isCharacter ? 'create-character' : 'create-persona'"
          class="primary"
          @click="editor = null"
        >
          + {{ t('New') }}
        </button>
      </div>
      <form
        :id="isCharacter ? 'character-search' : 'persona-search'"
        class="explorer-filters"
        @submit.prevent="load(true)"
      >
        <label>
          {{ t('Search') }}
          <input
            id="character-query"
            v-model="filters.q"
            type="search"
            maxlength="200"
            :placeholder="t(isCharacter ? 'Name, intro or tags' : 'Search personas')"
          />
        </label>
        <label v-if="isCharacter">
          {{ t('Sort') }}
          <select id="character-sort" v-model="filters.sort">
            <option value="recent">{{ t('Recently added') }}</option>
            <option value="name">{{ t('Name') }}</option>
            <option value="used">{{ t('Recently used') }}</option>
          </select>
        </label>
        <details class="advanced-filters">
          <summary>{{ t('More filters') }}</summary>
          <label v-if="isCharacter">
            {{ t('Category') }}
            <input id="character-category" v-model="filters.category" maxlength="80" />
          </label>
          <label v-if="isCharacter">
            {{ t('Tag') }}
            <input id="character-tag" v-model="filters.tag" maxlength="60" />
          </label>
          <label>
            {{ t('Status') }}
            <select id="character-status" v-model="filters.archived">
              <option value="active">{{ t('Active') }}</option>
              <option value="archived">{{ t('Archived') }}</option>
              <option value="all">{{ t('All') }}</option>
            </select>
          </label>
          <label v-if="isCharacter" class="check-label">
            <input id="character-favorites" v-model="filters.favorites" type="checkbox" />
            {{ t('Favorites only') }}
          </label>
        </details>
        <button class="primary" :disabled="busy">{{ t('Search') }}</button>
        <button
          id="clear-search"
          type="button"
          class="quiet"
          @click="
            Object.assign(filters, defaults);
            load(true);
          "
        >
          {{ t('Clear filters') }}
        </button>
      </form>
      <ItemTransfer :kind="kind" @imported="saved" />
      <p role="status">
        {{ t(isCharacter ? 'Characters' : 'Personas') }}:
        {{ new Intl.NumberFormat(locale).format(isCharacter ? page.total : personas.length) }}
      </p>
      <div class="character-grid">
        <article v-for="record in records" :key="record.id" class="character-card">
          <button class="character-open" @click="open(record)">
            <Portrait :record="record" :thumbnail="true" />
            <h2 data-content>{{ record.name }}</h2>
            <p v-if="record.subtitle || record.intro" class="subtle" data-content>
              {{ record.subtitle || record.intro }}
            </p>
            <p class="hint" data-content>{{ record.tags?.join(' · ') }}</p>
            <span v-if="record.draft || record.archived" class="badge">
              {{ t(record.draft ? 'Draft' : 'Archived') }}
            </span>
          </button>
          <button
            v-if="isCharacter"
            class="favorite-button"
            :aria-label="t('Favorite') + ': ' + record.name"
            :aria-pressed="!!record.favorite"
            @click="action(record, 'favorite')"
          >
            {{ record.favorite ? '★' : '☆' }}
          </button>
        </article>
        <div v-if="isCharacter && !app.library.value.characters.length" class="entry-actions">
          <button type="button" class="primary" @click="app.navigate('discover')">
            {{ t('Choose a story') }}
          </button>
          <button id="create-character" type="button" class="quiet" @click="editor = null">
            {{ t('Create your own') }}
          </button>
        </div>
        <p v-else-if="!records.length" class="empty-state">
          {{
            t(
              isCharacter
                ? 'No characters match. Create a character or clear your filters.'
                : 'No personas match. Create a persona or clear your search.',
            )
          }}
        </p>
      </div>
      <div v-if="isCharacter" class="entry-actions">
        <button
          class="quiet"
          :disabled="!filters.offset || busy"
          @click="
            filters.offset = Math.max(0, filters.offset - 24);
            load();
          "
        >
          {{ t('Previous') }}
        </button>
        <button
          class="quiet"
          :disabled="!page.hasMore || busy"
          @click="
            filters.offset += 24;
            load();
          "
        >
          {{ t('Next') }}
        </button>
      </div>
    </template>
    <DefinitionEditor
      v-if="editor !== false"
      :kind="kind"
      :record="editor ?? undefined"
      @close="editor = false"
      @saved="saved"
    />
  </section>
</template>
