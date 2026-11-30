export interface NarrativePart {
  text: string;
  narration: boolean;
}
// Limited narrative syntax, intentionally not Markdown. Storage always retains raw input.

export function parse(text: string): NarrativePart[] {
  const parts: NarrativePart[] = [],
    plain: string[] = [],
    marked: string[] = [];
  let inside = false;
  const emit = () => {
    if (plain.length) {
      parts.push({ text: plain.join(''), narration: false });
      plain.length = 0;
    }
  };
  for (let i = 0; i < text.length; i++) {
    const target = inside ? marked : plain;
    if (text[i] === '\\' && text[i + 1] === '*') {
      target.push('*');
      i++;
      continue;
    }
    if (text[i] === '*') {
      let end = i;
      while (text[end + 1] === '*') end++;
      if (end > i) {
        target.push(text.slice(i, end + 1));
        i = end;
        continue;
      }
      if (inside) {
        const value = marked.join('');
        marked.length = 0;
        if (value.trim()) {
          emit();
          parts.push({ text: value, narration: true });
        } else plain.push('*', value, '*');
        inside = false;
      } else {
        inside = true;
      }
    } else target.push(text[i]);
  }
  if (inside) plain.push('*', ...marked);
  emit();
  return parts;
}
export function wrap(text: string, start: number, end: number, max = 8000) {
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end < start ||
    end > text.length
  )
    throw new RangeError('Invalid selection');
  // Native selections are UTF-16 offsets; never split a surrogate pair.
  const split = (p: number) =>
    p > 0 &&
    p < text.length &&
    /[\uD800-\uDBFF]/.test(text[p - 1]) &&
    /[\uDC00-\uDFFF]/.test(text[p]);
  if (split(start)) start--;
  if (split(end)) end++;
  if (text.length + 2 > max) return null;
  return {
    text: text.slice(0, start) + '*' + text.slice(start, end) + '*' + text.slice(end),
    start: start + 1,
    end: end + 1,
  };
}
export function render(element: HTMLElement, text: string) {
  element.replaceChildren();
  const parts = parse(text);
  for (const part of parts) {
    const value = part.text.replace(/^\n+|\n+$/g, '');
    if (!value.trim()) continue;
    const node = element.ownerDocument.createElement('span');
    node.className = part.narration ? 'narration-span narration-block' : 'speech-block';
    node.textContent = value;
    element.append(node);
  }
  return element;
}
export function attach(
  textarea: HTMLTextAreaElement,
  button: HTMLButtonElement,
  onLimit?: () => void,
) {
  let saved: { value: string; start: number; end: number } | null = null;
  const capture = () => {
    saved = { value: textarea.value, start: textarea.selectionStart, end: textarea.selectionEnd };
  };
  for (const name of ['select', 'keyup', 'input', 'focus', 'blur'])
    textarea.addEventListener(name, capture);
  button.addEventListener('pointerdown', (event) => {
    if (document.activeElement === textarea) capture();
    if ((event as PointerEvent).pointerType === 'mouse') event.preventDefault();
  });
  button.addEventListener('click', () => {
    if (textarea.disabled || textarea.readOnly) return;
    const selection =
      saved?.value === textarea.value
        ? saved
        : { start: textarea.selectionStart, end: textarea.selectionEnd };
    const result = wrap(
      textarea.value,
      selection.start,
      selection.end,
      textarea.maxLength > 0 ? textarea.maxLength : 8000,
    );
    if (!result) {
      onLimit?.();
      return;
    }
    textarea.focus({ preventScroll: true });
    textarea.setRangeText(result.text, 0, textarea.value.length, 'preserve');
    // Use computed replacement to keep artificial/OS surrogate-boundary selections safe.
    textarea.setSelectionRange(result.start, result.end);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    capture();
  });
}
