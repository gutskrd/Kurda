import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Appearance, Pressable, StyleSheet, View } from 'react-native';
import { deviceLocale, getSavedLocale } from '../i18n/localePref';
import { RTL_LOCALES, catalogue, type Locale } from '../i18n/translations';
import { PALETTES } from '../theme/palette';
import { ArabicScript, Text } from '../theme/Text';
import { radii, spacing, typography } from '../theme/tokens';
import { reportRenderError } from './crashReporting';

/**
 * The outermost catch, around the providers themselves: a throw there would otherwise close the app. Its screen needs
 * none of them, so it takes its colours from the palette and its words from the language the app was set to, or the
 * phone's. The screens' own catch (AppErrorBoundary) handles everything inside the navigator first.
 */
export class LastResort extends Component<{ children: ReactNode }, { error: Error | null; locale: Locale }> {
  state: { error: Error | null; locale: Locale } = { error: null, locale: deviceLocale() };

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    reportRenderError(error, info.componentStack);
    void getSavedLocale().then((saved) => {
      if (saved) this.setState({ locale: saved });
    });
  }

  private retry = () => this.setState({ error: null });

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    const colors = PALETTES[Appearance.getColorScheme() === 'light' ? 'light' : 'dark'];
    const words = catalogue(this.state.locale);
    const direction = RTL_LOCALES.includes(this.state.locale) ? 'rtl' : 'ltr';
    return (
      // Arabic script set at its own size, as everywhere else in the app.
      <ArabicScript.Provider value={direction === 'rtl'}>
        <View style={[styles.screen, { backgroundColor: colors.background }]} testID="last-resort">
          <Text style={[styles.title, { color: colors.textPrimary, writingDirection: direction }]} accessibilityRole="header">
            {words['error.crash.title']}
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary, writingDirection: direction }]}>{words['error.crash.body']}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={this.retry}
            style={({ pressed }) => [styles.button, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}
            testID="last-resort-retry"
          >
            <Text style={[styles.label, { color: colors.textOnPrimary }]}>{words['common.retry']}</Text>
          </Pressable>
        </View>
      </ArabicScript.Provider>
    );
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, gap: spacing.md },
  title: { fontSize: typography.sizes.title, fontWeight: '600', textAlign: 'center' },
  body: { fontSize: typography.sizes.text, textAlign: 'center', lineHeight: 23, maxWidth: 420 },
  button: { alignSelf: 'stretch', maxWidth: 420, minHeight: 52, marginTop: spacing.md, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: typography.sizes.text, fontWeight: '600' },
});
