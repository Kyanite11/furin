// Tiny DOM helpers. No framework: the interface is small and should stay fast.

type Attrs = Record<string, string | number | boolean | EventListener | undefined | null>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'html') el.innerHTML = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of kids) if (c != null && c !== false) el.append(c as Node | string);
  return el;
}

export function svg(markup: string) {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild as SVGElement;
}

/** Trap focus inside `root` while it's open; returns a release function that restores focus. */
export function trapFocus(root: HTMLElement) {
  const prev = document.activeElement as HTMLElement | null;
  const sel = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const items = [...root.querySelectorAll<HTMLElement>(sel)].filter((x) => x.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  root.addEventListener('keydown', onKey);
  return () => {
    root.removeEventListener('keydown', onKey);
    if (prev && document.contains(prev)) prev.focus({ preventScroll: true });
  };
}

export const isTouch = () => matchMedia('(pointer: coarse)').matches;
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Show/hide with the system's enter/exit motion (CSS does the work via [data-open]). */
export function setOpen(el: HTMLElement, open: boolean) {
  if (open) {
    el.hidden = false;
    // force a style flush so the transition runs from the closed state
    void el.offsetWidth;
    el.setAttribute('data-open', '');
  } else {
    el.removeAttribute('data-open');
    const done = () => { if (!el.hasAttribute('data-open')) el.hidden = true; };
    const ms = reducedMotion() ? 0 : 160;
    window.setTimeout(done, ms);
  }
}
