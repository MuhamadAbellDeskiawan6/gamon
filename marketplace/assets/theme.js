const root = document.documentElement;
const toggle = document.querySelector('[data-theme-toggle]');
const themeColor = document.querySelector('meta[name="theme-color"]');

function setTheme(dark) {
  if (dark) root.setAttribute('data-theme', 'dark');
  else root.removeAttribute('data-theme');

  toggle.setAttribute('aria-pressed', String(dark));
  toggle.setAttribute('aria-label', dark ? 'Mode terang' : 'Mode gelap');
  if (themeColor) themeColor.content = dark ? '#713B4B' : '#F7EEE5';
  try {
    localStorage.setItem('gamon_theme', dark ? 'dark' : 'light');
  } catch (error) {
    console.warn('[marketplace theme] Preferensi tema tidak dapat disimpan:', error);
  }
}

if (toggle) {
  const initialDark = root.getAttribute('data-theme') === 'dark';
  toggle.setAttribute('aria-pressed', String(initialDark));
  toggle.setAttribute('aria-label', initialDark ? 'Mode terang' : 'Mode gelap');
  toggle.addEventListener('click', () => {
    setTheme(root.getAttribute('data-theme') !== 'dark');
  });
}
