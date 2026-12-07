import { StyleSheet, View } from 'react-native';
import { WRITING_FONTS, type PaperColors, type WritingFont } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeProvider';
import { useDirection } from '../reports/direction';
import { PressableScale } from '../theme/MotionParts';
import { ReachGroup } from '../theme/Pressable';
import { ArabicScript, Text } from '../theme/Text';
import { fontScaleCap, radii, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { FONT_NAME, faceStyle, useWritingFaces } from './faces';

/**
 * The four faces to write in, each chip a live sample of itself on the paper it will be written on: "Aa", or a
 * Soranî letter when the writing is in Arabic script. A radio group, each chip named for screen readers.
 */

/** The samples: Latin, and the Arabic-script letter a Soranî reader begins with. */
const SAMPLE = { latin: 'Aa', arabic: 'ئا' } as const;

export interface FontChipsProps {
  value: WritingFont;
  onChange: (font: WritingFont) => void;
  /** Shows the Arabic-script sample: the writing is in Soranî. */
  arabic: boolean;
  /** The sheet's colours, so each sample looks as the writing will; the screen's own without one. */
  colors?: Pick<PaperColors, 'sheet' | 'ink' | 'edge'>;
  testID?: string;
}

export function FontChips({ value, onChange, arabic, colors, testID }: FontChipsProps): React.JSX.Element {
  const { t } = useI18n();
  const theme = useTheme().colors;
  const dir = useDirection();
  useWritingFaces();
  const sample = arabic ? SAMPLE.arabic : SAMPLE.latin;
  const sheet = colors ?? { sheet: theme.controlTrack, ink: theme.textPrimary, edge: theme.separator };
  return (
    <View style={[styles.row, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('writing.font')} testID={testID}>
      {WRITING_FONTS.map((font) => {
        const checked = font === value;
        return (
          <ReachGroup key={font} gap={CHIP_GAP} rowGap={CHIP_GAP}>
            <PressableScale
              reach="open"
              onPress={() => {
                if (checked) return;
                haptic('select');
                onChange(font);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked }}
              accessibilityLabel={t(FONT_NAME[font])}
              testID={testID ? `${testID}-${font}` : undefined}
              style={[styles.chip, { borderColor: checked ? theme.primary : 'transparent' }]}
            >
              <View style={[styles.swatch, { backgroundColor: sheet.sheet, borderColor: sheet.edge }]}>
                {/* Each face is set at its own measure, so all four samples sit at one height whatever the script. */}
                <ArabicScript.Provider value={false}>
                  <Text
                    maxFontSizeMultiplier={fontScaleCap.fixedBox}
                    numberOfLines={1}
                    style={[faceStyle(font, sample, typography.sizes.title), styles.sample, { color: sheet.ink }]}
                  >
                    {sample}
                  </Text>
                </ArabicScript.Provider>
              </View>
            </PressableScale>
          </ReachGroup>
        );
      })}
    </View>
  );
}

/** The chips' spacing: they share the row evenly and answer taps in their half of each gap. */
const CHIP_GAP = 6;

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: CHIP_GAP },
  chip: { flex: 1, minHeight: MIN_TOUCH_TARGET + 12, padding: 2, borderWidth: 2, borderRadius: radii.md },
  swatch: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: radii.sm, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  sample: { textAlign: 'center' },
});
