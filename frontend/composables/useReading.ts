import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { useApplication } from './useApplication.ts';

export interface ReadingAnchor {
  messageId?: string;
  offset?: number;
  scroll: number;
  following: boolean;
}
export function readingAnchor(): ReadingAnchor {
  const message = [...document.querySelectorAll<HTMLElement>('#messages .message')].find(
    (n) => n.getBoundingClientRect().bottom > 0,
  );
  return {
    messageId: message?.id,
    offset: message?.getBoundingClientRect().top,
    scroll: scrollY,
    following: innerHeight + scrollY >= document.documentElement.scrollHeight - 160,
  };
}
export function restoreAnchor(anchor: ReadingAnchor) {
  const node = anchor.messageId ? document.getElementById(anchor.messageId) : null;
  window.scrollTo(
    0,
    node ? scrollY + node.getBoundingClientRect().top - (anchor.offset ?? 0) : anchor.scroll,
  );
}
export function useReading(storyId: string) {
  const app = useApplication();
  const sourceReturn = ref<ReadingAnchor | null>(null);
  const behind = ref(false);
  let restoring = true,
    timer: ReturnType<typeof setTimeout> | undefined;
  let leaving = false;
  let lastAnchor: ReadingAnchor | null = null;
  const key = 'reading:' + storyId;
  function latest() {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'auto' });
    behind.value = false;
  }
  function save() {
    if (!restoring && !leaving && !sourceReturn.value) {
      lastAnchor = readingAnchor();
      app.drafts.write(key, lastAnchor);
    }
  }
  function freeze() {
    save();
    leaving = true;
    clearTimeout(timer);
  }
  function onScroll() {
    if (leaving || restoring) return;
    if (!sourceReturn.value) lastAnchor = readingAnchor();
    behind.value = !readingAnchor().following;
    clearTimeout(timer);
    timer = setTimeout(save, 250);
  }
  async function restore() {
    await nextTick();
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const saved = app.drafts.read<ReadingAnchor>(key);
        if (!saved || saved.following) latest();
        else restoreAnchor({ ...saved, scroll: saved.scroll ?? 0 });
        restoring = false;
      }),
    );
  }
  function visitSource(id: string) {
    const node = document.getElementById('message-' + id);
    if (!node) return false;
    sourceReturn.value ??= readingAnchor();
    node.tabIndex = -1;
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: 'center' });
    node.classList.add('flash');
    setTimeout(() => node.classList.remove('flash'), 2500);
    return true;
  }
  function returnToReading() {
    if (sourceReturn.value) restoreAnchor(sourceReturn.value);
    sourceReturn.value = null;
  }
  onMounted(() => {
    void restore();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', save);
    window.addEventListener('hashchange', freeze);
  });
  onBeforeUnmount(() => {
    clearTimeout(timer);
    if (lastAnchor && app.session.value?.authenticated) app.drafts.write(key, lastAnchor);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('pagehide', save);
    window.removeEventListener('hashchange', freeze);
  });
  return { sourceReturn, behind, latest, visitSource, returnToReading };
}
