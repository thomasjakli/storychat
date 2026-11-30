import { german } from './translations.ts';
import type { StorageLike } from './drafts.ts';
export type Locale = 'en' | 'de';
export function readLocale(storage?: Pick<StorageLike, 'getItem'>): Locale {
  try {
    return storage?.getItem('storychat:ui-language') === 'de' ? 'de' : 'en';
  } catch {
    return 'en';
  }
}
export function translate(source: string, locale: Locale): string {
  return locale === 'de' ? (german[source] ?? source) : source;
}
