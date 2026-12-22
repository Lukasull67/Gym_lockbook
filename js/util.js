// Small helpers: escaping, ids, number + date formatting, icons.

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

/** Parse user input like "22,5" or "22.5". Returns null when empty/invalid. */
export const num = (v) => {
  if (v === '' || v == null) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

const nf = (d) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: d });
export const fmt = (n, d = 1) => (n == null || !Number.isFinite(n) ? '–' : nf(d).format(n));
export const fmtKg = (n) => fmt(n, 2);
export const fmtInt = (n) => fmt(Math.round(n ?? 0), 0);

// ---------- dates ----------
export const toDate = (iso) => new Date(iso);
export const dayKey = (d) => {
  d = new Date(d);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const startOfDay = (d) => { d = new Date(d); d.setHours(0, 0, 0, 0); return d; };
export const startOfWeek = (d) => {
  d = startOfDay(d);
  const wd = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - wd);
  return d;
};
export const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / 86400000);

export const fmtDate = (iso, opts = { day: 'numeric', month: 'short' }) =>
  new Intl.DateTimeFormat('de-DE', opts).format(new Date(iso));
export const fmtDateLong = (iso) =>
  new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso));
export const fmtMonth = (iso) =>
  new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' }).format(new Date(iso));

export function relDay(iso) {
  const d = daysBetween(iso, new Date());
  if (d <= 0) return 'heute';
  if (d === 1) return 'gestern';
  if (d < 7) return `vor ${d} Tagen`;
  if (d < 14) return 'vor 1 Woche';
  if (d < 60) return `vor ${Math.floor(d / 7)} Wochen`;
  return `vor ${Math.floor(d / 30)} Monaten`;
}

export function fmtDuration(min) {
  if (min == null) return '–';
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

export function fmtClock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  const p = (x) => String(x).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(ss)}` : `${p(m)}:${p(ss)}`;
}

// ---------- icons (24px grid, stroke based) ----------
const P = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  dumbbell: 'M6.5 6.5v11M3.5 9v6M17.5 6.5v11M20.5 9v6M6.5 12h11',
  chart: 'M4 4v16h16M8 15l3.5-4 3 2.5L20 7',
  calendar: 'M8 3v3M16 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'M5 12.5 10 17.5 19.5 7',
  x: 'M6 6l12 12M18 6 6 18',
  chevR: 'M9 5l7 7-7 7',
  chevL: 'M15 5l-7 7 7 7',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M9 20h6M10 17h4',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  play: 'M8 5.5v13l11-6.5z',
  figure: 'M12 6.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM4 9.5l5 .5h6l5-.5M9 10l.5 5L8 21.5M15 10l-.5 5 1.5 6.5M9.5 15h5',
  pause: 'M8.5 5.5v13M15.5 5.5v13',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  flame: 'M12 21c3.9 0 7-2.8 7-6.8 0-4.7-4.5-6.6-5-11.2-3 1.8-4.6 4.3-4.6 7.3-1.2-.8-2-2.1-2.2-3.6C5.6 8.6 5 10.7 5 14.2 5 18.2 8.1 21 12 21z',
  cloud: 'M7 19a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.6 4.75 4.75 0 0 1 17.5 19zM9 14l2.2 2.2L15 12.4',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  upload: 'M12 15V4M7 9l5-5 5 5M5 20h14',
  swap: 'M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
  note: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
  scale: 'M4 20h16l-2-12H6zM9 8a3 3 0 0 1 6 0M12 11v3',
  table: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14',
  bolt: 'M13 3 5 13h6l-1 8 8-10h-6z',
  refresh: 'M20 11a8 8 0 0 0-14.9-3.5L3 10M3 4v6h6M4 13a8 8 0 0 0 14.9 3.5L21 14M21 20v-6h-6',
  link: 'M10 14a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1-1',
  leaf: 'M5 19c0-9 5-14 15-14 0 10-5 14.5-11 14.5-1.5 0-3-.5-4-1.5M5 21c1-5 4-8.5 8.5-10.5',
  share: 'M12 15V3.5M8 7l4-4 4 4M7 11H5v10h14V11h-2',
  repeat: 'M4 12a8 8 0 0 1 13.7-5.6L20 9M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15M4 20v-5h5',
};

export const iconPath = (name) => P[name] || '';
export const icon = (name, size = 22, extra = '') =>
  `<svg class="ic ${extra}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name === 'more' ? 3 : 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[name] || ''}"/></svg>`;
