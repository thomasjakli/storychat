import test from 'node:test';
import assert from 'node:assert/strict';
import { german } from '../../shared/translations.ts';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
test('German dictionary entries are nonempty and every literal Vue UI label is translated', () => {
  assert.ok(Object.keys(german).length > 200);
  assert.ok(Object.entries(german).every(([en, de]) => en.trim() && de.trim()));
  const missing = new Set();
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (path.endsWith('.vue'))
        for (const match of readFileSync(path, 'utf8').matchAll(/\bt\('([^']+)'\)/g))
          if (!Object.hasOwn(german, match[1])) missing.add(match[1]);
    }
  }
  walk(new URL('../../frontend', import.meta.url).pathname.replace(/^\/(.:)/, '$1'));
  assert.deepEqual([...missing], []);
});
