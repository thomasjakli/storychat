<script setup lang="ts">
import { computed, ref } from 'vue';
import type { StateEntry, Story } from '../../../shared/contracts.ts';
import { t } from '../../composables/useLocale.ts';
const props = defineProps<{ story: Story; busy: boolean; error?: string }>();
const emit = defineEmits<{
  source: [id: string];
  edit: [entry: StateEntry];
  pin: [entry: StateEntry];
  remove: [entry: StateEntry];
  close: [];
  deleteStory: [];
}>();
const expanded = ref(false),
  query = ref(''),
  page = ref(0),
  pages = ref<Record<string, number>>({});
const memories = computed(() =>
  props.story.memories.filter((e) =>
    [e.key, e.text]
      .join(' ')
      .normalize('NFKC')
      .toLocaleLowerCase()
      .includes(query.value.normalize('NFKC').toLocaleLowerCase()),
  ),
);
const entries = computed(() =>
  expanded.value
    ? memories.value.slice(page.value * 24, (page.value + 1) * 24)
    : [...props.story.memories]
        .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.revision - a.revision)
        .slice(0, 6),
);
const groups = computed(() => [
  {
    key: 'threads',
    title: 'Unfinished threads',
    items: props.story.threads,
    empty: 'Promises and plans will stay here until the story resolves them.',
  },
  {
    key: 'relationship',
    title: 'The relationship',
    items: props.story.relationship,
    empty: 'Meaningful changes grow from what happens between you.',
  },
  {
    key: 'thoughts',
    title: 'Fictional inner thoughts',
    items: props.story.thoughts,
    empty:
      'Authored character thoughts will appear here. These are part of the fiction, separate from model reasoning.',
  },
]);
</script>
<template>
  <aside id="state-panel" class="state-panel" aria-labelledby="memory-heading">
    <div class="state-heading">
      <h2 id="memory-heading">{{ t('Story memory') }}</h2>
      <button
        class="quiet icon-button"
        :aria-label="t('Close story memory')"
        @click="emit('close')"
      >
        ×
      </button>
    </div>
    <p v-if="error" class="memory-notice error" role="alert">{{ t(error) }}</p>
    <div id="state-content">
      <section class="state-section">
        <h3>{{ t('The scene') }}</h3>
        <p data-content>{{ story.scene?.text || t('The scene will take shape as you write.') }}</p>
        <p v-if="story.scene" class="hint" data-content>{{ story.scene.fictionalTime }}</p>
      </section>
      <section class="state-section">
        <h3>{{ t('Remembered') }}</h3>
        <button
          class="quiet"
          @click="
            expanded = !expanded;
            page = 0;
          "
        >
          {{ t(expanded ? 'Show fewer facts' : 'See all memories') }} ({{ story.memories.length }})
        </button>
        <label v-if="expanded">
          {{ t('Search stored facts') }}
          <input v-model="query" type="search" @input="page = 0" />
        </label>
        <p v-if="!entries.length" class="empty-state">
          {{
            t(
              query
                ? 'No matching memories.'
                : 'Shared facts and moments will appear here. You can correct, pin, or remove them.',
            )
          }}
        </p>
        <div v-for="entry in entries" :key="entry.id" class="state-entry" :data-entry-id="entry.id">
          <p class="entry-meta">
            {{
              [
                entry.kind,
                entry.pinned ? 'Pinned' : '',
                entry.corrected ? 'Owner corrected' : '',
                entry.conflict ? 'Conflict to reconcile' : '',
              ]
                .filter(Boolean)
                .map((s) => t(s!))
                .join(' · ')
            }}
          </p>
          <p data-content>{{ entry.text }}</p>
          <div class="entry-actions">
            <button
              v-for="(source, index) in entry.sources"
              :key="source"
              class="source-link"
              :aria-label="t('View source message') + ' ' + (index + 1)"
              @click="emit('source', source)"
            >
              ↗ {{ t('Source') }}
            </button>
            <button class="quiet" :disabled="busy" @click="emit('pin', entry)">
              {{ t(entry.pinned ? 'Unpin' : 'Pin') }}
            </button>
            <button class="quiet" :disabled="busy" @click="emit('edit', entry)">
              {{ t('Correct') }}
            </button>
            <button class="quiet" :disabled="busy" @click="emit('remove', entry)">
              {{ t('Remove') }}
            </button>
          </div>
        </div>
        <div v-if="expanded && memories.length > 24" class="memory-pagination">
          <span>
            {{ page * 24 + 1 }}–{{ Math.min((page + 1) * 24, memories.length) }} /
            {{ memories.length }}
          </span>
          <button class="quiet" :disabled="page === 0" @click="page--">
            {{ t('Previous page') }}
          </button>
          <button class="quiet" :disabled="(page + 1) * 24 >= memories.length" @click="page++">
            {{ t('Next page') }}
          </button>
        </div>
      </section>
      <section v-for="group in groups" :key="group.key" class="state-section">
        <h3>{{ t(group.title) }}</h3>
        <p v-if="!group.items.length" class="empty-state">{{ t(group.empty) }}</p>
        <div
          v-for="entry in group.items.slice(
            (pages[group.key] ?? 0) * 24,
            (pages[group.key] ?? 0) * 24 + (expanded ? 24 : 4),
          )"
          :key="entry.id"
          class="state-entry"
        >
          <span v-if="entry.status" class="status-tag">{{ t(entry.status) }}</span>
          <p data-content>{{ entry.text }}</p>
          <button
            v-for="source in entry.sources"
            :key="source"
            class="source-link"
            @click="emit('source', source)"
          >
            ↗ {{ t('Source') }}
          </button>
        </div>
        <div v-if="expanded && group.items.length > 24" class="memory-pagination">
          <button
            class="quiet"
            :disabled="!pages[group.key]"
            @click="pages[group.key] = Math.max(0, (pages[group.key] ?? 0) - 1)"
          >
            {{ t('Previous page') }}
          </button>
          <button
            class="quiet"
            :disabled="((pages[group.key] ?? 0) + 1) * 24 >= group.items.length"
            @click="pages[group.key] = (pages[group.key] ?? 0) + 1"
          >
            {{ t('Next page') }}
          </button>
        </div>
      </section>
    </div>
    <details class="story-management">
      <summary>{{ t('Manage story') }}</summary>
      <button class="danger" :disabled="busy" @click="emit('deleteStory')">
        {{ t('Delete this story') }}
      </button>
    </details>
  </aside>
</template>
