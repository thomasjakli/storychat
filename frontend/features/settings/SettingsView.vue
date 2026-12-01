<script setup lang="ts">
import { onMounted, ref } from 'vue';
import type { MediaUsage, TransferLimits } from '../../../shared/contracts.ts';
import { errorMessage } from '../../../shared/errors.ts';
import ModalDialog from '../../components/ModalDialog.vue';
import { useApplication } from '../../composables/useApplication.ts';
import { t, locale } from '../../composables/useLocale.ts';
import { downloadJson } from '../../services/download.ts';
import { installPrompt, installApplication } from '../../services/install.ts';
const app = useApplication(),
  usage = ref<MediaUsage | null>(null),
  file = ref<HTMLInputElement>(),
  busy = ref(false),
  install = ref(false);
async function refresh() {
  usage.value = await app.api.request<MediaUsage>('/api/media');
}
async function run(action: () => Promise<unknown>) {
  busy.value = true;
  try {
    await action();
  } catch (e) {
    app.notify(errorMessage(e), true);
  } finally {
    busy.value = false;
  }
}
async function exportNotebook() {
  downloadJson(
    await app.api.request('/api/export'),
    'storychat-notebook-' + new Date().toISOString().slice(0, 10) + '.json',
  );
  app.notify(
    'Portable export downloaded. It contains private story text but excludes replacement history and provider credentials. Use a database backup for full recovery.',
  );
}
async function importNotebook(event: Event) {
  const input = event.target as HTMLInputElement,
    selected = input.files?.[0];
  input.value = '';
  if (!selected) return;
  await run(async () => {
    const limits = await app.api.request<TransferLimits>('/api/transfer-limits');
    if (selected.size > limits.notebookBytes) throw Error('This file is too large.');
    if (
      !confirm(
        t(
          'Import this notebook as additional records? The file may contain private story text. Existing records will remain.',
        ),
      )
    )
      return;
    const value: unknown = JSON.parse(await selected.text());
    await app.api.request('/api/import', 'POST', value);
    await app.refreshLibrary();
    app.notify('Notebook imported. No model requests were sent.');
    await refresh();
  });
}
async function removeUnused() {
  if (
    !confirm(
      t(
        'Delete all unused uploaded images? Images retained by characters or stories will be preserved.',
      ),
    )
  )
    return;
  await refresh();
  for (const asset of usage.value?.unreferenced ?? [])
    await app.api.request('/api/media/' + asset.id, 'DELETE');
  await refresh();
  app.notify('Unused images removed.');
}
onMounted(() => void run(refresh));
</script>
<template>
  <section id="settings-view" class="library">
    <h1>{{ t('Settings') }}</h1>
    <p>{{ t('Language is saved in this browser. Story text is never translated.') }}</p>
    <section class="settings-group">
      <h2>{{ t('Device') }}</h2>
      <button class="quiet" @click="install = true">{{ t('Install app') }}</button>
    </section>
    <section class="settings-group">
      <h2>{{ t('Backup and transfer') }}</h2>
      <button id="export-data" class="quiet" :disabled="busy" @click="run(exportNotebook)">
        {{ t('Export notebook') }}
      </button>
      <button id="import-data" class="quiet" :disabled="busy" @click="file?.click()">
        {{ t('Import notebook') }}
      </button>
      <input
        ref="file"
        type="file"
        accept=".json,application/json"
        hidden
        @change="importNotebook"
      />
    </section>
    <section class="character-section">
      <h2>{{ t('Image storage') }}</h2>
      <p v-if="usage" id="media-usage" class="hint" role="status">
        {{ t('Storage used') }}:
        {{
          new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(usage.bytes / 1048576)
        }}
        / {{ usage.maxBytes / 1048576 }} MiB · {{ t('Images') }}: {{ usage.assets }} ·
        {{ t('Unused images') }}: {{ usage.unreferenced.length }}
      </p>
      <button class="quiet" :disabled="busy" @click="run(refresh)">
        {{ t('Refresh storage usage') }}
      </button>
      <button
        class="danger"
        :disabled="busy || !usage?.unreferenced.length"
        @click="run(removeUnused)"
      >
        {{ t('Delete unused images') }}
      </button>
    </section>
    <ModalDialog v-if="install" title="Keep your notebook close." @close="install = false">
      <p>
        {{
          t(
            'On Android Firefox, open the browser menu and choose Install or Add to Home screen. On Chrome, choose Add to Home screen, then Install when offered.',
          )
        }}
      </p>
      <p class="hint">
        {{
          t(
            'Use your trusted HTTPS address. Installation support depends on the browser. The app needs a connection to open your private stories and generate replies.',
          )
        }}
      </p>
      <button v-if="installPrompt" class="primary" @click="run(installApplication)">
        {{ t('Install Storychat') }}
      </button>
    </ModalDialog>
  </section>
</template>
