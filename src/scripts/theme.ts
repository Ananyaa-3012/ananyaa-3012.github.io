export type Theme = 'light' | 'dark';

export const getTheme = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

export function setTheme(next: Theme, persist = true) {
  const prev = getTheme();
  if (persist) localStorage.setItem('theme', next);
  if (prev === next) return;
  document.documentElement.dataset.theme = next;
  window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: next, prev } }));
}

export const toggleTheme = () => setTheme(getTheme() === 'dark' ? 'light' : 'dark');

// Follow the OS setting until the visitor picks a theme themselves.
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
  if (!localStorage.getItem('theme')) setTheme(e.matches ? 'dark' : 'light', false);
});
