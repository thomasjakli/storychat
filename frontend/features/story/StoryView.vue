<script setup lang="ts">
const confirm = (message: string) => window.confirm(message);
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import type { Generation, StateEntry } from '../../../shared/contracts.ts';
import { errorMessage, clientError } from '../../../shared/errors.ts';
import { attach } from '../../../shared/narration.ts';
import { useApplication } from '../../composables/useApplication.ts';
import { useStory } from '../../composables/useStory.ts';
import { useReading, readingAnchor, restoreAnchor } from '../../composables/useReading.ts';
import { t } from '../../composables/useLocale.ts';
import ActionMenu from '../../components/ActionMenu.vue';
import Portrait from '../../components/Portrait.vue';
import NarrativeText from '../../components/NarrativeText.vue';
import NarrationEditor from '../../components/NarrationEditor.vue';
import ModalDialog from '../../components/ModalDialog.vue';
import MemoryPanel from './MemoryPanel.vue';
import WritingDialog from './WritingDialog.vue';
import PersonaDialog from './PersonaDialog.vue';
import LoreDialog from './LoreDialog.vue';
import type { LoreDraft } from './LoreDialog.vue';
const props = defineProps<{ id: string }>(),
  app = useApplication();
const {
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
} = useStory(props.id);
const reading = useReading(props.id);
const mobile = ref(matchMedia('(max-width:899px)').matches),
  memoryOpen = ref(false),
  writingOpen = ref(false),
  personaOpen = ref(false),
  loreOpen = ref(false),
  art = ref(false);
const textarea = ref<HTMLTextAreaElement>(),
  narrationButton = ref<HTMLButtonElement>();
const memoryError = ref(''),
  editing = ref<StateEntry | null>(null),
  memoryText = ref(''),
  editorError = ref(''),
  replacement = ref<Generation | null>(null),
  replacementText = ref(''),
  audit = ref<string | null>(null);
