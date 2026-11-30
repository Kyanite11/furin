// Slider: 1 px track, small ring handle, tick at the default, editable value,
// double-click resets, Shift for fine control, full keyboard support.

import { h } from './dom';

export interface SliderOpts {
  label: string;
  hint: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  def: number;
  format?: (v: number) => string;
  onInput: (v: number) => void;
}

export function slider(o: SliderOpts) {
  const step = o.step ?? (o.max - o.min) / 100;
  const fmt = o.format ?? ((v: number) => (o.max - o.min <= 2 ? v.toFixed(2) : v.toFixed(0)));
  let value = o.value;
  const id = 's' + Math.random().toString(36).slice(2, 8);
  const fill = h('div', { class: 'sl-fill' });
  const knob = h('div', { class: 'sl-knob' });
  const tick = h('div', { class: 'sl-tick' });
  const track = h('div', { class: 'sl-track' }, tick, fill, knob);
  const hit = h('div', {
    class: 'sl-hit', role: 'slider', tabindex: 0, id,
    'aria-valuemin': o.min, 'aria-valuemax': o.max, 'aria-label': o.label,
    'data-tip': `${o.hint}`, 'data-key': 'Double-click to reset · Shift for fine',
  }, track);
  const valBtn = h('button', { class: 'sl-val', type: 'button', 'aria-label': `Edit ${o.label}` });
  const row = h('div', { class: 'sl' },
    h('div', { class: 'sl-head' }, h('label', { class: 'sl-label', for: id }, o.label), valBtn),
    hit);

  const pct = (v: number) => ((v - o.min) / (o.max - o.min)) * 100;
  const render = () => {
    const p = pct(value);
    fill.style.width = `${p}%`;
    knob.style.left = `${p}%`;
    valBtn.textContent = fmt(value);
    hit.setAttribute('aria-valuenow', String(value));
    hit.setAttribute('aria-valuetext', fmt(value));
  };
  tick.style.left = `${pct(o.def)}%`;
  const set = (v: number, emit = true) => {
    v = Math.min(o.max, Math.max(o.min, Math.round(v / step) * step));
    if (Math.abs(v - value) < 1e-9 && emit) return;
    value = v;
    render();
    if (emit) o.onInput(value);
  };
  render();

  // drag: anywhere on the row's track area; Shift scales movement by 0.1
  // the knob follows the pointer; with Shift it moves a tenth as far. The raw
  // (unrounded) position is tracked separately so slow drags never get stuck
  // on the step rounding.
  let dragging = false, lastX = 0, raw = value;
  hit.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragging = true;
    hit.setPointerCapture(e.pointerId);
    row.classList.add('active');
    const r = track.getBoundingClientRect();
    raw = e.shiftKey ? value : o.min + ((e.clientX - r.left) / r.width) * (o.max - o.min);
    set(raw);
    lastX = e.clientX;
    e.preventDefault();
  });
  hit.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const r = track.getBoundingClientRect();
    if (e.shiftKey) raw += ((e.clientX - lastX) / r.width) * (o.max - o.min) * 0.1;
    else raw = o.min + ((e.clientX - r.left) / r.width) * (o.max - o.min);
    raw = Math.min(o.max, Math.max(o.min, raw));
    lastX = e.clientX;
    set(raw);
  });
  const end = () => { dragging = false; row.classList.remove('active'); };
  hit.addEventListener('pointerup', end);
  hit.addEventListener('pointercancel', end);
  hit.addEventListener('dblclick', () => set(o.def));
  hit.addEventListener('keydown', (e) => {
    const big = (o.max - o.min) / 10;
    const s = e.shiftKey ? step : Math.max(step, (o.max - o.min) / 50);
    const map: Record<string, number> = { ArrowRight: s, ArrowUp: s, ArrowLeft: -s, ArrowDown: -s, PageUp: big, PageDown: -big };
    if (e.key in map) { e.preventDefault(); set(value + map[e.key]); }
    else if (e.key === 'Home') { e.preventDefault(); set(o.min); }
    else if (e.key === 'End') { e.preventDefault(); set(o.max); }
    else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); set(o.def); }
  });

  // editable value
  valBtn.addEventListener('click', () => {
    const input = h('input', { class: 'sl-input', type: 'text', inputmode: 'decimal', value: fmt(value), 'aria-label': o.label });
    valBtn.replaceWith(input);
    input.focus();
    input.select();
    const commit = (ok: boolean) => {
      const v = parseFloat(input.value.replace(',', '.'));
      if (ok && Number.isFinite(v)) set(v);
      input.replaceWith(valBtn);
      valBtn.focus();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') commit(true);
      if (e.key === 'Escape') { e.stopPropagation(); commit(false); }
    });
    input.addEventListener('blur', () => { if (input.isConnected) commit(true); });
  });

  return { el: row, set: (v: number) => set(v, false), get: () => value };
}
