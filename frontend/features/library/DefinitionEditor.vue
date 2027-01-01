<script setup lang="ts">
import { onBeforeUnmount, reactive, ref, watch } from 'vue';
import type { Definition, DefinitionInput, LibraryKind } from '../../../shared/contracts.ts';
import { DEFINITION_LIMITS } from '../../../shared/definitions.ts';
import { errorMessage } from '../../../shared/errors.ts';
import { createEpoch } from '../../../shared/navigation.ts';
import ModalDialog from '../../components/ModalDialog.vue';
import { useApplication } from '../../composables/useApplication.ts';
import { t } from '../../composables/useLocale.ts';
const props = defineProps<{ kind: LibraryKind; record?: Definition }>(),
  emit = defineEmits<{ close: []; saved: [record: Definition] }>(),
  app = useApplication();
const isCharacter = props.kind === 'characters',
  definitionLimit = DEFINITION_LIMITS[isCharacter ? 'character' : 'persona'],
  key = (isCharacter ? 'character:' : 'persona:') + (props.record?.id ?? 'new');
const defaults: DefinitionInput = {
  name: '',
  definition: '',
  cover: '',
  focalPoint: { x: 0.5, y: 0.5 },
  gender: 'unspecified',
  age: null,
  likes: '',
  dislikes: '',
  opening: '',
  subtitle: '',
  intro: '',
  pronouns: '',
  category: '',
  tags: [],
  origin: {},
  draft: false,
  favorite: false,
};
let saved = app.drafts.read<DefinitionInput>(key);
if (!saved && !isCharacter)
  try {
    const legacy: unknown = JSON.parse(
      localStorage.getItem('storychat:draft:persona:' + (props.record?.id ?? 'new')) ?? 'null',
    );
    if (legacy && typeof legacy === 'object' && !Array.isArray(legacy)) {
      saved = legacy as DefinitionInput;
      app.drafts.write(key, saved);
    }
  } catch {
    /* Ignore obsolete or corrupt draft storage. */
  }
const form = reactive<DefinitionInput>({ ...defaults, ...props.record, ...saved });
const tags = ref(form.tags?.join(', ') ?? ''),
  busy = ref(false),
  error = ref(''),
  epoch = createEpoch(),
  session = app.navigation.capture();
