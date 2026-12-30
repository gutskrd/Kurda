/**
 * The `Intl` a phone's engine really has, for every test: an iPhone's knows no short counts, no other digits or calendar
 * than the language's own, and neither engine has lists, plurals, spans of time or the names of countries. The machine
 * that runs the tests knows all of them, so words that lean on one would pass here and come out wrong on a phone.
 */
const { NumberFormat, DateTimeFormat } = Intl;

/** The tag without what an iPhone leaves out of it ("fa-u-nu-arab" is plain "fa"). */
const plain = (tag: string): string => tag.replace(/-u-.*$/, '');
const plainOf = (locales: Intl.LocalesArgument): string[] | undefined => (locales === undefined ? undefined : [locales].flat().map((l) => plain(String(l))));

class PhoneNumbers extends NumberFormat {
  constructor(locales?: Intl.LocalesArgument, { notation: _short, signDisplay: _sign, ...options }: Intl.NumberFormatOptions = {}) {
    super(plainOf(locales), options);
  }

  override formatToParts(): never {
    throw new Error('an iPhone closes the app on formatToParts of a number');
  }
}

class PhoneDates extends DateTimeFormat {
  constructor(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
    super(plainOf(locales), options);
  }
}

/** Leaves the tests only what a phone has. */
export function onlyPhoneIntl(): void {
  Object.assign(Intl, { NumberFormat: PhoneNumbers, DateTimeFormat: PhoneDates });
  for (const missing of ['DisplayNames', 'ListFormat', 'PluralRules', 'RelativeTimeFormat', 'Segmenter', 'Locale', 'DurationFormat']) {
    Object.defineProperty(Intl, missing, { value: undefined, configurable: true, writable: true });
  }
}
