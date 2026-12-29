import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LOGO_MOODS, isLogoMood, type LogoMood } from '@kurda/shared';
import { appIcon } from '../../modules/hevalo-icon';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { HevaloIcon } from '../theme/HevaloIcon';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { showNotice } from '../theme/notice';
import { usePageWidth } from '../theme/pageWidth';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing } from '../theme/tokens';

const LABEL: Record<LogoMood, TranslationKey> = {
  newroz: 'letters.sticker.name.logoNewroz',
  yelda: 'letters.sticker.name.logoYelda',
  ziman: 'letters.sticker.name.logoZiman',
  ala: 'letters.sticker.name.logoAla',
  behar: 'letters.sticker.name.logoBehar',
  berf: 'letters.sticker.name.logoBerf',
  xew: 'letters.sticker.name.logoXew',
  sev: 'letters.sticker.name.logoSev',
};

const COLUMNS = 3;
/** The ring round the chosen one, and the air between them. */
const RING = 3;
const AIR = 3;
const MARK = 28;

/**
 * Settings' page of the icon Hevalo wears on this phone's home screen (modules/hevalo-icon): the usual one and his faces of
 * the logo's own days. An iPhone changes it at once and says so; Android changes it as the app is left.
 */
export function AppIconPage(): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const side = Math.floor((usePageWidth() - layout.gutter * 2 - spacing.md * (COLUMNS - 1)) / COLUMNS);
  const size = side - (RING + AIR) * 2;
  /** Undefined until the phone has said. */
  const [worn, setWorn] = useState<LogoMood | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void appIcon?.currentAsync().then(
      (name) => live && setWorn((now) => (now === undefined ? (isLogoMood(name) ? name : null) : now)),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);

  const choose = (mood: LogoMood | null): void => {
    if (mood === worn || !appIcon) return;
    const before = worn;
    setWorn(mood);
    haptic('select');
    appIcon.chooseAsync(mood).catch(() => {
      setWorn(before);
      showNotice(t('error.generic'));
    });
  };

  return (
    <View style={[styles.grid, { flexDirection: dir.row }]} accessibilityRole="radiogroup" testID="app-icons">
      {[null, ...LOGO_MOODS].map((mood) => {
        const chosen = mood === worn;
        return (
          <Pressable
            key={mood ?? 'usual'}
            onPress={() => choose(mood)}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen }}
            accessibilityLabel={t(mood ? LABEL[mood] : 'letters.sticker.name.logo')}
            testID={`app-icon-${mood ?? 'usual'}`}
            style={({ pressed }) => [
              styles.one,
              { width: side, height: side, borderRadius: size * 0.225 + RING + AIR, borderColor: chosen ? colors.chosenEdge : 'transparent' },
              pressed && heldDim,
            ]}
          >
            <HevaloIcon size={size} mood={mood} />
            {chosen ? (
              <View style={[styles.mark, { backgroundColor: colors.background }]}>
                <Icon name="check-circle-fill" size={MARK - 4} color={colors.accentText} />
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexWrap: 'wrap', gap: spacing.md, paddingTop: spacing.sm, paddingHorizontal: layout.gutter },
  one: { alignItems: 'center', justifyContent: 'center', borderWidth: RING },
  mark: { position: 'absolute', right: -4, bottom: -4, width: MARK, height: MARK, borderRadius: MARK / 2, alignItems: 'center', justifyContent: 'center' },
});
