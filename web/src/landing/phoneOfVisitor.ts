import type { AppPlatform } from './AppSoon';

/** The phone a visitor most likely has: the one they are reading on, and an iPhone where that cannot be told. */
export function phoneOfVisitor(): AppPlatform {
  return typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent) ? 'android' : 'ios';
}
