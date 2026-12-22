/*
 * Starts fetching the reader's catalogue (on a first visit to the front page, its slice of it) and the front page's or
 * the wall's code alongside the app's own code, rather than after it has run. The build names the files in the data
 * block before this script (vite.config.ts); the language is chosen as src/i18n/catalogues.ts chooses it. A wrong guess
 * costs one unused download, never a wrong page.
 */
(function () {
  try {
    var block = document.getElementById('early-files');
    if (!block) return;
    var files = JSON.parse(block.textContent);
    var known = function (code) {
      return typeof code === 'string' && Object.prototype.hasOwnProperty.call(files.catalogues, code) ? code : null;
    };
    var query = new URLSearchParams(location.search);
    // A link may ask for a language by name (?lang=fa), one the choosers do not list yet included.
    var asked = query.get('lang');
    var stored = null;
    try {
      stored = localStorage.getItem('hevalo_locale') || localStorage.getItem('mykurda_locale');
    } catch (e) {
      // Site data is blocked, so there is no stored choice.
    }
    // A page the phone app opened names the app's language, and the tab remembers it (src/lib/inApp.ts).
    var app = query.get('in') === 'app' ? query.get('l') : null;
    try {
      app = app || sessionStorage.getItem('hevalo_in_app');
    } catch (e) {
      // Site data is blocked, so only the address can say.
    }
    // A shared win's link names its sender's language.
    var sent = /^\/win\//.test(location.pathname) ? query.get('l') : null;
    var browser = (navigator.language || '').toLowerCase().split('-')[0];
    var locale = known(app) || known(asked) || known(stored) || known(sent) || (files.inReview.indexOf(browser) < 0 && known(browser)) || 'en';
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
