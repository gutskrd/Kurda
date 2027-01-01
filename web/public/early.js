/*
 * Starts fetching the reader's catalogue (on a first visit to the front page, its slice of it) and the front page's or
 * the wall's code alongside the app's own code, rather than after it has run. The build names the files in the data
 * block before this script (vite.config.ts); the language is the one public/language.js chose. A wrong guess costs one
 * unused download, never a wrong page.
 */
(function () {
  try {
    var block = document.getElementById('early-files');
    if (!block) return;
    var files = JSON.parse(block.textContent);
    var locale = document.documentElement.lang;
    var path = location.pathname.replace(/\/$/, '') || '/';
    var page = files.pages[path] || [];
    // A first visit to the front page draws from its slice of the language; anyone signed in goes on into the app.
    var session = null;
    try {
      session = localStorage.getItem('hevalo_tokens') || sessionStorage.getItem('hevalo_tokens') || localStorage.getItem('mykurda_tokens');
    } catch (e) {
      // Site data is blocked, so there is no session either.
    }
    var words = path === '/' && !session && files.slices ? files.slices[locale] : null;
    [words || files.catalogues[locale]].concat(page).forEach(function (href) {
      if (!href) return;
      var link = document.createElement('link');
      // The same request the app makes for it later, so the browser hands over this copy.
      if (/\.css$/.test(href)) {
        link.rel = 'preload';
        link.as = 'style';
      } else {
        link.rel = 'modulepreload';
      }
      link.crossOrigin = '';
      link.href = href;
      document.head.appendChild(link);
    });
  } catch (e) {
    // Nothing is fetched ahead; the app fetches what it needs as it starts.
  }
})();
