import { useCallback } from 'react';
import * as Clipboard from 'expo-clipboard';
import { Linking, StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import { Alert } from '../theme/Alert';
import { Text } from '../theme/Text';
import { useI18n } from '../i18n/I18nContext';
import { deviceLocale, getSavedLocale } from '../i18n/localePref';
import type { Locale, TranslationKey } from '../i18n/translations';
import { useTheme } from '../theme/ThemeProvider';
import { typography } from '../theme/tokens';
import { inAppBrowser } from './inAppBrowser';
import { SUPPORT_EMAIL } from './support';

/** The pages on hevalo.app the app links to instead of repeating them, so the app and the site never disagree. */
export const LEGAL_URLS = {
  terms: 'https://hevalo.app/terms',
  privacy: 'https://hevalo.app/privacy',
  copyright: 'https://hevalo.app/copyright',
  teaching: 'https://hevalo.app/how-hevalo-teaches',
  faq: 'https://hevalo.app/faq',
  about: 'https://hevalo.app/about',
  /** What the privacy policy says about children, which also tells a parent how a child profile works. */
  childProfiles: 'https://hevalo.app/privacy#children',
  /** How every picture is checked before anyone else sees it, and by whom. */
  pictureChecks: 'https://hevalo.app/privacy#automated',
} as const;

export type LegalPage = keyof typeof LEGAL_URLS;

/**
 * A page of the site marked as opened from the app (web/src/lib/inApp.ts), so it leaves out what only a website visitor
 * needs, such as the apps still to come to the stores, and reads in the app's language. Kept before any #part of the page.
 */
export function fromApp(url: string, locale?: Locale): string {
  const [page, part] = url.split('#', 2);
  const marked = `${page}${page!.includes('?') ? '&' : '?'}in=app${locale ? `&l=${locale}` : ''}`;
  return part === undefined ? marked : `${marked}#${part}`;
}

export { SUPPORT_EMAIL };

/** How a page opened over the app looks: its buttons in the app's ink, and on Android its bar in the app's page colour. */
export interface PageLook {
  tint: string;
  bar: string;
}

let opening = false;

/**
 * Opens a page over the app in the phone's in-app browser, which slides up as a sheet and closes back to where the
 * person was. A build without it, or a phone with no browser that can, opens the page in the phone's browser instead.
 * Failing to open is not worth an error.
 */
export async function openPage(url: string, look?: PageLook): Promise<void> {
  // One page at a time: a second tap while the first is coming up, or still open, opens nothing more.
  if (opening) return;
  opening = true;
  try {
    const browser = inAppBrowser();
    if (browser) {
      try {
        await browser.openBrowserAsync(url, {
          presentationStyle: browser.WebBrowserPresentationStyle.PAGE_SHEET,
          dismissButtonStyle: 'close',
          readerMode: false,
          enableBarCollapsing: true,
          showTitle: true,
          // Kept as part of the app on Android, so it is not left behind among the phone's open apps.
          createTask: false,
          ...(look ? { controlsColor: look.tint, toolbarColor: look.bar } : {}),
        });
        return;
      } catch {
        // No in-app browser could show it; the phone's own browser can.
      }
    }
    await Linking.openURL(url).catch(() => undefined);
  } finally {
    opening = false;
  }
}

/** Open one of the pages above over the app, or the mail app for support. */
export function openLegal(to: LegalPage | 'support', look?: PageLook): void {
  if (to === 'support') {
    void Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => undefined);
    return;
  }
  // In the language the app shows, chosen as the app chooses it (i18n/I18nContext.tsx).
  void getSavedLocale().then((saved) => openPage(fromApp(LEGAL_URLS[to], saved ?? deviceLocale()), look));
}

/** `openLegal` dressed in the app's own colours, for a screen to call. */
export function useOpenLegal(): (to: LegalPage | 'support') => void {
  const { colors } = useTheme();
  const { primary, background } = colors;
  return useCallback((to) => openLegal(to, { tint: primary, bar: background }), [primary, background]);
}

type Say = (key: TranslationKey, vars?: Record<string, string | number>) => string;

export const contactSupport = (t: Say): Promise<void> => writeTo(SUPPORT_EMAIL, t);

/**
 * Write to one of our addresses in the mail app. Without a mail app the address is copied and the person is told so; if
 * copying fails too, they are told the address.
 */
export async function writeTo(email: string, t: Say): Promise<void> {
  try {
    await Linking.openURL(`mailto:${email}`);
    return;
  } catch {
    // No mail app answered, so copy the address instead.
  }
  let copied = false;
  try {
    copied = await Clipboard.setStringAsync(email);
  } catch {
    copied = false;
  }
  const body: TranslationKey = copied ? 'settings.support.noMail.copied' : 'settings.support.noMail.address';
  Alert.alert(t('settings.support.noMail.title'), t(body, { email }));
}

// Placeholders that cannot appear in a translation, to find where each link goes.
const MARK = '\u0000';

/**
 * "By continuing you agree to Hevalo's Terms of Use and Privacy Policy", with both names as links, under every
 * way of creating an account. The sentence is translated whole with {terms} and {privacy} placeholders, because
 * word order differs between languages.
 */
export function AgreeLine({ style, linkStyle }: { style?: StyleProp<TextStyle>; linkStyle?: StyleProp<TextStyle> }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const open = useOpenLegal();
  const sentence = t('auth.legal.agree', { terms: `${MARK}terms${MARK}`, privacy: `${MARK}privacy${MARK}` });
  const parts = sentence.split(MARK);
  return (
    <Text style={[styles.line, { color: colors.textSecondary }, style]}>
      {parts.map((part, i) =>
        // The odd-indexed pieces are the placeholder names.
        i % 2 === 1 && (part === 'terms' || part === 'privacy') ? (
          // Links are ink like everything pressable; the underline marks them without relying on colour.
          <Text
            key={i}
            accessibilityRole="link"
            onPress={() => open(part)}
            style={[styles.link, { color: colors.primary }, linkStyle]}
          >
            {t(part === 'terms' ? 'auth.legal.terms' : 'auth.legal.privacy')}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  // An inline link has no hit slop of its own, so its line is made taller instead.
  line: { fontSize: typography.sizes.text, lineHeight: 26, textAlign: 'center' },
  link: { fontWeight: typography.weights.semibold, textDecorationLine: 'underline' },
});
