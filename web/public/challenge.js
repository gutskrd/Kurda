/*
 * The human check for the phone app, which cannot run it natively: the app opens this page in a web view out of sight
 * (mobile/src/auth/challenge) and hears through the view's message channel the token, or that the check wants a tick
 * and should be shown. The key and the options are the website's own (src/auth/challenge.ts, src/auth/useChallenge.tsx).
 */
(function () {
  var SITE_KEY = '0x4AAAAAAGySnWPUvmes97Ur';
  var ACTIONS = ['signup', 'claim', 'reset', 'login', 'lesson'];
  var LANGUAGES = ['en', 'ar', 'fa', 'tr', 'de', 'fr', 'es', 'nl', 'sv'];
  var query = new URLSearchParams(location.search);
  var action = ACTIONS.indexOf(query.get('action')) >= 0 ? query.get('action') : 'signup';
  // Kurdish is not among the check's languages, so it follows the phone's, which it may know.
  var language = LANGUAGES.indexOf(query.get('l')) >= 0 ? query.get('l') : 'auto';
  var theme = query.get('theme') === 'light' ? 'light' : 'dark';

  function tell(message) {
    var app = window.ReactNativeWebView;
    if (app) app.postMessage(JSON.stringify(message));
  }

  document.documentElement.style.colorScheme = theme;
  var script = document.createElement('script');
  script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  script.async = true;
  script.onerror = function () {
    tell({ kind: 'error' });
  };
  script.onload = function () {
    if (!window.turnstile) return tell({ kind: 'error' });
    try {
      window.turnstile.render(document.getElementById('check'), {
        sitekey: SITE_KEY,
        action: action,
        appearance: 'interaction-only',
        theme: theme,
        language: language,
        size: 'flexible',
        callback: function (token) {
          tell({ kind: 'token', token: token });
        },
        'expired-callback': function () {
          tell({ kind: 'expired' });
        },
        'error-callback': function () {
          tell({ kind: 'error' });
          // Handled here, so the widget retries by itself rather than throwing.
          return true;
        },
        'before-interactive-callback': function () {
          tell({ kind: 'ask' });
        },
        'after-interactive-callback': function () {
          tell({ kind: 'asked' });
        },
      });
    } catch (e) {
      tell({ kind: 'error' });
    }
  };
  document.head.appendChild(script);
})();
