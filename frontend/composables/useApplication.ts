import { computed, inject, reactive, ref } from 'vue';
import type { InjectionKey } from 'vue';
import type { Definition, Library, Session, Story } from '../../shared/contracts.ts';
import { createDraftStore } from '../../shared/drafts.ts';
import { createEpoch, parseRoute } from '../../shared/navigation.ts';
import { errorMessage } from '../../shared/errors.ts';
import { createApi } from '../services/api.ts';

export function createApplicationState() {
  const session = ref<Session | null>(null);
  const library = ref<Library>({ characters: [], personas: [], stories: [] });
  const story = ref<Story | null>(null);
  const selected = ref<Definition | null>(null);
  const route = ref(parseRoute(location.hash));
  const loading = ref(true);
  const notice = reactive({ message: '', error: false });
  let storage: Storage | undefined;
  try {
    storage = localStorage;
  } catch {
    /* Storage may be disabled. */
  }
  const drafts = createDraftStore(storage);
  const navigation = createEpoch();
  const api = createApi(lock);
  function notify(message: string, error = false) {
    notice.message = message;
    notice.error = error;
  }
  function lock() {
    api.invalidate();
    navigation.invalidate();
    session.value = null;
    story.value = null;
    selected.value = null;
    library.value = { characters: [], personas: [], stories: [] };
  }
  async function refreshLibrary() {
    const current = navigation.capture();
    const value = await api.request<Library>('/api/library?summary=true');
    if (current()) library.value = value;
    return value;
  }
  async function loadRoute() {
    navigation.invalidate();
    const current = navigation.capture();
    route.value = parseRoute(location.hash);
    const target = route.value;
    story.value = null;
    selected.value = null;
    if (!session.value?.authenticated) return;
    loading.value = true;
    try {
      if (target.name === 'story') {
        const value = await api.request<Story>('/api/stories/' + encodeURIComponent(target.id));
        if (current()) story.value = value;
      } else if (target.name === 'character' || target.name === 'persona') {
        const kind = target.name === 'character' ? 'characters' : 'personas';
        const value = await api.request<Definition>(
          '/api/' + kind + '/' + encodeURIComponent(target.id),
        );
        if (current()) selected.value = value;
        await refreshLibrary();
      } else await refreshLibrary();
    } catch (error) {
      if (current()) notify(errorMessage(error), true);
    } finally {
      if (current()) loading.value = false;
    }
  }
  function navigate(hash: string) {
    if (location.hash === '#' + hash) void loadRoute();
    else location.hash = hash;
  }
  async function initialize() {
    loading.value = true;
    try {
      session.value = await api.request<Session>('/api/session');
      if (session.value.authenticated) {
        notify(session.value.providerError?.message ?? '');
        await loadRoute();
      }
    } catch (error) {
      lock();
      notify(errorMessage(error), true);
    } finally {
      loading.value = false;
    }
  }
  async function login(password: string) {
    await api.request('/api/login', 'POST', { password });
    await initialize();
  }
  async function logout() {
    try {
      await api.request('/api/logout', 'POST');
      drafts.clearAll();
      lock();
      notify('Notebook locked. Drafts on this device were cleared.');
    } catch (error) {
      drafts.clearAll();
      lock();
      notify(errorMessage(error), true);
    }
  }
  return {
    session,
    library,
    story,
    selected,
    route,
    loading,
    notice,
    drafts,
    navigation,
    api,
    notify,
    navigate,
    loadRoute,
    refreshLibrary,
    initialize,
    login,
    logout,
    authenticated: computed(() => !!session.value?.authenticated),
  };
}
export type ApplicationState = ReturnType<typeof createApplicationState>;
export const applicationKey: InjectionKey<ApplicationState> = Symbol('application');
export function useApplication(): ApplicationState {
  const app = inject(applicationKey);
  if (!app) throw new Error('Application provider is missing.');
  return app;
}
