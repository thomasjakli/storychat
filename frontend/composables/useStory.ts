import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Generation, ReplacementAttempt, Story, TurnAttempt } from '../../shared/contracts.ts';
import { isGenerating } from '../../shared/contracts.ts';
import { ApiError, errorMessage } from '../../shared/errors.ts';
import { useApplication } from './useApplication.ts';
import { createStoryUpdates } from '../services/storyUpdates.ts';
export function requestId(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('');
}

export function useStory(id: string) {
  const app = useApplication();
  const story = computed(() => (app.story.value?.id === id ? app.story.value : null));
  const draft = ref(app.drafts.read<string>('reply:' + id) ?? '');
  // Read the previous UI's raw composer storage on first migration.
  if (!draft.value)
    try {
      draft.value = localStorage.getItem('storychat:draft:' + id) ?? '';
    } catch {
      /* Storage optional. */
    }
  const attempt = ref<TurnAttempt | null>(null),
    unknownThought = ref<string | null>(null),
    busy = ref(false);
  const pending = computed(() => isGenerating(story.value));
  const last = computed(() =>
    story.value?.generations.filter((g) => g.status !== 'superseded').at(-1),
  );
  const current = app.navigation.capture();
  let alive = true,
    timer: ReturnType<typeof setTimeout> | undefined;
  const valid = () => alive && current() && app.story.value?.id === id;
  const updates = createStoryUpdates(
    () => story.value,
    (value) => {
      app.story.value = value;
    },
    valid,
  );
  function persistDraft() {
    if (!app.session.value?.authenticated) return;
    app.drafts.write('reply:' + id, draft.value);
    try {
      if (draft.value) localStorage.setItem('storychat:draft:' + id, draft.value);
      else localStorage.removeItem('storychat:draft:' + id);
    } catch {
      /* Memory is retained. */
    }
  }
  watch(draft, persistDraft, { flush: 'sync' });
  function schedule(delay = 1500) {
    clearTimeout(timer);
    if (valid()) timer = setTimeout(() => void refresh(), delay);
  }
  async function refresh() {
    const update = updates.beginRead();
    try {
      const value = await app.api.request<Story>('/api/stories/' + id);
      if (!update.accept(value)) return;
      if (attempt.value && value.generations.some((g) => g.requestId === attempt.value?.requestId))
        attempt.value = null;
      if (
        unknownThought.value &&
        value.thoughtRequests?.some((r) => r.requestId === unknownThought.value)
      )
        unknownThought.value = null;
      schedule(isGenerating(value) ? 1100 : 4500);
    } catch (error) {
      if (update.current()) {
        app.notify(errorMessage(error), true);
        schedule(5000);
      }
    }
  }
  async function send(resume = false) {
    if (busy.value || pending.value || (!resume && !draft.value.trim())) return;
    if (attempt.value && !resume) {
      app.notify(
        'Use “Resume the same send” to check your previous message safely before sending a new one.',
        true,
      );
      return;
    }
    const value = resume ? attempt.value : { requestId: requestId(), text: draft.value.trim() };
    if (!value) return;
    busy.value = true;
    attempt.value = value;
    persistDraft();
    try {
      await app.api.request('/api/stories/' + id + '/turns', 'POST', value);
      if (!valid()) return;
      attempt.value = null;
      if (draft.value.trim() === value.text) draft.value = '';
      await refresh();
    } catch (error) {
      if (valid()) {
        if (error instanceof ApiError && error.status) attempt.value = null;
        app.notify(errorMessage(error), true);
        schedule(1200);
      }
    } finally {
      busy.value = false;
    }
  }
  async function mutate(path: string, method: string, body?: unknown) {
    const updated = await app.api.request<Story>('/api/stories/' + id + path, method, body);
    updates.mutation(updated);
    if (valid()) schedule(isGenerating(story.value) ? 1100 : 4500);
    return updated;
  }
  async function replace(generation: Generation, text?: string) {
    if (!story.value || busy.value || pending.value) return;
    const value: ReplacementAttempt = {
      requestId: requestId(),
      generationId: generation.id,
      revision: story.value.revision,
      ...(text === undefined ? {} : { text }),
    };
    busy.value = true;
    try {
      await app.api.request('/api/stories/' + id + '/turns/replace', 'POST', value);
      if (valid()) await refresh();
    } finally {
      busy.value = false;
      schedule(1000);
    }
  }
  async function thought(replaceId?: string) {
    if (busy.value || pending.value || unknownThought.value) return;
    const request = requestId();
    busy.value = true;
    try {
      await app.api.request('/api/stories/' + id + '/thoughts', 'POST', {
        requestId: request,
        ...(replaceId ? { replaceId } : {}),
      });
      if (valid()) await refresh();
    } catch (error) {
      if (valid()) {
        if (!(error instanceof ApiError && error.status)) unknownThought.value = request;
        app.notify(errorMessage(error), true);
        schedule(500);
      }
    } finally {
      busy.value = false;
    }
  }
  function online() {
    void refresh();
  }
  function offline() {
    app.notify('You are offline. Your draft is kept; reconnect to continue the story.', true);
  }
  onMounted(() => {
    schedule();
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    window.addEventListener('pagehide', persistDraft);
  });
  onBeforeUnmount(() => {
    persistDraft();
    alive = false;
    clearTimeout(timer);
    window.removeEventListener('online', online);
    window.removeEventListener('offline', offline);
    window.removeEventListener('pagehide', persistDraft);
  });
  return {
    story,
    draft,
    attempt,
    unknownThought,
    busy,
    pending,
    last,
    refresh,
    send,
    mutate,
    replace,
    thought,
  };
}
