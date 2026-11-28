import { createApp, defineComponent, h, ref, computed, nextTick } from 'vue';

type Memory = { id: string; text: string; kind?: string; pinned?: boolean; corrected?: boolean; conflict?: boolean; sources?: string[] };
type Options = { memories: unknown; initialQuery: string; initialPage: number; onQuery: (value: string) => void; onPage: (page: number) => void; translate: (value: string) => string; source: (id: string) => void; pin: (entry: Memory) => void; correct: (entry: Memory) => void; remove: (entry: Memory) => void };

function parseMemories(value: unknown): Memory[] {
  if (!Array.isArray(value)) throw new Error('Invalid memories');
  return value.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Invalid memory');
    const m = item as Record<string, unknown>;
    if (typeof m.id !== 'string' || typeof m.text !== 'string' || (m.kind != null && typeof m.kind !== 'string') || ['pinned', 'corrected', 'conflict'].some(key => m[key] != null && typeof m[key] !== 'boolean') || (m.sources != null && (!Array.isArray(m.sources) || !m.sources.every(source => typeof source === 'string')))) throw new Error('Invalid memory');
    return m as Memory;
  });
}

function mount(element: HTMLElement, options: Options): () => void {
  const memories = parseMemories(options.memories);
  const t = options.translate;
  const app = createApp(defineComponent({
    setup() {
      const query = ref(options.initialQuery);
      const page = ref(Math.min(Math.max(0, options.initialPage), Math.max(0, Math.ceil(memories.length / 24) - 1)));
      const matches = computed(() => {
        const q = query.value.trim().normalize('NFKC').toLocaleLowerCase();
        return memories.filter(m => [m.text, m.kind, t(m.kind || ''), m.pinned ? t('Pinned') : '', m.corrected ? t('Owner corrected') : ''].join(' ').normalize('NFKC').toLocaleLowerCase().includes(q));
      });
      const command = (label: string, action: () => void, attrs: Record<string, string> = {}) => h('button', { type: 'button', class: label === '↗ Source' ? 'source-link' : 'quiet', onClick: action, ...attrs }, t(label));
      const changePage = (next: number) => {
        page.value = next;
        options.onPage(next);
        void nextTick(() => element.querySelector<HTMLElement>('.memory-results h3')?.focus());
      };
      return () => {
        const currentPage = Math.min(page.value, Math.max(0, Math.ceil(matches.value.length / 24) - 1));
        const entries = matches.value.slice(currentPage * 24, currentPage * 24 + 24);
        return h('div', [
          h('label', { class: 'memory-search' }, [t('Filter facts'), h('input', { id: 'memory-filter', type: 'search', placeholder: t('Search stored facts'), value: query.value, onInput: (event: Event) => { query.value = (event.target as HTMLInputElement).value; page.value = 0; options.onQuery(query.value); options.onPage(0); } })]),
          h('div', { class: 'memory-results', id: 'memory-results' }, [
            h('p', { class: 'hint memory-count', role: 'status' }, `${entries.length ? currentPage * 24 + 1 : 0}–${currentPage * 24 + entries.length} / ${matches.value.length}`),
            h('section', { class: 'state-section' }, [h('h3', { tabindex: -1 }, t('Remembered')), ...(!entries.length ? [h('p', { class: 'empty-state' }, t('No matching memories.'))] : entries.map(m => h('div', { class: 'state-entry', 'data-entry-id': m.id }, [
              h('p', { class: 'entry-meta' }, [m.kind, m.pinned ? 'Pinned' : '', m.corrected ? 'Owner corrected' : '', m.conflict ? 'Conflict to reconcile' : ''].filter(Boolean).map(x => t(x!)).join(' · ')),
              h('p', { 'data-content': '' }, m.text), h('div', { class: 'entry-actions' }, [
                ...(m.sources || []).map((source, i) => command('↗ Source', () => options.source(source), { 'aria-label': t('View source message') + ((m.sources?.length || 0) > 1 ? ` ${i + 1}` : '') })),
                command(m.pinned ? 'Unpin' : 'Pin', () => options.pin(m)), command('Correct', () => options.correct(m)), command('Remove', () => options.remove(m))
              ])
            ])))]),
            h('div', { class: 'entry-actions memory-pagination' }, [currentPage > 0 ? command('Previous page', () => changePage(currentPage - 1)) : null, (currentPage + 1) * 24 < matches.value.length ? command('Next page', () => changePage(currentPage + 1), { id: 'memory-more' }) : null])
          ])
        ]);
      };
    }
  }));
  app.mount(element);
  return () => app.unmount();
}

(globalThis as typeof globalThis & { StoryMemoryInspector: { mount: typeof mount } }).StoryMemoryInspector = { mount };