const loreDrafts = reactive(new Map<string, LoreDraft>());
const size = ref(100);
try {
  const saved = Number(localStorage.getItem('storychat.chatTextSize.v1'));
  if ([85, 100, 115, 130, 150].includes(saved)) size.value = saved;
} catch {
  /* Browser preference optional. */
}
const visible = computed(() => story.value?.messages.filter((m) => !m.superseded) ?? []);
const pendingThought = computed(() =>
  story.value?.thoughtRequests?.find((r) => r.status === 'pending'),
);
const failed = computed(() => last.value && ['failed', 'interrupted'].includes(last.value.status));
watch(memoryOpen, async (open) => {
  if (!mobile.value) return;
  await nextTick();
  if (open) document.querySelector<HTMLButtonElement>('#state-panel button')?.focus();
  else document.getElementById('inspect-toggle')?.focus({ preventScroll: true });
});
function memoryKey(event: KeyboardEvent) {
  if (!mobile.value || !memoryOpen.value) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    memoryOpen.value = false;
    return;
  }
  if (event.key !== 'Tab') return;
  const nodes = [
    ...document.querySelectorAll<HTMLElement>(
      '#state-panel button:not(:disabled),#state-panel input,#state-panel summary',
    ),
  ].filter((n) => n.getClientRects().length);
  const first = nodes[0],
    last = nodes.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
}
function resize() {
  mobile.value = matchMedia('(max-width:899px)').matches;
}
async function setChatSize(value: number) {
  const anchor = readingAnchor();
  size.value = value;
  await nextTick();
  if (anchor.following) reading.latest();
  else restoreAnchor(anchor);
}
watch(
  size,
  (value) => {
    document.documentElement.style.setProperty('--chat-text-scale', String(value / 100));
    try {
      localStorage.setItem('storychat.chatTextSize.v1', String(value));
    } catch {
      /* Optional preference. */
    }
  },
  { immediate: true },
);
watch(
  () => story.value,
  async () => {
    const following = readingAnchor().following;
    await nextTick();
    if (following && !reading.sourceReturn.value) reading.latest();
  },
);
function autosize() {
  const node = textarea.value;
  if (node) {
    node.style.height = 'auto';
    node.style.height = Math.min(220, node.scrollHeight) + 'px';
  }
}
watch(draft, () => nextTick(autosize));
async function run(action: () => Promise<unknown>) {
  try {
    await action();
  } catch (e) {
    app.notify(errorMessage(e), true);
  }
}
async function memoryMutation(entry: StateEntry, remove = false, pin = false) {
  memoryError.value = '';
  try {
    await mutate(
      '/memories/' + entry.id,
      remove ? 'DELETE' : 'PATCH',
      remove ? undefined : pin ? { pinned: !entry.pinned } : { text: memoryText.value },
    );
    editing.value = null;
  } catch (e) {
    memoryError.value = errorMessage(e);
    editorError.value = memoryError.value;
  }
}
function source(id: string) {
  memoryOpen.value = false;
  if (!reading.visitSource(id)) {
    const old = story.value?.messages.find((m) => m.id === id);
    if (old) audit.value = old.text;
    else app.notify('This source message is not available in the displayed transcript.', true);
  }
}
async function deleteStory() {
  if (!confirm(t('Delete this story? Its messages and memories will be removed.'))) return;
  await app.api.request('/api/stories/' + props.id, 'DELETE');
  app.navigate('stories');
}
function editTurn(generation: Generation) {
  replacement.value = generation;
  replacementText.value =
    story.value?.messages.find((m) => m.id === generation.userMessageId)?.text ?? '';
  editorError.value = '';
}
async function saveReplacement() {
  if (!replacement.value) return;
  try {
    await replace(replacement.value, replacementText.value.trim());
    replacement.value = null;
  } catch (e) {
    editorError.value = errorMessage(e);
  }
}
function confirmRegenerate(generation: Generation) {
  if (
    confirm(
      t(
        'Replace the latest reply and its derived state? This sends one new request using your ChatGPT allowance.',
      ),
    )
  )
    void run(() => replace(generation));
}
onMounted(() => {
  document.body.classList.add('reading-story');
  window.addEventListener('resize', resize);
  if (textarea.value && narrationButton.value)
    attach(textarea.value, narrationButton.value, () =>
      app.notify('This reply is too long to add narration markers.', true),
    );
  autosize();
});
onBeforeUnmount(() => {
  document.body.classList.remove('reading-story');
  window.removeEventListener('resize', resize);
});
</script>
<template>
  <section v-if="story" id="story-view" class="story-view" :class="{ 'memory-open': memoryOpen }">
    <div class="story-chrome">
      <header class="story-heading">
        <button
          id="back"
          class="quiet icon-button"
          :aria-label="t('Back to stories')"
          @click="app.navigate('stories')"
        >
          ←
        </button>
        <div id="story-portrait">
          <Portrait :record="story.character" :thumbnail="true" class="chat-avatar" />
        </div>
        <div class="story-title">
          <h1 id="story-title" data-content>{{ story.title }}</h1>
          <p id="story-kicker" data-content>
            {{ story.character.name }} · {{ story.persona.name }}
          </p>
          <span v-if="app.session.value?.provider === 'fake'" class="story-demo">
            {{ t('DEMO') }}
          </span>
        </div>
        <div class="story-tools">
          <button
            v-if="story.character.cover"
            class="quiet icon-button"
            :aria-label="t('Scene art')"
            :aria-pressed="art"
            @click="art = !art"
          >
            ▧
          </button>
          <button
            id="inspect-toggle"
            class="quiet icon-button"
            :aria-label="t('Story memory')"
            :aria-expanded="memoryOpen"
            aria-controls="state-panel"
            @click="memoryOpen = !memoryOpen"
          >
            ☷
          </button>
          <button
            id="writing-toggle"
            class="quiet icon-button"
            :aria-label="t('Story settings')"
            @click="writingOpen = true"
          >
            ⚙
          </button>
        </div>
      </header>
      <div v-if="art" class="story-art">
        <Portrait :record="story.character" class="chat-art" />
      </div>
      <button
        v-if="reading.sourceReturn.value"
        class="quiet source-return"
        @click="reading.returnToReading"
      >
        {{ t('Return to reading position') }}
      </button>
    </div>
    <div class="story-layout">
      <section class="conversation" :inert="mobile && memoryOpen" :aria-label="t('Conversation')">
        <div id="messages" class="messages" :aria-label="t('Story messages')">
          <article
            v-for="message in visible"
            :id="'message-' + message.id"
            :key="message.id"
            class="message"
            :class="{
              user: message.role === 'user',
              thought: message.kind === 'thought',
              intro: message.kind === 'intro',
            }"
          >
            <p class="message-label" data-content>
              {{
                message.kind === 'thought'
                  ? t('Inner thought')
                  : message.kind === 'intro'
                    ? t('Intro')
                    : message.role === 'user'
                      ? (message.personaName ?? story.persona.name)
                      : story.character.name
              }}
            </p>
            <NarrativeText :text="message.text" />
            <ActionMenu
              v-if="message.kind === 'thought'"
              :label="t('Thought actions') + ': ' + message.text.slice(0, 60)"
            >
              <template #summary>{{ t('Thought actions') }}</template>
              <button
                class="quiet"
                :disabled="busy || pending || !!unknownThought"
                @click="thought(message.id)"
              >
                {{ t('Replace thought') }}
              </button>
              <button
                class="quiet"
                :disabled="busy || pending"
                @click="
                  confirm(
                    t('Delete this fictional thought? It will no longer guide future replies.'),
                  ) && run(() => mutate('/thoughts/' + message.id, 'DELETE'))
                "
              >
                {{ t('Delete thought') }}
              </button>
              <button v-for="s in message.sources" :key="s" class="source-link" @click="source(s)">
                ↗ {{ t('Source') }}
              </button>
            </ActionMenu>
          </article>
          <p v-if="!visible.length" class="empty-state">
            {{ t('The scene is yours to begin. Write the first moment below.') }}
          </p>
        </div>
        <button v-if="reading.behind.value" class="quiet jump-latest" @click="reading.latest">
          ↓ {{ t('Latest message') }}
        </button>
        <form id="composer" class="composer" @submit.prevent="send()">
          <div class="composer-status">
            <div
              id="generation-status"
              class="generation-status"
              :class="{ error: failed }"
              role="status"
              aria-live="polite"
            >
              <span v-if="pending">
                {{
                  t(
                    'The next moment is taking shape. You can leave and return; this reply stays with the story.',
                  )
                }}
              </span>
              <template v-else-if="failed">
                <span>
                  {{
                    t(last?.error ? clientError(last.error) : 'The reply could not be completed')
                  }}. {{ t('No incomplete memory changes were applied.') }}
                </span>
                <button
                  class="quiet"
                  @click.prevent="
                    draft =
                      [...story.messages].reverse().find((m) => m.role === 'user')?.text ?? draft
                  "
                >
                  {{ t('Use last message as draft') }}
                </button>
              </template>
              <template v-if="attempt">
                <span>
                  {{ t('Your last send could not be confirmed. Your draft is preserved.') }}
                </span>
                <button class="quiet" type="button" @click="send(true)">
                  {{ t('Resume the same send') }}
                </button>
              </template>
              <template v-if="last && !pending && !attempt">
                <button type="button" class="quiet" :disabled="busy" @click="editTurn(last)">
                  {{ t('Edit latest message') }}
                </button>
                <button
                  type="button"
                  class="quiet"
                  :disabled="busy"
                  @click="confirmRegenerate(last)"
                >
                  {{ t('Regenerate reply') }}
                </button>
              </template>
            </div>
            <p v-if="pendingThought">
              {{ t('Writing a fictional thought…') }}
              <button
                class="quiet"
                type="button"
                @click="
                  run(() =>
                    mutate('/thoughts/cancel', 'POST', { requestId: pendingThought!.requestId }),
                  )
                "
              >
                {{ t('Cancel') }}
              </button>
            </p>
            <p v-if="unknownThought">
              {{
                t('Thought request could not be confirmed. Check saved status before trying again.')
              }}
              <button class="quiet" type="button" @click="refresh">
                {{ t('Check saved status') }}
              </button>
            </p>
          </div>
          <div class="composer-row">
            <label class="sr-only" for="message">{{ t('Your reply') }}</label>
            <button
              id="mark-narration"
              ref="narrationButton"
              class="quiet icon-button"
              type="button"
              :aria-label="t('Mark as narration')"
            >
              *
            </button>
            <textarea
              id="message"
              ref="textarea"
              v-model="draft"
              rows="1"
              :placeholder="t('Write a reply…')"
              required
              maxlength="8000"
              @input="autosize"
            ></textarea>
            <div id="composer-tools">
              <ActionMenu id="story-tools" summary-class="icon-button" :label="t('Story actions')">
                <button type="button" class="quiet" @click="loreOpen = true">
                  {{ t('Add Lore') }}
                </button>
                <button
                  type="button"
                  class="quiet"
                  :disabled="busy || pending || !!unknownThought"
                  @click="thought()"
                >
                  {{ t('Generate thought') }}
                </button>
              </ActionMenu>
            </div>
            <button
              id="send"
              class="primary icon-button"
              :disabled="busy || pending || !draft.trim()"
              :aria-label="t('Send')"
              :title="t('Send')"
            >
              ↑
            </button>
          </div>
          <p class="sr-only">{{ t('Draft saved on this device.') }}</p>
        </form>
      </section>
      <MemoryPanel
        v-if="!mobile || memoryOpen"
        :class="{ open: mobile && memoryOpen }"
        :story="story"
        :busy="busy || pending"
        :error="memoryError"
        @keydown="memoryKey"
        @close="memoryOpen = false"
        @source="source"
        @edit="
          (entry) => {
            editing = entry;
            memoryText = entry.text;
            editorError = '';
          }
        "
        @pin="(entry) => memoryMutation(entry, false, true)"
        @remove="
          (entry) =>
            confirm(t('Remove this memory? Its source messages will remain.')) &&
            memoryMutation(entry, true)
        "
        @delete-story="run(deleteStory)"
      />
    </div>
    <WritingDialog
      v-if="writingOpen"
      :controls="story.controls"
      :size="size"
      :save="(controls) => mutate('/controls', 'PATCH', controls)"
      @size="setChatSize"
      @close="writingOpen = false"
      @persona="
        writingOpen = false;
        personaOpen = true;
      "
    />
    <PersonaDialog
      v-if="personaOpen"
      :current-name="story.persona.name"
      :blocked="busy || pending || !!attempt || !!unknownThought"
      :save="(personaId) => mutate('/persona', 'PATCH', { personaId, revision: story!.revision })"
      @close="personaOpen = false"
    />
    <LoreDialog
      v-if="loreOpen"
      :story="story"
      :drafts="loreDrafts"
      :save="(id, data, remove) => mutate('/lore/' + id, remove ? 'DELETE' : 'PUT', data)"
      @close="loreOpen = false"
    />
    <ModalDialog v-if="editing" title="Correct memory" :busy="busy" @close="editing = null">
      <form @submit.prevent="memoryMutation(editing!)">
        <label>
          {{ t('Memory') }}
          <textarea v-model="memoryText" required maxlength="2000" rows="6"></textarea>
        </label>
        <p v-if="editorError" class="form-error" role="alert">{{ t(editorError) }}</p>
        <button class="primary">{{ t('Save correction') }}</button>
      </form>
    </ModalDialog>
    <ModalDialog
      v-if="replacement"
      title="Rewrite the latest turn."
      :busy="busy"
      @close="replacement = null"
    >
      <form @submit.prevent="saveReplacement">
        <NarrationEditor v-model="replacementText" label="Your revised message" />
        <p v-if="editorError" class="form-error" role="alert">{{ t(editorError) }}</p>
        <button class="primary" :disabled="busy">{{ t('Replace and reply') }}</button>
      </form>
    </ModalDialog>
    <ModalDialog v-if="audit !== null" title="Earlier source" @close="audit = null">
      <p>
        {{
          t(
            'This message belongs to a replaced turn. It is retained as source evidence, not current story context.',
          )
        }}
      </p>
      <NarrativeText :text="audit" />
    </ModalDialog>
  </section>
</template>
