// Appearance: 'system' follows the iPhone's light/dark setting; 'light' / 'dark' force one.
// The choice is mirrored to localStorage so index.html can apply it before first paint (no flash).
const KEY = 'wc-theme';
const BAR = { dark: '#07090d', light: '#eef1f6' };
const mq = window.matchMedia('(prefers-color-scheme: light)');
let pref = 'system';

export const resolveTheme = p => (p === 'light' || p === 'dark') ? p : (mq.matches ? 'light' : 'dark');

export function applyTheme(p = pref) {
  pref = ['light', 'dark'].includes(p) ? p : 'system';
  try { localStorage.setItem(KEY, pref); } catch { /* private mode */ }
  const t = resolveTheme(pref);
  document.documentElement.dataset.theme = t;
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', BAR[t]));
  return t;
}

mq.addEventListener?.('change', () => { if (pref === 'system') applyTheme('system'); });