const genders = ['unspecified', 'woman', 'man', 'nonbinary', 'other'] as const;
const genderLabels = {
  unspecified: 'Unspecified',
  woman: 'Woman',
  man: 'Man',
  nonbinary: 'Nonbinary',
  other: 'Other',
};
watch(
  [form, tags],
  () =>
    app.drafts.write(key, {
      ...form,
      tags: tags.value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    }),
  { deep: true, flush: 'sync' },
);
onBeforeUnmount(() => epoch.invalidate());
async function upload(event: Event) {
  const input = event.target as HTMLInputElement,
    file = input.files?.[0];
  if (!file) return;
  const current = epoch.capture();
  busy.value = true;
  error.value = '';
  try {
    if (file.size > 8 * 1024 * 1024) throw Error('Image is too large (maximum 8 MiB).');
    const result = await app.api.request<{ asset: { id: string } }>('/api/media', 'POST', file);
    if (current() && session()) form.cover = result.asset.id;
  } catch (e) {
    if (current()) error.value = errorMessage(e);
  } finally {
    busy.value = false;
    input.value = '';
  }
}
async function submit() {
  busy.value = true;
  error.value = '';
  const current = epoch.capture();
  try {
    const allowed = isCharacter
      ? [
          'name',
          'definition',
          'opening',
          'subtitle',
          'intro',
          'gender',
          'pronouns',
          'category',
          'tags',
          'origin',
          'cover',
          'focalPoint',
          'draft',
          'favorite',
        ]
      : ['name', 'definition', 'cover', 'focalPoint', 'likes', 'dislikes', 'age', 'gender'];
    const values = {
      ...form,
      tags: tags.value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    const payload = Object.fromEntries(allowed.map((k) => [k, values[k as keyof typeof values]]));
    const record = await app.api.request<Definition>(
      '/api/' + props.kind + (props.record ? '/' + props.record.id : ''),
      props.record ? 'PATCH' : 'POST',
      payload,
    );
    if (!current() || !session()) return;
    app.drafts.clear(key);
    try {
      localStorage.removeItem('storychat:draft:persona:' + (props.record?.id ?? 'new'));
    } catch {
      /* Optional old storage. */
    }
    emit('saved', record);
  } catch (e) {
    if (current()) error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
function discard() {
  app.drafts.clear(key);
  emit('close');
}
</script>
<template>
  <ModalDialog
    :title="
      isCharacter
        ? record
          ? 'Edit character'
          : 'Create character'
        : record
          ? 'Edit persona'
          : 'Create persona'
    "
    :busy="busy"
    @close="emit('close')"
  >
    <form
      :id="isCharacter ? 'definition-form' : 'persona-form'"
      class="definition-editor"
      @submit.prevent="submit"
    >
      <p v-if="saved" class="hint">{{ t('Your saved draft was restored.') }}</p>
      <p class="hint">
        {{
          t(
            'Library edits affect new stories. Existing stories keep their original character and persona.',
          )
        }}
      </p>
      <fieldset>
        <legend>{{ t('Identity') }}</legend>
        <label>
          {{ t('Name') }}
          <input v-model="form.name" name="name" required maxlength="100" />
        </label>
        <label>
          {{ t('Gender') }}
          <select v-model="form.gender" name="gender">
            <option v-for="g in genders" :key="g" :value="g">{{ t(genderLabels[g]) }}</option>
          </select>
        </label>
        <label v-if="!isCharacter">
          {{ t('Age') }}
          <input
            v-model="form.age"
            name="age"
            type="number"
            min="0"
            max="10000"
            step="1"
            @change="form.age = String(form.age) === '' ? null : Number(form.age)"
          />
        </label>
        <label v-else>
          {{ t('Pronouns') }}
          <input v-model="form.pronouns" maxlength="100" />
        </label>
      </fieldset>
      <fieldset>
        <legend>{{ t(isCharacter ? 'Behavior' : 'Story details') }}</legend>
        <label>
          {{ t(isCharacter ? 'Personality and behavior' : 'Persona details') }}
          <textarea
            v-model="form.definition"
            name="definition"
            :required="!isCharacter || !form.draft"
            :maxlength="definitionLimit"
            rows="6"
          ></textarea>
          <small>{{ form.definition.length }} / {{ definitionLimit }}</small>
        </label>
        <template v-if="!isCharacter">
          <label>
            {{ t('Likes') }}
            <textarea v-model="form.likes" maxlength="2000" rows="3"></textarea>
          </label>
          <label>
            {{ t('Dislikes') }}
            <textarea v-model="form.dislikes" maxlength="2000" rows="3"></textarea>
          </label>
        </template>
        <template v-else>
          <label>
            {{ t('Subtitle') }}
            <input v-model="form.subtitle" maxlength="200" />
          </label>
          <label>
            {{ t('Intro') }}
            <textarea v-model="form.intro" maxlength="4000" rows="3"></textarea>
          </label>
          <label>
            {{ t('Opening scene') }}
            <textarea v-model="form.opening" maxlength="12000" rows="4"></textarea>
          </label>
          <label>
            {{ t('Category') }}
            <input v-model="form.category" maxlength="80" />
          </label>
          <label>
            {{ t('Tags (comma separated)') }}
            <input v-model="tags" />
          </label>
          <label class="check-label">
            <input v-model="form.draft" type="checkbox" />
            {{ t('Draft') }}
          </label>
          <label class="check-label">
            <input v-model="form.favorite" type="checkbox" />
            {{ t('Favorite') }}
          </label>
        </template>
      </fieldset>
      <fieldset>
        <legend>{{ t('Profile and cover') }}</legend>
        <label>
          {{ t('Cover image') }}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            :disabled="busy"
            @change="upload"
          />
        </label>
        <img
          v-if="form.cover"
          class="cover-preview"
          :alt="t('Cover preview')"
          :src="'/api/media/' + form.cover"
          :style="{
            objectPosition: `${(form.focalPoint?.x ?? 0.5) * 100}% ${(form.focalPoint?.y ?? 0.5) * 100}%`,
          }"
        />
        <template v-if="form.focalPoint">
          <label>
            {{ t('Horizontal focal point') }}
            <input v-model.number="form.focalPoint.x" type="range" min="0" max="1" step="0.01" />
          </label>
          <label>
            {{ t('Vertical focal point') }}
            <input v-model.number="form.focalPoint.y" type="range" min="0" max="1" step="0.01" />
          </label>
        </template>
        <button type="button" class="quiet" @click="form.cover = ''">
          {{ t('Remove cover') }}
        </button>
      </fieldset>
      <p v-if="error" class="form-error" role="alert">{{ t(error) }}</p>
      <button class="primary" :disabled="busy">
        {{ t(isCharacter ? 'Save definition' : 'Save persona') }}
      </button>
      <button type="button" class="quiet" :disabled="busy" @click="discard">
        {{ t('Discard draft') }}
      </button>
    </form>
  </ModalDialog>
</template>
