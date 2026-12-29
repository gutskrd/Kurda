import { Suspense, lazy, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import type { MadeSticker, OwnSticker } from '@kurda/shared';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
import { describeError } from '../api/errors';
import { useAccountGate } from '../auth/AccountGate';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { allowsPictureCheck } from '../legal/pictureCheck';
import { StickerArt, stickerName } from '../letters/StickerArt';
import type { FavouriteStickers } from '../letters/favouriteStickers';
import { useDirection } from '../reports/direction';
import { ErrorRetry } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { PressableScale, Rise } from '../theme/MotionParts';
import { Picture } from '../theme/Picture';
import { ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { showNotice } from '../theme/notice';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import type { MadeFrom } from './StickerMaker';

// The camera and the drawing page come with it, so it is loaded once somebody makes one.
const StickerMaker = lazy(() => import('./StickerMaker').then((m) => ({ default: m.StickerMaker })));

/**
 * The tray of stickers this person made (letters/StickerTray.tsx): three ways to make one, and under them the ones they
 * have, the newest first. A tap uses one, holding one deletes it.
 */
const WAYS: readonly { from: MadeFrom; icon: IconName; name: TranslationKey }[] = [
  { from: 'photo', icon: 'image', name: 'roj.make.photo' },
  { from: 'camera', icon: 'camera', name: 'stickers.make.camera' },
  { from: 'drawing', icon: 'pencil', name: 'letters.paper.draw' },
];
const GAP = spacing.ms;

export function MadeStickers({ width, across, keeping, full = false, onPick, testID }: {
  width: number;
  across: number;
  keeping: Pick<FavouriteStickers, 'own' | 'made' | 'forget' | 'error' | 'retry'>;
  full?: boolean;
  onPick: (kind: OwnSticker) => void;
  testID?: string;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const { require } = useAccountGate();
  const [making, setMaking] = useState<MadeFrom | null>(null);
  const [fresh, setFresh] = useState<OwnSticker | null>(null);
  const { own, error, retry } = keeping;
  const id = (part: string): string | undefined => (testID ? `${testID}-${part}` : undefined);

  const begin = async (from: MadeFrom): Promise<void> => {
    // A sticker goes through the same check as any picture, a drawn one too.
    if (require('post') && (await allowsPictureCheck(t))) setMaking(from);
  };
  const askToDelete = ({ sticker }: MadeSticker): void => {
    haptic('select');
    Alert.alert(t('stickers.made.deleteTitle'), t('stickers.made.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => keeping.forget(sticker) },
    ]);
  };

  const size = Math.floor((width - GAP * (across - 1)) / across);
  return (
    <>
      <View style={[styles.ways, { flexDirection: dir.row }]} accessibilityLabel={t('stickers.make.title')}>
        {WAYS.map(({ from, icon, name }) => (
          <PressableScale
            key={from}
            onPress={() => void begin(from)}
            accessibilityRole="button"
            accessibilityLabel={t(name)}
            accessibilityHint={t('stickers.make.title')}
            style={[styles.way, { backgroundColor: colors.controlTrack }]}
            testID={id(`make-${from}`)}
          >
            <Icon name={icon} size={28} color={colors.textPrimary} />
            <Text style={[styles.wayName, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={fontScaleCap.fixedBox}>
              {t(name)}
            </Text>
          </PressableScale>
        ))}
      </View>
      {own && own.length > 0 ? (
        <>
          <ReachGroup gap={GAP} rowGap={GAP}>
            <View style={[styles.tiles, { flexDirection: dir.row }]} testID={id('made-tiles')}>
              {own.map((one) => (
                <Rise key={one.sticker} delay={one.sticker === fresh ? 0 : null}>
                  <PressableScale
                    onPress={() => (one.checking ? showNotice(t('picture.held.body')) : onPick(one.sticker))}
                    onLongPress={() => askToDelete(one)}
                    disabled={full}
                    accessibilityRole="button"
                    accessibilityLabel={one.checking ? `${stickerName(t, one.sticker)}, ${t('picture.held.chip')}` : stickerName(t, one.sticker)}
                    accessibilityState={{ disabled: full }}
                    accessibilityActions={[{ name: 'delete', label: t('common.delete') }]}
                    onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'delete' ? askToDelete(one) : undefined)}
                    style={[{ width: size, height: size }, full ? styles.resting : null]}
                    testID={id('own')}
                  >
                    {one.checking ? (
                      <>
                        {one.url ? <Picture uri={one.url} fit="contain" style={[styles.waiting, { width: size, height: size }]} /> : null}
                        <View {...decorative()} pointerEvents="none" style={[styles.mark, { backgroundColor: colors.panel }]}>
                          <Icon name="clock" size={16} color={colors.textPrimary} />
                        </View>
                      </>
                    ) : (
                      <StickerArt kind={one.sticker} size={size} mark />
                    )}
                  </PressableScale>
                </Rise>
              ))}
            </View>
          </ReachGroup>
          <Text style={[styles.said, { color: colors.textSecondary }]}>{t('stickers.made.holdHint')}</Text>
        </>
      ) : error && !own ? (
        <ErrorRetry message={describeError(error, t)} onRetry={retry} />
      ) : own ? (
        <View style={styles.none} testID={id('made-none')}>
          <View {...decorative()}>
            <StickerArt kind="threeCut" size={132} />
          </View>
          <Text style={[styles.said, { color: colors.textSecondary }]}>{t('stickers.make.hint')}</Text>
        </View>
      ) : null}
      {making ? (
        <Suspense fallback={null}>
          <StickerMaker
            from={making}
            onMade={(sticker) => {
              setMaking(null);
              setFresh(sticker.sticker);
              keeping.made(sticker);
            }}
            onClose={() => setMaking(null)}
          />
        </Suspense>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  ways: { gap: spacing.sm },
  way: { flex: 1, minHeight: MIN_TOUCH_TARGET + 40, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs, borderRadius: radii.md },
  wayName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  tiles: { flexWrap: 'wrap', gap: GAP },
  resting: { opacity: 0.45 },
  waiting: { opacity: 0.5 },
  mark: { position: 'absolute', right: 0, bottom: 0, width: 28, height: 28, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  none: { alignItems: 'center', gap: spacing.ms, paddingVertical: spacing.md },
  said: { fontSize: typography.sizes.text, textAlign: 'center' },
});
