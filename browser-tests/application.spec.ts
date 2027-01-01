import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

async function login(page: Page, locale = 'en') {
  await page.addInitScript(
    (locale) => localStorage.setItem('storychat:ui-language', locale),
    locale,
  );
  await page.goto('/');
  await page.locator('#password').fill('synthetic-preview-password');
  await page.locator('#login-form button').click();
  await expect(page.locator('#library-view')).toBeVisible();
}
for (const [width, locale] of [
  [360, 'en'],
  [390, 'en'],
  [360, 'de'],
  [390, 'de'],
  [1280, 'en'],
] as const) {
  test(`migrated story persona at ${width}px in ${locale}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width < 500 ? 800 : 900 });
    await login(page, locale);
    const id = randomUUID();
    const createdAt = '2020-01-01T10:00:00Z';
    const character = {
      id: 'legacy-guide',
      name: 'Rowan',
      definition: 'A guide.',
      version: 1,
      createdAt,
    };
    const persona = {
      id: 'legacy-player',
      name: 'Original Player',
      definition: '',
      version: 1,
      createdAt,
    };
    const imported = await page.request.post('/api/import', {
      data: {
        format: 'storychat',
        version: 1,
        library: [],
        stories: [
          {
            id,
            title: 'The migrated harbor conversation',
            character,
            persona,
            controls: { tone: 'Natural', detail: 'balanced', length: 'medium' },
            revision: 0,
            scene: null,
            messages: [
              { id: 'old-question', role: 'user', text: 'I brought the lantern.', createdAt },
              { id: 'old-answer', role: 'assistant', text: 'Set it beside the chart.', createdAt },
            ],
            memories: [],
            threads: [],
            relationship: [],
            thoughts: [],
            summary: '',
            generations: [],
            suppression: [],
          },
        ],
      },
    });
    expect(imported.status()).toBe(201);
    const personaName = `Samira Linden — Harbor Cartographer and Apprentice Lighthouse Keeper (${width} ${locale})`;
    const creation = await page.request.post('/api/personas', {
      data: { name: personaName, definition: 'An apprentice lighthouse keeper.' },
    });
    expect(creation.status()).toBe(201);
    const libraryPersona = await creation.json();
    await page.goto('/#story/' + id);
    const gear = page.locator('#writing-toggle');
    const dialog = page.getByRole('dialog');
    const message = page.locator('#message');
    await message.fill('Unsent draft stays here.');
    await gear.focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('story-settings.png') });
    await dialog
      .getByRole('button', { name: locale === 'de' ? 'Deine Persona' : 'Player persona' })
      .click();
    const picker = dialog.getByRole('combobox');
    const save = dialog.getByRole('button', {
      name: locale === 'de' ? 'Persona speichern' : 'Save persona',
    });
    await expect(picker).toBeEnabled();
    await expect(save).toBeDisabled();
    await page.screenshot({ path: testInfo.outputPath('picker-disabled.png') });
    await picker.selectOption(libraryPersona.id);
    await picker.focus();
    await page.keyboard.press('Tab');
    await expect(save).toBeFocused();
    await page.screenshot({ path: testInfo.outputPath('picker-selected.png') });
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(gear).toBeFocused();
    await expect(page.locator('#story-kicker')).toContainText(personaName);
    await expect(message).toHaveValue('Unsent draft stays here.');
    await page.reload();
    await expect(page.locator('#story-kicker')).toContainText(personaName);
    await expect(page.locator('#message-old-question .message-label')).toHaveText(
      'Original Player',
    );
    await expect(page.locator('#message-old-question')).toContainText('I brought the lantern.');
    await expect(page.locator('#message-old-answer .message-label')).toHaveText('Rowan');
    await expect(page.locator('#message-old-answer')).toContainText('Set it beside the chart.');
    await expect(message).toHaveValue('Unsent draft stays here.');
    await page.locator('#send').click();
    await expect(
      page.locator('#messages .message.user').last().locator('.message-label'),
    ).toHaveText(personaName);
    await expect(page.locator('#messages .message').last()).toContainText('FAKE DEMO');
    await page.screenshot({ path: testInfo.outputPath('history.png') });

    if (width === 360 && locale === 'de') {
      for (const size of [85, 150]) {
        await page.evaluate(
          (value) => localStorage.setItem('storychat.chatTextSize.v1', String(value)),
          size,
        );
        await page.reload();
        await expect(page.locator('#message-old-question .message-label')).toHaveText(
          'Original Player',
        );
        await page.screenshot({ path: testInfo.outputPath(`history-${size}.png`) });
      }
      await page.route(
        '**/api/library?summary=true',
        async (route) => {
          await expect(dialog.getByRole('status')).toHaveText('Personas werden geladen …');
          await page.screenshot({ path: testInfo.outputPath('picker-loading.png') });
          await route.abort();
        },
        { times: 1 },
      );
      await gear.click();
      await dialog.getByRole('button', { name: 'Deine Persona' }).click();
      await expect(dialog.getByRole('alert')).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath('picker-error.png') });
      await page.route(
        '**/api/library?summary=true',
        (route) => route.fulfill({ json: { characters: [], personas: [], stories: [] } }),
        { times: 1 },
      );
      await dialog.getByRole('button', { name: 'Erneut versuchen' }).click();
      await expect(
        dialog.getByText('Erstelle eine Persona in der Bibliothek', { exact: false }),
      ).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath('picker-empty.png') });
    }
  });
}
test('new story, safe narration, validated reply, memory operations and regeneration', async ({
  page,
}) => {
  await login(page);
  await page.locator('#new-story').click();
  const modal = page.getByRole('dialog');
  await modal.locator('input[name=title]').fill('Synthetic browser journey');
  await modal.locator('#character-choice').selectOption({ index: 1 });
  await modal.getByLabel('Persona name', { exact: true }).fill('Synthetic new-story persona');
  const details = modal.getByLabel('Persona details', { exact: true });
  await expect(details).toHaveAttribute('maxlength', '16000');
  await details.fill('Original synthetic backstory.\n'.repeat(300).trimEnd());
  await modal.locator('button.primary').click();
  await expect(page.locator('#story-view')).toBeVisible();
  await page.locator('#message').fill('Browser *narration* <img src=x onerror=alert(1)>');
  await page.locator('#send').click();
  await expect(page.locator('#messages')).toContainText('FAKE DEMO');
  await expect(page.locator('#messages img')).toHaveCount(0);
  await expect(page.locator('#message')).toHaveValue('');
  page.once('dialog', (dialog) => dialog.accept());
  const replacement = page.waitForResponse(
    (r) => r.url().endsWith('/turns/replace') && r.request().method() === 'POST',
  );
  await page
    .getByRole('button', { name: 'Regenerate reply', exact: true })
    .click({ noWaitAfter: true });
  expect((await replacement).status()).toBe(202);
  await expect(page.locator('#generation-status')).not.toContainText('taking shape');
});
test('story drafts and reading position survive settings, back and reload', async ({ page }) => {
  await login(page);
  await page.locator('.story-card').filter({ hasText: 'The observatory garden' }).click();
  await expect(page.locator('#story-view')).toBeVisible();
  await page.locator('#message').fill('  Unsent draft 😀\nsecond line  ');
  await page.evaluate(() => window.scrollTo(0, 1200));
  await page.waitForTimeout(350);
  const before = await page.locator('#messages .message').evaluateAll((nodes) => {
    const node = nodes.find((n) => n.getBoundingClientRect().bottom > 0);
    return { id: node?.id, top: node?.getBoundingClientRect().top };
  });
  await page.locator('#back').click();
  await expect(page.locator('#library-view')).toBeVisible();
  await page.locator('#nav-settings').click();
  await expect(page.locator('#settings-view')).toBeVisible();
  await page.goBack();
  await page.locator('.story-card').filter({ hasText: 'The observatory garden' }).click();
  await expect(page.locator('#message')).toHaveValue('  Unsent draft 😀\nsecond line  ');
  await page.waitForTimeout(100);
  expect(
    await page.locator('#' + before.id).evaluate((n) => n.getBoundingClientRect().top),
  ).toBeCloseTo(before.top!, 0);
  await page.reload();
  await expect(page.locator('#message')).toHaveValue('  Unsent draft 😀\nsecond line  ');
});
test('library editor preserves raw drafts and saved persona fields', async ({ page }) => {
  await login(page);
  await page.locator('#nav-personas').click();
  await page.locator('#create-persona').click();
  const modal = page.getByRole('dialog');
  await modal.locator('input[name=name]').fill('Synthetic browser persona');
  const draft = '  Draft\nwith Unicode 😀  '.repeat(500);
  const details = modal.locator('textarea[name=definition]');
  await expect(details).toHaveAttribute('maxlength', '16000');
  await details.fill(draft);
  await expect(modal.getByText(`${draft.length} / 16000`, { exact: true })).toBeVisible();
  await modal.getByRole('button', { name: 'Close', exact: true }).click();
  await page.locator('#create-persona').click();
  await expect(details).toHaveValue(draft);
  await modal.locator('input[name=age]').fill('0');
  await modal.locator('button.primary').click();
  await expect(page.locator('#persona-view')).toContainText('Synthetic browser persona');
  await expect(page.locator('#persona-view')).toContainText('0');
});
test('lore drafts survive close/reopen and saved edits can be removed', async ({ page }) => {
  await login(page);
  await page.locator('.story-card').filter({ hasText: 'The observatory garden' }).click();
  await page
    .getByText('Add Lore', { exact: true })
    .evaluate((n) => ((n.closest('details') as HTMLDetailsElement).open = true));
  await page.getByText('Add Lore', { exact: true }).click();
  await page.locator('#lore-title').fill('Synthetic guild');
  await page.locator('#lore-text').fill('Untrusted <script> cannot execute. Unicode 🌿');
  await page.getByRole('checkbox', { name: 'Always include' }).check();
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await page.locator('#story-tools summary').click();
  await page.getByText('Add Lore', { exact: true }).click();
  await expect(page.locator('#lore-list')).toContainText('Synthetic guild');
  await page.locator('#lore-list').getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Always include' })).toBeChecked();
  await expect(page.locator('#lore-text')).toHaveValue(
    'Untrusted <script> cannot execute. Unicode 🌿',
  );
  const title = page.locator('#lore-title');
  const alert = page.locator('#lore-form').getByRole('alert');
  const saveLore = page.getByRole('button', { name: 'Save lore', exact: true });
  await title.fill(' ');
  await saveLore.click();
  await expect(alert).toHaveText('Enter a title for this lore entry.');
  await expect(saveLore).toBeFocused();
  await expect(page.locator('#lore-text')).toHaveValue(
    'Untrusted <script> cannot execute. Unicode 🌿',
  );
  await title.fill('Synthetic guild');
  await saveLore.click();
  await expect(page.locator('#lore-list')).toContainText('Saved');
  await expect(alert).toHaveCount(0);
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#lore-list').getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.locator('#lore-list')).not.toContainText('Synthetic guild');
});

test('memory source return, correction, pin and removal preserve the transcript', async ({
  page,
}) => {
  await login(page);
  await page.locator('.story-card').filter({ hasText: 'The observatory garden' }).click();
  await page.evaluate(() => window.scrollTo(0, 1200));
  await page.waitForTimeout(100);
  await page.locator('#inspect-toggle').click();
  const entry = page.locator('.state-entry').filter({ hasText: 'Synthetic garden fact 0:' });
  await entry
    .getByRole('button', { name: /View source message/ })
    .first()
    .click();
  await expect(
    page.getByRole('button', { name: 'Return to reading position', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Return to reading position', exact: true }).click();
  await entry.getByRole('button', { name: 'Correct', exact: true }).click();
  const modal = page.getByRole('dialog');
  await modal.locator('textarea').fill('Browser-corrected synthetic fact');
  await modal.locator('button.primary').click();
  const corrected = page
    .locator('.state-entry')
    .filter({ hasText: 'Browser-corrected synthetic fact' });
  await expect(corrected).toContainText('Owner corrected');
  await corrected.getByRole('button', { name: 'Unpin', exact: true }).click();
  await expect(corrected.getByRole('button', { name: 'Pin', exact: true })).toBeVisible();
  page.once('dialog', (d) => d.accept());
  await corrected.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(corrected).toHaveCount(0);
  await expect(page.locator('#messages .user')).toHaveCount(18);
});

test('logout directly from a story does not recreate private drafts during teardown', async ({
  page,
}) => {
  await login(page);
  await page.locator('.story-card').filter({ hasText: 'The observatory garden' }).click();
  await page.locator('#message').fill('Private synthetic draft');
  await page.evaluate(() => document.querySelector<HTMLButtonElement>('#logout')?.click());
  await expect(page.locator('#login-view')).toBeVisible();
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter(
        (k) => k.startsWith('storychat:editor:v1:') || k.startsWith('storychat:draft:'),
      ),
    ),
  ).toEqual([]);
});

test('lost send response resumes the same request and cannot duplicate the turn', async ({
  page,
}) => {
  await login(page);
  await page.locator('.story-card').filter({ hasText: 'An independent journey' }).click();
  let first = true;
  await page.route('**/turns', async (route) => {
    if (first) {
      first = false;
      await route.fetch();
      await route.abort();
    } else await route.continue();
  });
  await page.locator('#message').fill('Synthetic ambiguous send');
  await page.locator('#send').click();
  await expect(
    page.getByRole('button', { name: 'Resume the same send', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Resume the same send', exact: true }).click();
  await expect(page.locator('#generation-status')).not.toContainText(
    'last send could not be confirmed',
  );
  await expect(
    page.locator('#messages .user').filter({ hasText: 'Synthetic ambiguous send' }),
  ).toHaveCount(1);
  await expect(page.locator('#messages')).toContainText('FAKE DEMO');
});

test('media-aware character import previews inert data and creates a new library identity', async ({
  page,
}) => {
  await login(page);
  const library = await (await page.request.get('/api/library?summary=true')).json();
  const original = library.characters[0];
  const exported = await (
    await page.request.get('/api/characters/' + original.id + '/export')
  ).json();
  await page.locator('#nav-characters').click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'synthetic-character.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(exported)),
  });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Import preview');
  await expect(dialog.locator('img')).toBeVisible();
  const imported = page.waitForResponse(
    (r) => r.url().endsWith('/api/items/import') && r.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Import as new item', exact: true }).click();
  const result = await (await imported).json();
  expect(result.data.id).not.toBe(original.id);
  await expect(page.locator('#character-view')).toContainText(original.name);
});
test('reading size persists and latest-turn narration controls preserve the selected text', async ({
  page,
}, info) => {
  await login(page);
  await page.locator('.story-card').filter({ hasText: 'An independent journey' }).click();
  await page.locator('#message').fill('Synthetic reading preference check');
  const sent = page.waitForResponse(
    (r) => r.url().endsWith('/turns') && r.request().method() === 'POST',
  );
  await page.locator('#send').click();
  const generation = (await (await sent).json()).generation;
  const storyId = new URL(page.url()).hash.slice('#story/'.length);
  await expect
    .poll(async () => {
      const value = await (await page.request.get('/api/stories/' + storyId)).json();
      return value.generations.find((g: { id: string }) => g.id === generation.id)?.status;
    })
    .toBe('completed');
  await page.locator('#writing-toggle').click();
  await page.getByRole('dialog').locator('summary').click();
  const increase = page.getByRole('button', { name: 'Increase text size', exact: true });
  for (let i = 0; i < 3; i++) await increase.click();
  await expect(increase).toBeDisabled();
  await page.getByRole('dialog').locator('.dialog-heading button').click();
  expect(await page.evaluate(() => localStorage.getItem('storychat.chatTextSize.v1'))).toBe('150');
  await page.reload();
  await expect(page.locator('#story-view')).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.style.getPropertyValue('--chat-text-scale')),
  ).toBe('1.5');
  await page.getByRole('button', { name: 'Edit latest message', exact: true }).click();
  const textarea = page.getByRole('dialog').locator('textarea');
  await textarea.fill('Hello scene');
  await textarea.evaluate((node: HTMLTextAreaElement) => {
    node.focus();
    node.setSelectionRange(6, 11);
    node.dispatchEvent(new Event('select'));
  });
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Mark as narration', exact: true })
    .click();
  await expect(textarea).toHaveValue('Hello *scene*');
  for (const locale of ['en', 'de'])
    for (const width of [360, 390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      // Set up locale while the original compact story chrome hides the header selector.
      await page.locator('#ui-language').selectOption(locale, { force: true });
      await page.screenshot({ path: info.outputPath(`replacement-${locale}-${width}.png`) });
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
        false,
      );
    }
});
test('late story response cannot reopen after navigation and logout clears drafts', async ({
  page,
}) => {
  await login(page);
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  let entered: () => void = () => {};
  const reached = new Promise<void>((r) => (entered = r));
  await page.route('**/api/stories/*', async (route) => {
    if (route.request().method() === 'GET') {
      entered();
      await gate;
    }
    await route.continue();
  });
  await page.locator('.story-card').first().click();
  await reached;
  await page.goBack();
  release();
  await expect(page.locator('#library-view')).toBeVisible();
  await page.waitForTimeout(100);
  await expect(page.locator('#story-view')).toHaveCount(0);
  await page.locator('#logout').click();
  await expect(page.locator('#login-view')).toBeVisible();
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter(
        (k) => k.startsWith('storychat:editor:v1:') || k.startsWith('storychat:draft:'),
      ),
    ),
  ).toEqual([]);
});
for (const locale of ['en', 'de'])
  for (const width of [360, 390, 1280])
    test(`rendered journeys ${locale} ${width}px`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await login(page, locale);
      for (const [name, action] of [
        ['stories', async () => {}],
        [
          'characters',
          async () => {
            await page.locator('#nav-characters').click();
            await expect(page.locator('#characters-view')).toBeVisible();
            await expect(page.locator('#character-search button.primary')).toBeEnabled();
            if (width < 900) {
              const search = await page.locator('#character-query').boundingBox(),
                sort = await page.locator('#character-sort').boundingBox();
              expect(search!.x).toBe(sort!.x);
              expect(search!.width).toBe(sort!.width);
            }
          },
        ],
        [
          'character-detail',
          async () => {
            await page.locator('.character-open').first().click();
            await expect(page.locator('#character-view')).toBeVisible();
            for (const heading of await page.locator('.character-section h2').all()) {
              expect(
                await heading.evaluate((node) => node.scrollWidth <= node.clientWidth),
                `Section heading must fit: ${await heading.textContent()}`,
              ).toBe(true);
            }
            await page
              .getByRole('heading', {
                name: locale === 'de' ? 'Charakterbeschreibung' : 'Character definition',
                exact: true,
              })
              .screenshot({ path: info.outputPath('definition-heading.png') });
            await page.evaluate(() => window.scrollTo(0, 0));
          },
        ],
        [
          'character-editor',
          async () => {
            await page
              .locator('.character-actions')
              .getByRole('button', { name: locale === 'de' ? 'Bearbeiten' : 'Edit', exact: true })
              .click();
            await expect(page.getByRole('dialog')).toBeVisible();
          },
        ],
        [
          'personas',
          async () => {
            await page.getByRole('dialog').locator('.dialog-heading button').click();
            await page.locator('#nav-personas').click();
            await expect(page.locator('#personas-view')).toBeVisible();
          },
        ],
        [
          'persona-editor',
          async () => {
            await page.locator('#create-persona').click();
            await expect(page.getByRole('dialog')).toBeVisible();
          },
        ],
        [
          'settings',
          async () => {
            await page.getByRole('dialog').locator('.dialog-heading button').click();
            await page.locator('#nav-settings').click();
            await expect(page.locator('#media-usage')).toContainText('MiB');
          },
        ],
        [
          'transfer-error',
          async () => {
            await page.route('**/api/export', (route) =>
              route.fulfill({
                status: 413,
                contentType: 'application/json',
                body: JSON.stringify({ error: { code: 'transfer_limit', message: 'UNTRUSTED' } }),
              }),
            );
            await page.locator('#export-data').click();
            await expect(page.locator('#notice')).not.toContainText('UNTRUSTED');
            await expect(page.locator('#notice')).toBeVisible();
          },
        ],
        [
          'story',
          async () => {
            await page.locator('#nav-stories').click();
            await page.locator('.story-card').filter({ hasText: 'The observatory garden' }).click();
            await expect(page.locator('#story-view')).toBeVisible();
            expect((await page.locator('.story-heading').boundingBox())!.height).toBeLessThan(110);
          },
        ],
        [
          'memory',
          async () => {
            await page.locator('#inspect-toggle').click();
            await expect(page.locator('#state-panel')).toBeVisible();
          },
        ],
        [
          'writing',
          async () => {
            if (width < 900) await page.locator('#state-panel .state-heading button').click();
            await page.locator('#writing-toggle').click();
            await expect(page.getByRole('dialog')).toBeVisible();
            await page.getByRole('dialog').locator('summary').click();
          },
        ],
        [
          'lore',
          async () => {
            await page.getByRole('dialog').locator('.dialog-heading button').click();
            await page.locator('#story-tools summary').click();
            await page.locator('#story-tools button').first().click();
            await page
              .locator('#lore-title')
              .fill('Long synthetic title — ' + 'Original background '.repeat(3));
            await page.locator('#lore-text').fill('Original synthetic lore 🌿\n'.repeat(20));
          },
        ],
      ] as const) {
        await action();
        await page.screenshot({ path: info.outputPath(name + '.png'), fullPage: false });
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
          false,
        );
      }
      expect(errors).toEqual([]);
    });
for (const locale of ['en', 'de'])
  for (const width of [360, 390, 1280])
    test(`action menus dismiss after activation ${locale} ${width}px`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await login(page, locale);
      await page.locator('.story-card').filter({ hasText: 'The observatory garden' }).click();
      const menu = page.locator('#story-tools');
      await menu.locator('summary').click();
      await expect(menu).toHaveAttribute('open', '');
      await page.screenshot({ path: info.outputPath('story-menu-open.png') });
      await menu.getByRole('button').first().click();
      await expect(menu).not.toHaveAttribute('open');
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.screenshot({ path: info.outputPath('lore-menu-dismissed.png') });
      await page.getByRole('dialog').locator('.dialog-heading button').click();
      await expect(menu.locator('summary')).toBeFocused();
      await menu.locator('summary').press('Enter');
      const thoughts = page.locator('#messages .message.thought');
      const count = await thoughts.count();
      await menu.getByRole('button').last().focus();
      await menu.getByRole('button').last().press('Enter');
      await expect(menu).not.toHaveAttribute('open');
      await expect(thoughts).toHaveCount(count + 1);
      const thoughtMenu = thoughts.last().locator('.action-menu');
      await thoughtMenu.locator('summary').click();
      page.once('dialog', (dialog) => dialog.dismiss());
      await thoughtMenu
        .getByRole('button', {
          name: locale === 'de' ? 'Gedanken löschen' : 'Delete thought',
          exact: true,
        })
        .click();
      await expect(thoughtMenu).not.toHaveAttribute('open');
      await expect(thoughts).toHaveCount(count + 1);
      await expect(thoughtMenu.locator('summary')).toBeFocused();
      await page.screenshot({ path: info.outputPath('thought-menu-dismissed.png') });
      await page.locator('#back').click();
      await page.locator('#nav-characters').click();
      await page.locator('.character-open').first().click();
      const libraryMenu = page.locator('#character-view .action-menu');
      await libraryMenu.locator('summary').click();
      const download = page.waitForEvent('download');
      await libraryMenu.getByRole('button').first().click();
      await download;
      await expect(libraryMenu).not.toHaveAttribute('open');
      await expect(libraryMenu.locator('summary')).toBeFocused();
      await page.screenshot({ path: info.outputPath('library-menu-dismissed.png') });
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
        false,
      );
    });

test('a delayed story poll cannot undo a memory mutation and polling continues', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page);
  await page.locator('.story-card').filter({ hasText: 'The observatory garden' }).click();
  await expect(page.locator('#story-view')).toBeVisible();
  const id = new URL(page.url()).hash.split('/')[1];
  const entry = page
    .locator('.state-entry')
    .filter({ has: page.getByRole('button', { name: 'Pin', exact: true }) })
    .first();
  const entryId = await entry.getAttribute('data-entry-id');
  const fixedEntry = page.locator(`[data-entry-id="${entryId}"]`);
  let captured!: () => void, release!: () => void;
  const ready = new Promise<void>((resolve) => (captured = resolve));
  const held = new Promise<void>((resolve) => (release = resolve));
  let hold = true;
  await page.route('**/api/stories/' + id, async (route) => {
    if (hold && route.request().method() === 'GET') {
      hold = false;
      const response = await route.fetch(),
        body = await response.text();
      captured();
      await held;
      await route.fulfill({ response, body });
    } else await route.continue();
  });
  try {
    const stale = page.waitForResponse(
      (r) => r.url().endsWith('/api/stories/' + id) && r.request().method() === 'GET',
    );
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await ready;
    await fixedEntry.getByRole('button', { name: 'Pin', exact: true }).click();
    await expect(fixedEntry.getByRole('button', { name: 'Unpin', exact: true })).toBeVisible();
    release();
    await (await stale).finished();
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    await expect(fixedEntry.getByRole('button', { name: 'Unpin', exact: true })).toBeVisible();
    // A discarded in-flight poll must not stop the polling loop.
    await page.waitForRequest(
      (r) => r.url().endsWith('/api/stories/' + id) && r.method() === 'GET',
      { timeout: 7000 },
    );
    await expect(fixedEntry.getByRole('button', { name: 'Unpin', exact: true })).toBeVisible();
  } finally {
    release();
  }
});

for (const locale of ['en', 'de'])
  for (const width of [360, 390, 1280])
    test(`legacy import supports lore ${locale} ${width}px`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await login(page, locale);
      const exported = await (await page.request.get('/api/export')).json();
      const notebook = exported.data ?? exported;
      const story = structuredClone(notebook.stories[0]);
      story.id = crypto.randomUUID();
      story.title = 'Synthetic legacy lore ' + locale + ' ' + width;
      story.character.cover = '';
      story.persona.cover = '';
      delete story.lore;
      delete story.thoughtRequests;
      const imported = await page.request.post('/api/import', {
        data: { format: 'storychat', version: 1, library: [], stories: [story] },
      });
      expect(imported.status()).toBe(201);
      const dto = await (await page.request.get('/api/stories/' + story.id)).json();
      expect(dto.lore).toEqual([]);
      expect(dto.thoughtRequests).toEqual([]);
      await page.goto('/#story/' + story.id);
      await page.locator('#story-tools summary').click();
      await page
        .getByRole('button', {
          name: locale === 'de' ? 'Lore hinzufügen' : 'Add Lore',
          exact: true,
        })
        .click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.locator('#lore-title').fill('Synthetic legacy background');
      await page.locator('#lore-text').fill('Original synthetic lore after a legacy import. 🌿');
      const checkbox = page.getByRole('checkbox', {
        name: locale === 'de' ? 'Immer einbeziehen' : 'Always include',
        exact: true,
      });
      await checkbox.check();
      await page.locator('#lore-text').focus();
      await page.keyboard.press('Tab');
      await expect(checkbox).toBeFocused();
      await page
        .getByRole('dialog')
        .screenshot({ path: info.outputPath('lore-option-focused.png') });
      await page
        .getByRole('button', {
          name: locale === 'de' ? 'Lore speichern' : 'Save lore',
          exact: true,
        })
        .click();
      await expect(page.locator('#lore-list')).toContainText('Synthetic legacy background');
      await expect(page.locator('#lore-list')).toContainText(
        locale === 'de' ? 'Immer einbezogen' : 'Always included',
      );
      await page.screenshot({ path: info.outputPath('legacy-lore-saved.png') });
      await page.getByRole('dialog').locator('.dialog-heading button').click();
      await page.reload();
      await page.locator('#story-tools summary').click();
      await page
        .getByRole('button', {
          name: locale === 'de' ? 'Lore hinzufügen' : 'Add Lore',
          exact: true,
        })
        .click();
      await expect(page.locator('#lore-list')).toContainText('Synthetic legacy background');
    });
