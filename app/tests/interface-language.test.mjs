import test from 'node:test';
import assert from 'node:assert/strict';
import { readLocale, translate } from '../../shared/locale.ts';
test('locale defaults independently per profile and tolerates blocked storage', () => {
  for (const value of [null, 'EN', 'invalid'])
    assert.equal(readLocale({ getItem: () => value }), 'en');
  assert.equal(readLocale({ getItem: () => 'de' }), 'de');
  assert.equal(
    readLocale({
      getItem() {
        throw Error('blocked');
      },
    }),
    'en',
  );
});
test('translation selects interface copy without changing unknown authored text', () => {
  assert.equal(translate('Stories', 'de'), 'Geschichten');
  assert.equal(translate('Stories', 'en'), 'Stories');
  for (const text of ['Original *story* 😀', '  Draft\ntext  ', '<script>alert(1)</script>'])
    assert.equal(translate(text, 'de'), text);
});
