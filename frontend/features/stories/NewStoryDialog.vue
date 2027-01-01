<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import type { Definition, Story } from '../../../shared/contracts.ts';
import { DEFINITION_LIMITS } from '../../../shared/definitions.ts';
import { errorMessage } from '../../../shared/errors.ts';
import { createEpoch } from '../../../shared/navigation.ts';
import { onBeforeUnmount } from 'vue';
import ModalDialog from '../../components/ModalDialog.vue';
import { useApplication } from '../../composables/useApplication.ts';
import { t } from '../../composables/useLocale.ts';
const props = defineProps<{ characterId?: string; personaId?: string }>(),
  emit = defineEmits<{ close: [] }>(),
  app = useApplication();
const initial = {
  title: '',
  characterId: props.characterId ?? '',
  personaId: props.personaId ?? '',
  characterName: '',
  characterDefinition: '',
  opening: '',
  personaName: '',
  personaDefinition: '',
};
const saved = app.drafts.read<typeof initial>('new-story');
const form = reactive({
  ...initial,
  ...saved,
  ...(props.characterId ? { characterId: props.characterId } : {}),
  ...(props.personaId ? { personaId: props.personaId } : {}),
});
const busy = ref(false),
  error = ref(''),
  epoch = createEpoch(),
  session = app.navigation.capture();
watch(form, () => app.drafts.write('new-story', { ...form }), { flush: 'sync' });
onBeforeUnmount(() => epoch.invalidate());
async function submit() {
  busy.value = true;
  error.value = '';
  const current = epoch.capture();
  try {
    if (!form.characterId) {
      const c = await app.api.request<Definition>('/api/characters', 'POST', {
        name: form.characterName,
        definition: form.characterDefinition,
        opening: form.opening,
      });
      if (!current() || !session()) return;
      app.library.value.characters.push(c);
      form.characterId = c.id;
    }
    if (!form.personaId) {
      const p = await app.api.request<Definition>('/api/personas', 'POST', {
        name: form.personaName,
        definition: form.personaDefinition,
      });
      if (!current() || !session()) return;
      app.library.value.personas.push(p);
      form.personaId = p.id;
    }
    const story = await app.api.request<Story>('/api/stories', 'POST', {
      title: form.title,
      characterId: form.characterId,
      personaId: form.personaId,
    });
    if (!current() || !session()) return;
    app.drafts.clear('new-story');
    emit('close');
    app.navigate('story/' + story.id);
  } catch (e) {
    if (current()) error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
function discard() {
  app.drafts.clear('new-story');
  emit('close');
}
</script>
<template>
  <ModalDialog title="Begin a story." :busy="busy" @close="emit('close')">
    <form id="create-form" @submit.prevent="submit">
      <p v-if="saved" class="hint">{{ t('Your saved draft is ready.') }}</p>
      <label>
        {{ t('Story title') }}
        <input v-model="form.title" name="title" required maxlength="120" />
      </label>
      <fieldset>
        <legend>{{ t('Who will you meet?') }}</legend>
        <label>
          {{ t('Character') }}
          <select id="character-choice" v-model="form.characterId">
            <option value="">{{ t('+ Create new') }}</option>
            <option
              v-for="c in app.library.value.characters.filter((c) => !c.archived && !c.draft)"
              :key="c.id"
              :value="c.id"
            >
              {{ c.name }}
            </option>
          </select>
        </label>
        <div v-if="!form.characterId">
          <label>
            {{ t('Name') }}
            <input v-model="form.characterName" required maxlength="100" />
          </label>
          <label>
            {{ t('Character definition') }}
            <textarea
              v-model="form.characterDefinition"
              required
              :maxlength="DEFINITION_LIMITS.character"
              rows="4"
            ></textarea>
          </label>
          <label>
            {{ t('Opening scene') }}
            <textarea v-model="form.opening" maxlength="12000" rows="3"></textarea>
          </label>
        </div>
      </fieldset>
      <fieldset>
        <legend>{{ t('Who are you in this story?') }}</legend>
        <label>
          {{ t('Persona') }}
          <select id="persona-choice" v-model="form.personaId">
            <option value="">{{ t('+ Create new') }}</option>
            <option
              v-for="p in app.library.value.personas.filter((p) => !p.archived)"
              :key="p.id"
              :value="p.id"
            >
              {{ p.name }}
            </option>
          </select>
        </label>
        <div v-if="!form.personaId">
          <label>
            {{ t('Persona name') }}
            <input v-model="form.personaName" required maxlength="100" />
          </label>
          <label>
            {{ t('Persona details') }}
            <textarea
              v-model="form.personaDefinition"
              required
              :maxlength="DEFINITION_LIMITS.persona"
              rows="3"
            ></textarea>
          </label>
        </div>
      </fieldset>
      <p v-if="error" class="form-error" role="alert">
        {{
          t(
            'Any character or persona already created remains in your library. Your draft is preserved.',
          )
        }}
        {{ t(error) }}
      </p>
      <button class="primary" :disabled="busy">{{ t('Turn the first page') }} ↗</button>
      <button type="button" class="quiet" :disabled="busy" @click="discard">
        {{ t('Discard draft') }}
      </button>
    </form>
  </ModalDialog>
</template>
