(() => {
  const key = 'richard-drive-theme';
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let preference;
  function apply(value) {
    preference = ['dark', 'light'].includes(value) ? value : null;
    root.dataset.theme = preference || (system.matches ? 'dark' : 'light');
    const dark = root.dataset.theme === 'dark';
    document.querySelectorAll('.theme-toggle').forEach(button => {
      button.hidden = false;
      button.setAttribute('aria-checked', String(dark));
      button.title = dark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối';
    });
  }
  try { preference = localStorage.getItem(key); } catch {}
  apply(preference);
  document.addEventListener('DOMContentLoaded', () => {
    apply(preference);
    document.querySelectorAll('.theme-toggle').forEach(button => {
      button.addEventListener('click', () => {
        apply(root.dataset.theme === 'dark' ? 'light' : 'dark');
        try { localStorage.setItem(key, preference); } catch {}
      });
    });
  });
  system.addEventListener('change', () => apply(preference));
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
})();
