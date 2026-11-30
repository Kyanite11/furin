// Share links: the URL hash carries the artwork, palette and settings.
// #a=sumi&p=night&ink=1.05&bleed=0.9&_s=0.5&_l=0.6&_v=1&_d=0.5  (custom palette: &c=ece4d4-1b1a1c-…)

import type { ArtSettings } from './stage';

const SHARED: Record<string, keyof ArtSettings['shared']> = { _s: 'sensitivity', _l: 'lively', _v: 'speed', _d: 'detail' };

export function encodeShare(art: string, s: ArtSettings) {
  const q = new URLSearchParams();
  q.set('a', art);
  q.set('p', s.palette);
  if (s.palette === 'custom' && s.custom) q.set('c', s.custom.map((c) => c.replace('#', '')).join('-'));
  for (const [k, v] of Object.entries(s.params)) q.set(k, String(+v.toFixed(3)));
  for (const [k, key] of Object.entries(SHARED)) q.set(k, String(+s.shared[key].toFixed(3)));
  return '#' + q.toString();
}

export function decodeShare(hash: string): { art: string; settings: ArtSettings } | null {
  if (!hash || hash.length < 3) return null;
  const q = new URLSearchParams(hash.slice(1));
  const art = q.get('a');
  if (!art || !/^[a-z0-9-]{2,24}$/.test(art)) return null;
  const params: Record<string, number> = {};
  const shared: Partial<ArtSettings['shared']> = {};
  for (const [k, v] of q) {
    const n = parseFloat(v);
    if (k in SHARED) { if (Number.isFinite(n)) (shared as any)[SHARED[k]] = n; }
    else if (!['a', 'p', 'c'].includes(k) && /^[a-z][a-zA-Z0-9]{0,23}$/.test(k) && Number.isFinite(n)) params[k] = n;
  }
  const c = q.get('c');
  const custom = c ? c.split('-').filter((x) => /^[0-9a-f]{6}$/i.test(x)).map((x) => '#' + x) : undefined;
  return { art, settings: { palette: (q.get('p') ?? '').slice(0, 24), custom, params, shared: shared as ArtSettings['shared'] } };
}
