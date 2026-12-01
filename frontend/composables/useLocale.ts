import { ref, watch } from 'vue';
import { readLocale, translate } from '../../shared/locale.ts';
import type { Locale } from '../../shared/locale.ts';

function savedLocale(): Locale {
  try {
    return readLocale(localStorage);
  } catch {
    return 'en';
  }
}
export const locale = ref<Locale>(savedLocale());
export function t(source: string): string {
  return translate(source, locale.value);
}
watch(
  locale,
  (value) => {
    try {
      localStorage.setItem('storychat:ui-language', value);
    } catch {
      /* Per-page preference still works. */
    }
    document.documentElement.lang = value;
    document.title =
      value === 'de'
        ? 'Storychat · Deine Geschichte geht weiter'
        : 'Storychat · Your story continues';
  },
  { immediate: true },
);
