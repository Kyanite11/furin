// One tooltip for the whole app. 500 ms delay, then a 300 ms "skip window" in
// which neighbouring controls show theirs instantly. Hidden on press.
// Usage: data-tip="What it does" [data-key="F"].

import { h } from './dom';

export function installTooltips() {
  const tip = h('div', { class: 'tip', role: 'tooltip', id: 'furin-tip', hidden: true });
  document.body.appendChild(tip);
  let timer = 0;
  let current: HTMLElement | null = null;
  let lastHide = 0;

  const show = (el: HTMLElement) => {
    const text = el.dataset.tip;
    // a control re-rendered away under the pointer has no place on screen any more
    if (!text || !el.isConnected) return;
    tip.replaceChildren(h('span', {}, text));
    if (el.dataset.key) tip.append(h('span', { class: 'tip-key' }, el.dataset.key));
    tip.hidden = false;
    tip.removeAttribute('data-open');
    const r = el.getBoundingClientRect();
    const tr = tip.getBoundingClientRect();
    const gap = 10;
    let top = r.top - tr.height - gap;
    let side: 'top' | 'bottom' | 'left' = 'top';
    if (el.dataset.tipSide === 'left') { side = 'left'; }
    else if (top < 8) { top = r.bottom + gap; side = 'bottom'; }
    let left = r.left + r.width / 2 - tr.width / 2;
    if (side === 'left') { left = r.left - tr.width - gap; top = r.top + r.height / 2 - tr.height / 2; }
    left = Math.max(8, Math.min(window.innerWidth - tr.width - 8, left));
    tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    tip.dataset.side = side;
    el.setAttribute('aria-describedby', 'furin-tip');
    requestAnimationFrame(() => tip.setAttribute('data-open', ''));
    current = el;
  };
  const hide = () => {
    clearTimeout(timer);
    if (current) { current.removeAttribute('aria-describedby'); lastHide = performance.now(); }
    current = null;
    tip.removeAttribute('data-open');
    tip.hidden = true;
  };
  const target = (e: Event) => (e.target as HTMLElement | null)?.closest?.('[data-tip]') as HTMLElement | null;

  document.addEventListener('pointerover', (e) => {
    if ((e as PointerEvent).pointerType === 'touch') return;
    const el = target(e);
    if (el === current) return;
    if (!el) { if (current) hide(); return; }
    clearTimeout(timer);
    const skip = current !== null || performance.now() - lastHide < 300;
    if (current) hide();
    if (skip) show(el);
    else timer = window.setTimeout(() => show(el), 500);
  });
  document.addEventListener('pointerout', (e) => {
    const el = target(e);
    const to = (e as PointerEvent).relatedTarget as HTMLElement | null;
    if (el && to && el.contains(to)) return;
    if (el) { clearTimeout(timer); if (current === el) hide(); }
  });
  document.addEventListener('pointerdown', hide, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); }, true);
  document.addEventListener('focusin', (e) => {
    const el = target(e);
    if (el && (el as HTMLElement).matches(':focus-visible')) { clearTimeout(timer); timer = window.setTimeout(() => show(el), 400); }
  });
  document.addEventListener('focusout', hide);
  return { hide };
}
