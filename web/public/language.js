/*
 * The reader's language, chosen before the first paint as src/i18n/catalogues.ts chooses it, and the front page in it. The
 * front page arrives drawn in English (scripts/prerender.ts); in every other language it is a file of its own, put in its
 * place here, so nobody is shown English first. Files are free and never refused, which a page chosen by the edge is not.
 */
(function () {
  var root = document.documentElement;
  // Every language Hevalo speaks (shared/src/locales.ts), those written from right to left, and those not yet offered by themselves.
  var KNOWN = ['en', 'ku', 'ckb', 'nl', 'de', 'es', 'fr', 'sv', 'tr', 'ar', 'fa'];
  var RIGHT_TO_LEFT = ['ckb', 'ar', 'fa'];
  var IN_REVIEW = [];
  /* How long the page waits for its words in the reader's language before it shows its English. */
  var PATIENCE_MS = 3000;

  var known = function (code) {
    return KNOWN.indexOf(code) < 0 ? null : code;
  };
  var kept = function (store, key) {
    try {
      return window[store].getItem(key);
    } catch (e) {
      // Site data is blocked, so nothing is kept.
      return null;
    }
  };
  try {
    var query = new URLSearchParams(location.search);
    // A page the phone app opened names the app's language, and the tab remembers it (src/lib/inApp.ts).
    var app = (query.get('in') === 'app' ? query.get('l') : null) || kept('sessionStorage', 'hevalo_in_app');
    // A link may ask for a language by name (?lang=fa), and a shared win's link names its sender's.
    var sent = /^\/win\//.test(location.pathname) ? query.get('l') : null;
    var browser = (navigator.language || '').toLowerCase().split('-')[0];
    var locale =
      known(app) ||
      known(query.get('lang')) ||
      known(kept('localStorage', 'hevalo_locale') || kept('localStorage', 'mykurda_locale')) ||
      known(sent) ||
      (IN_REVIEW.indexOf(browser) < 0 && known(browser)) ||
      'en';
    root.lang = locale;
    root.dir = RIGHT_TO_LEFT.indexOf(locale) < 0 ? 'ltr' : 'rtl';

    // Anyone signed in goes on into the app, and is shown no front page.
    var session = kept('localStorage', 'hevalo_tokens') || kept('sessionStorage', 'hevalo_tokens') || kept('localStorage', 'mykurda_tokens');
    if (location.pathname !== '/' || locale === 'en' || session) return;

    // Until its words are here the page is not shown (landing/landing.css).
    root.classList.add('fp-waits');
    var show = function () {
      root.classList.remove('fp-waits');
    };
    setTimeout(show, PATIENCE_MS);
    var put = function (words) {
      var page = document.getElementById('root');
      // Once the app has started the page is its own, in the same language.
      if (page && page.hasAttribute('data-prerendered')) page.innerHTML = words;
      show();
    };
    fetch('/front/' + locale + '.txt')
      .then(function (res) {
        return res.ok ? res.text() : '';
      })
      .then(function (words) {
        // An address without a file is answered with the shell itself.
        if (words.indexOf('<!--front-->') !== 0) return show();
        if (document.readyState !== 'loading') return put(words);
        document.addEventListener('readystatechange', function () {
          put(words);
        }, { once: true });
      })
      .catch(show);
  } catch (e) {
    // The page stays as it came, in English, until the app starts.
    root.classList.remove('fp-waits');
  }
})();
