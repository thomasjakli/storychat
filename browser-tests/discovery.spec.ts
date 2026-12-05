import { expect, test } from '@playwright/test';

for (const [width, language, readingSize] of [
  [360, 'en', '85'],
  [390, 'en', '150'],
  [360, 'de', '150'],
  [390, 'de', '85'],
  [1280, 'en', '100'],
] as const) {
  test(`discovery starter at ${width}px in ${language}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width < 500 ? 800 : 920 });
    await page.addInitScript(
      ({ language, readingSize }) => {
        localStorage.setItem('storychat:ui-language', language);
        localStorage.setItem('storychat.chatTextSize.v1', readingSize);
      },
      { language, readingSize },
    );
    await page.goto('/#discover');
    await page.locator('#password').fill('synthetic-preview-password');
    await page.locator('#login-form button').click();
    const view = page.locator('.discovery-view');
    await expect(view.locator('article')).toHaveCount(3);
    const noOverflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(await noOverflow()).toBe(true);
    await page.screenshot({ path: info.outputPath('shelf.png'), fullPage: true });
    const ideaButton = view.getByRole('button', {
      name: /Create from an idea|Aus einer Idee erstellen/,
    });
    await ideaButton.click();
    const ideaDialog = page.getByRole('dialog');
    const ideaField = ideaDialog.getByRole('textbox');
    const submitIdea = ideaDialog.getByRole('button', {
      name: /Generate one story|Eine Geschichte erstellen/,
    });
    await expect(ideaField).toBeFocused();
    await expect(submitIdea).toBeDisabled();
    await page.screenshot({ path: info.outputPath('idea-empty.png') });
    await ideaField.fill(
      language === 'de'
        ? 'Eine stille Uhrmacherin auf einer Insel.'
        : 'A quiet watchmaker on an island.',
    );
    await expect(submitIdea).toBeEnabled();
    expect(await noOverflow()).toBe(true);
    await page.screenshot({ path: info.outputPath('idea-ready.png') });
    await page.keyboard.press('Escape');
    await expect(ideaButton).toBeFocused();
    await page.route(/\/api\/discovery\?language=/, async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: {
          ...(await response.json()),
          request: { id: 'synthetic-timeout', status: 'failed', error: 'discovery_timeout' },
        },
      });
    });
    await page.reload();
    await expect(view.getByRole('status')).toHaveText(
      language === 'de'
        ? 'Die Suche hat zu lange gedauert. Deine bisherigen Geschichten sind weiterhin da.'
        : 'Story discovery took too long. Your previous stories are still here.',
    );
    await expect(view.locator('article')).toHaveCount(3);
    expect(await noOverflow()).toBe(true);
    await page.screenshot({ path: info.outputPath('timeout.png') });
    const preview = view.locator('article').first().getByRole('button');
    await preview.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('textarea')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('preview.png') });
    await dialog.getByRole('button', { name: /Reveal spoilers|Spoiler anzeigen/ }).click();
    await expect(dialog.locator('textarea')).toHaveCount(14);
    await expect(dialog.locator('textarea').first()).toBeFocused();
    expect(
      await dialog
        .locator('textarea')
        .first()
        .evaluate((field) => field.scrollTop),
    ).toBe(0);
    await expect(dialog.locator('textarea').first()).toHaveValue(
      language === 'de' ? /Gezeitentabelle[\s\S]*Bruders/ : /tide table[\s\S]*brother/,
    );
    await page.screenshot({ path: info.outputPath('spoilers.png') });
    const opening = dialog.getByLabel(language === 'de' ? 'Eröffnungsszene' : 'Opening scene', {
      exact: true,
    });
    await expect(opening).toHaveValue(
      language === 'de' ? /Mara hält ihre Laterne/ : /Mara holds her lantern/,
    );
    await opening.fill('A new synthetic opening.');
    await expect(
      dialog.getByRole('button', { name: /Start story|Geschichte starten/ }),
    ).toBeDisabled();
    await dialog
      .getByRole('button', { name: /Save story setup|Ausgangslage speichern/ })
      .scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath('spoiler-actions.png') });
    expect(await noOverflow()).toBe(true);
    await page.keyboard.press('Escape');
    await expect(preview).toBeFocused();
    await preview.click();
    await dialog.getByRole('button', { name: /Reveal spoilers|Spoiler anzeigen/ }).click();
    await expect(opening).toHaveValue('A new synthetic opening.');
    await dialog.getByRole('button', { name: /Discard draft|Entwurf verwerfen/ }).click();
    await page.keyboard.press('Escape');
    await preview.click();
    await dialog.locator('input').fill('Ari');
    await dialog.getByRole('button', { name: /Start story|Geschichte starten/ }).click();
    await expect(page.locator('#story-view')).toBeVisible();
    await expect(page.locator('#messages')).toContainText(
      language === 'de' ? 'Die Ebbe legt grüne Stufen' : 'The ebb exposes green steps',
    );
    expect(
      await page.evaluate(() =>
        Number(document.documentElement.style.getPropertyValue('--chat-text-scale')),
      ),
    ).toBe(Number(readingSize) / 100);
    expect(await noOverflow()).toBe(true);
    await page.screenshot({ path: info.outputPath('opening.png') });
  });
}

test('discovery shelf shows loading, error, empty and pending states on a phone', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 800 });
  let release: () => void = () => {};
  const first = new Promise<void>((resolve) => (release = resolve));
  let attempt = 0;
  const title = 'Synthetic ' + 'LongUnbrokenStoryTitle'.repeat(5);
  await page.route(/\/api\/discovery\?language=/, async (route) => {
    attempt++;
    if (attempt === 1) {
      await first;
      await route.fulfill({ status: 500, json: { error: { code: 'invalid' } } });
      return;
    }
    await route.fulfill({
      json: {
        items:
          attempt === 2
            ? []
            : [
                {
                  id: 'synthetic-long-title',
                  title,
                  characterName: 'Ari',
                  genre: 'Mystery',
                  hook: 'A tense arrival at the harbor.',
                  premise: 'An original synthetic preview.',
                  expectations: 'Uneasy teamwork',
                  role: 'You arrive at the port.',
                  situation: 'A lantern casts a shadow.',
                  kept: false,
                },
              ],
        request: null,
        available: true,
      },
    });
  });
  const submissions: string[] = [];
  const reads: string[] = [];
  await page.route(/\/api\/discovery\/batches\//, (route) => {
    const id = route.request().url().split('/').at(-1)!;
    if (route.request().method() === 'POST') {
      submissions.push(id);
      return route.abort();
    }
    reads.push(id);
    return route.fulfill({
      json: { request: { id, status: reads.length === 1 ? 'pending' : 'complete' } },
    });
  });
  await page.goto('/#discover');
  await page.locator('#password').fill('synthetic-preview-password');
  await page.locator('#login-form button').click();
  const view = page.locator('.discovery-view');
  await expect(view.getByRole('status')).toBeVisible();
  await page.screenshot({ path: info.outputPath('loading.png') });
  release();
  await expect(view.getByRole('alert')).toBeVisible();
  await page.screenshot({ path: info.outputPath('error.png') });
  await view.getByRole('button', { name: 'Try again' }).click();
  await expect(view.getByText('No story starters available.')).toBeVisible();
  await page.screenshot({ path: info.outputPath('empty.png') });
  await view.getByRole('button', { name: 'Find me three new stories' }).click();
  await expect(view.getByText('Looking for new stories…')).toBeVisible();
  await expect(view.getByRole('button', { name: 'Find me three new stories' })).toBeDisabled();
  await expect.poll(() => submissions.length).toBe(1);
  await expect.poll(() => reads[0]).toBe(submissions[0]);
  await page.screenshot({ path: info.outputPath('pending.png') });
  await expect(view.getByRole('heading', { name: title })).toBeVisible();
  expect(submissions).toHaveLength(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('long-title.png') });
});

test('scripted discovery follows language changes and supports two refreshes without randomUUID', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => Object.defineProperty(crypto, 'randomUUID', { value: undefined }));
  await page.goto('/#discover');
  await page.locator('#password').fill('synthetic-preview-password');
  await page.locator('#login-form button').click();
  const view = page.locator('.discovery-view');
  await expect(view.getByRole('heading', { name: 'The Bell at Low Water' })).toBeVisible();
  await page.locator('#ui-language').selectOption('de');
  await expect(view.getByRole('heading', { name: 'Die Glocke bei Ebbe' })).toBeVisible();
  const generate = view.getByRole('button', { name: 'Drei neue Geschichten finden' });
  await expect(generate).toBeEnabled();
  await generate.click();
  await expect(generate).toBeDisabled();
  await expect(view.locator('article')).toHaveCount(6);
  const first = view.locator('article').filter({ hasText: 'Das unmarkierte Fluttor · 1' });
  await expect(first).toContainText('Nell Rivas');
  await first.getByRole('button').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Spoiler anzeigen/ }).click();
  await expect(dialog.getByLabel('Vorgeschichte und Persönlichkeit')).toHaveValue(
    /mit ihrer Tochter[\s\S]*Lehrling/,
  );
  await page.screenshot({ path: info.outputPath('generated-character.png') });
  await dialog.getByRole('button', { name: 'Für später merken' }).click();
  await dialog.getByRole('button', { name: 'Von der Merkliste entfernen' }).waitFor();
  await page.keyboard.press('Escape');
  await generate.click();
  await expect(view.locator('article')).toHaveCount(7);
  await expect(first.getByText('Gemerkt')).toBeVisible();
  const second = view.locator('article').filter({ hasText: 'Das unmarkierte Fluttor · 2' });
  await expect(second).toBeVisible();
  await page.screenshot({ path: info.outputPath('generated-shelf.png') });
  await second.getByRole('button').click();
  await dialog.getByRole('button', { name: 'Geschichte ausblenden' }).click();
  await expect(second).toHaveCount(0);
  await first.getByRole('button').click();
  await dialog.locator('input').fill('Ari');
  await dialog.getByRole('button', { name: 'Geschichte starten' }).click();
  await expect(page.locator('#messages')).toContainText('Neben dem Tor klappert ein Pegelmesser.');
});

test('empty character library offers a starter or original setup', async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => localStorage.setItem('storychat:ui-language', 'de'));
  await page.route('**/api/library?summary=true', (route) =>
    route.fulfill({ json: { characters: [], personas: [], stories: [] } }),
  );
  await page.route('**/api/characters?*', (route) =>
    route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 30, hasMore: false } }),
  );
  await page.goto('/#characters');
  await page.locator('#password').fill('synthetic-preview-password');
  await page.locator('#login-form button').click();
  await expect(page.getByRole('button', { name: 'Eigene Geschichte erstellen' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('empty-library.png') });
  await page.getByRole('button', { name: 'Geschichte auswählen' }).click();
  await expect(page.getByRole('heading', { name: 'Die Glocke bei Ebbe' })).toBeVisible();
});

test('one idea adds an independent editable starter and keeps the surprise batch', async ({
  page,
}) => {
  await page.goto('/#discover');
  await page.locator('#password').fill('synthetic-preview-password');
  await page.locator('#login-form button').click();
  const view = page.locator('.discovery-view');
  const surprise = view.getByRole('button', { name: 'Find me three new stories' });
  await surprise.click();
  await expect(surprise).toBeDisabled();
  await expect(surprise).toBeEnabled();
  const previous = await view.locator('article').count();
  await view.getByRole('button', { name: 'Create from an idea' }).click();
  const dialog = page.getByRole('dialog');
  const idea = 'A quiet watchmaker on an island.';
  await dialog.getByLabel('Your story idea').fill(idea);
  await page.keyboard.press('Escape');
  await page.reload();
  await view.getByRole('button', { name: 'Create from an idea' }).click();
  await expect(dialog.getByLabel('Your story idea')).toHaveValue(idea);
  await dialog.getByRole('button', { name: 'Generate one story' }).click();
  await expect(view.getByRole('button', { name: 'Find me three new stories' })).toBeDisabled();
  await expect(view.locator('article')).toHaveCount(previous + 1);
  const starter = view.locator('article').first();
  await expect(starter.getByText(idea)).toBeVisible();
  await starter.getByRole('button', { name: 'Preview story' }).click();
  await dialog.getByRole('button', { name: 'Reveal spoilers and edit' }).click();
  await expect(dialog.getByLabel('Character history and personality')).toBeEditable();
  await dialog.getByLabel('Persona name').fill('Ari');
  await dialog.getByRole('button', { name: 'Start story' }).click();
  await expect(page.locator('#story-view')).toBeVisible();
});
