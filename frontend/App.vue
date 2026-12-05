<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue';
import { applicationKey, createApplicationState } from './composables/useApplication.ts';
import { locale, t } from './composables/useLocale.ts';
import { errorMessage } from '../shared/errors.ts';
import StoriesView from './features/stories/StoriesView.vue';
import NewStoryDialog from './features/stories/NewStoryDialog.vue';
import LibraryView from './features/library/LibraryView.vue';
import StoryView from './features/story/StoryView.vue';
import SettingsView from './features/settings/SettingsView.vue';
import DiscoveryView from './features/discovery/DiscoveryView.vue';
const app = createApplicationState();
provide(applicationKey, app);
const password = ref(''),
  busy = ref(false),
  creating = ref<{ characterId?: string; personaId?: string } | null>(null);
const authenticated = app.authenticated,
  route = app.route,
  loading = app.loading,
  notice = app.notice;
const libraryKind = computed(() =>
  route.value.name === 'characters' || route.value.name === 'character' ? 'characters' : 'personas',
);
const detail = computed(() => route.value.name === 'character' || route.value.name === 'persona');
async function login() {
  busy.value = true;
  try {
    await app.login(password.value);
    password.value = '';
  } catch (e) {
    app.notify(errorMessage(e), true);
  } finally {
    busy.value = false;
  }
}
function focusMain() {
  const node = document.getElementById('main');
  if (node) {
    node.tabIndex = -1;
    node.focus();
  }
}
function navigate() {
  creating.value = null;
  void app.loadRoute();
}
watch(route, (value) => {
  if (value.name !== 'story') window.scrollTo(0, 0);
});
onMounted(() => {
  history.scrollRestoration = 'manual';
  window.addEventListener('hashchange', navigate);
  void app.initialize();
});
onBeforeUnmount(() => window.removeEventListener('hashchange', navigate));
</script>
<template>
  <a class="skip-link" href="#main" @click.prevent="focusMain">{{ t('Skip to content') }}</a>
  <header class="masthead">
    <a class="brand" href="#stories" :aria-label="t('Storychat home')">
      <span class="brand-symbol" aria-hidden="true">✦</span>
      storychat
      <span class="brand-dot">.</span>
    </a>
    <div class="masthead-actions">
      <label class="locale-control">
        <span class="sr-only">{{ t('Language') }}</span>
        <select id="ui-language" v-model="locale" :aria-label="t('Language')">
          <option value="en">English</option>
          <option value="de">Deutsch</option>
        </select>
      </label>
      <span
        v-if="authenticated"
        id="provider-badge"
        class="badge"
        :title="
          app.session.value?.provider === 'fake'
            ? t('Deterministic synthetic responses, not live AI.')
            : app.session.value?.model
        "
      >
        {{ app.session.value?.provider === 'fake' ? t('Demo') : 'CHATGPT' }}
      </span>
      <button v-if="authenticated" id="logout" class="quiet" :disabled="busy" @click="app.logout">
        {{ t('Lock app') }}
      </button>
    </div>
  </header>
  <nav v-if="authenticated && route.name !== 'story'" id="app-nav" class="app-nav">
    <button
      v-for="name in ['stories', 'discover', 'characters', 'personas', 'settings']"
      :id="'nav-' + name"
      :key="name"
      class="quiet"
      :aria-current="
        route.name === name ||
        (name === 'characters' && route.name === 'character') ||
        (name === 'personas' && route.name === 'persona')
          ? 'page'
          : undefined
      "
      @click="app.navigate(name)"
    >
      {{ t(name[0].toUpperCase() + name.slice(1)) }}
    </button>
  </nav>
  <div
    v-if="notice.message"
    id="notice"
    class="notice"
    :class="{ error: notice.error }"
    role="status"
    aria-live="polite"
  >
    {{ t(notice.message) }}
  </div>
  <main id="main">
    <section v-if="loading" id="loading" class="gate">
      <h1>{{ t('Opening your notebook…') }}</h1>
    </section>
    <section v-else-if="!authenticated" id="login-view" class="gate">
      <p class="eyebrow">{{ t('A PLACE FOR EVERY CHAPTER') }}</p>
      <h1>{{ t('Your story continues here.') }}</h1>
      <form id="login-form" class="login-form" @submit.prevent="login">
        <label for="password">{{ t('Owner password') }}</label>
        <div class="login-row">
          <input
            id="password"
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
            maxlength="256"
          />
          <button class="primary" :disabled="busy">{{ t('Open notebook') }} ↗</button>
        </div>
        <p class="hint">{{ t('Your app password is separate from your ChatGPT connection.') }}</p>
      </form>
    </section>
    <template v-else>
      <StoriesView v-if="route.name === 'stories'" @create="creating = {}" />
      <StoryView
        v-else-if="route.name === 'story' && app.story.value"
        :id="route.id"
        :key="route.id"
      />
      <SettingsView v-else-if="route.name === 'settings'" />
      <DiscoveryView v-else-if="route.name === 'discover'" />
      <LibraryView
        v-else-if="['characters', 'character', 'personas', 'persona'].includes(route.name)"
        :key="libraryKind + (detail ? '-detail' : '-list')"
        :kind="libraryKind"
        :detail="detail ? app.selected.value : null"
        @create-story="(value) => (creating = value)"
      />
    </template>
  </main>
  <footer v-if="route.name !== 'story'" id="page-footer" class="page-footer">
    {{ t('A private place for stories that remember.') }}
  </footer>
  <NewStoryDialog
    v-if="creating && authenticated"
    :character-id="creating.characterId"
    :persona-id="creating.personaId"
    @close="creating = null"
  />
</template>
