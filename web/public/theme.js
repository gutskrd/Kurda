/*
 * The reader's colour scheme, set before the first paint. The front page arrives already drawn (scripts/prerender.ts),
 * so without this a reader who chose light would see it dark until the app starts. The same rules as src/theme/theme.ts:
 * dark unless light was chosen, or "system" was chosen on a light device; a public page opens light for a first look,
 * with no scheme chosen and no session kept.
 */
(function () {
  try {
    var choice = localStorage.getItem('hevalo_theme');
    var session = ['hevalo_tokens', 'mykurda_tokens'].some(function (k) {
      return localStorage.getItem(k) !== null || sessionStorage.getItem(k) !== null;
    });
    var path = location.pathname;
    var publicPage = path === '/' || /^\/(about|privacy|terms|copyright|faq|how-hevalo-teaches)\/?$/.test(path) || /^\/(join|win)\//.test(path);
    var light =
      (choice === null && !session && publicPage) ||
      choice === 'light' ||
      (choice === 'system' && window.matchMedia('(prefers-color-scheme: light)').matches);
    var scheme = light ? 'light' : 'dark';
    var root = document.documentElement;
    root.setAttribute('data-theme', scheme);
    root.style.colorScheme = scheme;
    var bar = document.querySelector('meta[name="theme-color"]');
    if (bar && light) bar.setAttribute('content', '#F7F9FA');
  } catch (e) {
    // Site data is blocked: the default, dark, stands until the app starts.
  }
})();
