/**
 * The language tag dates and times are written with. English is read the world over, so it takes the device's region:
 * a phone or browser set up in Britain or the Netherlands writes "20 Dec" and a 24-hour clock, not the American order.
 * Persian would come out in the Solar Hijri calendar; it keeps the Gregorian one, because the months the app counts,
 * draws and names are Gregorian. The other languages keep their own region's way.
 */

let deviceTag: string | undefined;

export function dateTag(locale: string): string;
export function dateTag(locale: string | undefined): string | undefined;
export function dateTag(locale: string | undefined): string | undefined {
  if (locale === 'fa') return 'fa-u-ca-gregory';
  if (locale !== 'en') return locale;
  if (deviceTag === undefined) {
    try {
      deviceTag = new Intl.DateTimeFormat().resolvedOptions().locale;
    } catch {
      deviceTag = '';
    }
  }
  return englishFor(deviceTag);
}

/** English in a device's region ("en-NL" from "nl-NL"), read from the tag itself: a phone's engine may have no Intl.Locale. */
export function englishFor(device: string): string {
  const region = /^[a-z]{2,3}(?:-[A-Za-z]{4})?-([A-Z]{2}|\d{3})(?:-|$)/.exec(device)?.[1];
  if (!region || region === 'US') return 'en';
  const tag = `en-${region}`;
  // A region English has no data for (Turkey, Iraq) would come out American; Europe's English is nearer their way.
  try {
    return new Intl.DateTimeFormat(tag).resolvedOptions().locale === 'en' ? 'en-150' : tag;
  } catch {
    return 'en-150';
  }
}
