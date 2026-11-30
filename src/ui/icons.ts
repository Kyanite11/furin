// Line glyphs drawn for Fūrin on a 20 px grid, 1.25 px stroke, round joins.
// They inherit currentColor.

const S = (body: string) =>
  `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const icons = {
  play: S('<path d="M7 5.2v9.6c0 .5.5.8.9.5l7.2-4.8a.6.6 0 0 0 0-1L7.9 4.7c-.4-.3-.9 0-.9.5Z"/>'),
  pause: S('<path d="M7.5 5v10M12.5 5v10"/>'),
  // a source flowing in: three arcs and a point
  input: S('<circle cx="6" cy="10" r="1.1"/><path d="M9.2 7a4.2 4.2 0 0 1 0 6M11.8 4.8a7.4 7.4 0 0 1 0 10.4M14.4 2.8a10.4 10.4 0 0 1 0 14.4"/>'),
  gallery: S('<rect x="3.5" y="3.5" width="5.5" height="5.5" rx="1"/><rect x="11" y="3.5" width="5.5" height="5.5" rx="1"/><rect x="3.5" y="11" width="5.5" height="5.5" rx="1"/><rect x="11" y="11" width="5.5" height="5.5" rx="1"/>'),
  tune: S('<path d="M3.5 6h6M13.5 6h3M3.5 14h3M10.5 14h6"/><circle cx="11.5" cy="6" r="1.8"/><circle cx="8.5" cy="14" r="1.8"/>'),
  // ambient: wind
  ambient: S('<path d="M3 8h8.5a2.3 2.3 0 1 0-2.2-3M3 11.5h11.5a2.3 2.3 0 1 1-2.2 3M3 15h4"/>'),
  fullscreen: S('<path d="M4 7.5V4h3.5M12.5 4H16v3.5M16 12.5V16h-3.5M7.5 16H4v-3.5"/>'),
  exitFullscreen: S('<path d="M7.5 4v3.5H4M16 7.5h-3.5V4M12.5 16v-3.5H16M4 12.5h3.5V16"/>'),
  close: S('<path d="M5.5 5.5l9 9M14.5 5.5l-9 9"/>'),
  prev: S('<path d="M12 5l-5 5 5 5"/>'),
  next: S('<path d="M8 5l5 5-5 5"/>'),
  heart: S('<path d="M10 16s-6-3.6-6-8a3.2 3.2 0 0 1 6-1.6A3.2 3.2 0 0 1 16 8c0 4.4-6 8-6 8Z"/>'),
  link: S('<path d="M8.5 11.5l3-3M7.2 9.3 5.6 10.9a2.6 2.6 0 0 0 3.6 3.6l1.6-1.6M12.8 10.7l1.6-1.6a2.6 2.6 0 0 0-3.6-3.6L9.2 7.1"/>'),
  tab: S('<rect x="3" y="5" width="14" height="11" rx="1.5"/><path d="M3 8.5h14M6 5V3.8h4.5V5"/>'),
  screen: S('<rect x="3" y="4" width="14" height="9.5" rx="1.5"/><path d="M7.5 16.5h5M10 13.5v3"/>'),
  mic: S('<rect x="7.5" y="3" width="5" height="9" rx="2.5"/><path d="M5 9.5a5 5 0 0 0 10 0M10 14.5V17"/>'),
  file: S('<path d="M11.5 3H6a1.5 1.5 0 0 0-1.5 1.5v11A1.5 1.5 0 0 0 6 17h8a1.5 1.5 0 0 0 1.5-1.5V7Z"/><path d="M11.5 3v4h4"/><circle cx="9" cy="13" r="1.4"/><path d="M10.4 13V9.2l2.1.7"/>'),
  note: S('<circle cx="7" cy="14.5" r="2"/><path d="M9 14.5V4.5l6-1.5v9.5"/><circle cx="13" cy="12.5" r="2"/>'),
  shuffle: S('<path d="M3.5 6.5h2.8c1.6 0 2.6.8 3.4 2.2l1 1.8c.8 1.4 1.8 2.2 3.4 2.2h2.4M3.5 13.5h2.8c.9 0 1.6-.3 2.2-.8M11.6 7.3c.6-.5 1.3-.8 2.1-.8h2.8M14.5 4.5l2 2-2 2M14.5 11.5l2 2-2 2"/>'),
  reset: S('<path d="M4.5 10a5.5 5.5 0 1 0 1.8-4.1M4.5 3.8v3.4h3.4"/>'),
  help: S('<circle cx="10" cy="10" r="7"/><path d="M8 8a2 2 0 1 1 2.8 1.8c-.5.2-.8.6-.8 1.1v.6M10 14.3v.1"/>'),
  tv: S('<rect x="2.5" y="4" width="15" height="10" rx="1.5"/><path d="M7 17h6"/>'),
  plus: S('<path d="M10 4.5v11M4.5 10h11"/>'),
  check: S('<path d="M4.5 10.5l3.5 3.5 7.5-8"/>'),
  dot: S('<circle cx="10" cy="10" r="2" fill="currentColor" stroke="none"/>'),
  sun: S('<circle cx="10" cy="10" r="3.2"/><path d="M10 3.2v1.6M10 15.2v1.6M3.2 10h1.6M15.2 10h1.6M5.2 5.2l1.1 1.1M13.7 13.7l1.1 1.1M14.8 5.2l-1.1 1.1M6.3 13.7l-1.1 1.1"/>'),
  moon: S('<path d="M15.6 12.6A6 6 0 0 1 7.4 4.4a6 6 0 1 0 8.2 8.2Z"/>'),
};

/** The fūrin glyph: a bell, a fine line, a hanging paper strip that sways. */
export function bellGlyph(size = 22) {
  return `<svg class="bell" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" aria-hidden="true">
    <path d="M12 1.5v3"/>
    <path d="M7.4 10.2a4.6 4.6 0 0 1 9.2 0" />
    <path d="M6.6 10.2h10.8"/>
    <g class="strip"><path d="M12 10.2v4.6"/><rect class="tanzaku" x="10.7" y="14.8" width="2.6" height="6.8" rx="0.4" stroke="none"/></g>
  </svg>`;
}
