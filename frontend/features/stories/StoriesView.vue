<script setup lang="ts">
import { computed, ref } from 'vue';
import { useApplication } from '../../composables/useApplication.ts';
import { t, locale } from '../../composables/useLocale.ts';
import Portrait from '../../components/Portrait.vue';
const emit = defineEmits<{ create: [] }>();
const app = useApplication(),
  query = ref('');
const stories = computed(() =>
  [...app.library.value.stories]
    .filter((s) =>
      [s.title, s.character.name, s.persona.name, s.lastMessage]
        .join(' ')
        .toLocaleLowerCase()
        .includes(query.value.toLocaleLowerCase()),
    )
    .sort((a, b) => b.lastActivity.localeCompare(a.lastActivity)),
);
</script>
<template>
  <section id="library-view" class="library">
    <div class="section-heading library-heading">
      <h1>{{ t('Stories') }}</h1>
      <button id="new-story" class="primary" @click="emit('create')">+ {{ t('New story') }}</button>
    </div>
    <input
      id="story-search"
      v-model="query"
      type="search"
      :placeholder="t('Search stories')"
      :aria-label="t('Search stories')"
    />
    <div id="story-list" class="story-grid">
      <div v-if="!stories.length" class="empty-notebook">
        <h2>{{ t(query ? 'No stories match your search.' : 'No stories yet') }}</h2>
        <div v-if="!query" class="entry-actions">
          <button class="primary" @click="app.navigate('discover')">
            {{ t('Choose a story') }}
          </button>
          <button class="quiet" @click="emit('create')">{{ t('Create your own') }}</button>
        </div>
      </div>
      <button
        v-for="(story, index) in stories"
        :key="story.id"
        class="story-card"
        :class="index === 0 && !query ? 'story-feature' : 'story-row'"
        @click="app.navigate('story/' + encodeURIComponent(story.id))"
      >
        <Portrait
          :record="story.character"
          :thumbnail="true"
          :class="index === 0 && !query ? 'resume-art' : 'story-avatar'"
        />
        <span class="story-card-copy">
          <span v-if="index === 0 && !query" class="resume-label">
            {{ t('Continue the story') }}
          </span>
          <span class="story-card-title" data-content>{{ story.title }}</span>
          <span class="story-card-names" data-content>
            {{ story.character.name }} · {{ story.persona.name }}
          </span>
          <span v-if="index > 0" class="story-preview" data-content>
            {{ story.lastMessage?.replace(/\*/g, '') }}
          </span>
        </span>
        <span v-if="index === 0 && !query" aria-hidden="true">↗</span>
        <time v-else-if="story.lastActivity">
          {{
            new Date(story.lastActivity).toLocaleDateString(locale, {
              month: 'short',
              day: 'numeric',
            })
          }}
        </time>
      </button>
    </div>
  </section>
</template>
