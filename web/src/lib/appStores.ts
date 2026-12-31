/**
 * Where the phone app is listed in each store, for the pages that send someone to it. Both are placeholders until the
 * listings are live: set each to its listing's address then, the same ones the phone app's own config carries
 * (`appStoreUrl` and `playStoreUrl` in mobile/app.json). A store without an address is shown as coming soon.
 */
export const APP_STORE_LINKS: Readonly<Record<'ios' | 'android', string | null>> = {
  ios: null,
  android: null,
};
