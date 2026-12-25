import { useState } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PICTURE_W, STICKERS_MAX, type PaperSticker, type StickerKind } from '@kurda/shared';
import { Text } from '../theme/Text';
import { ReachReset } from '../theme/Pressable';
import { ClayButton } from '../theme/glass';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { Modal } from '../theme/Modal';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { useModalSlide } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { StickerBoard } from '../letters/StickerBoard';
import { StickerShelf } from '../letters/StickerTray';
import { usePictureAspect } from '../letters/StickerArt';
import { keptStickers, nextStickerKey, pictureArea, pictureFrame, placeSticker, stuckFrom, type Stuck } from '../letters/stickerKit';
import type { ComposerPicture } from './model';

/**
 * Stickers stuck on one of a post's pictures: the picture large and whole on a dark stage with the stickers over it, and
 * under it the same stickers and gestures as the paper's (letters/StickerTray.tsx, StickerBoard.tsx). Done, or the phone's back, keeps them
 * on the picture in its own units, so they sit the same on the print and wherever the post is read. The picture itself
 * is untouched, so stickers never send it again.
 */
export function PictureStickers({
  picture,
  index,
  total,
  room,
  onDone,
}: {
  picture: ComposerPicture;
  index: number;
  total: number;
  /** How many stickers this picture may carry, with those on the post's other pictures counted. */
  room: number;
  onDone: (stickers: PaperSticker[]) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const slide = useModalSlide();
  const window = useWindowDimensions();
  const [stuck, setStuck] = useState<Stuck[]>(() => stuckFrom(picture.stickers));
  const [stage, setStage] = useState({ width: 0, height: 0 });
  // A picture whose shape is not known yet is shown square until it is.
  const aspect = usePictureAspect(picture.localUri, picture.aspect) ?? 1;
  const area = pictureArea(aspect);
  const box = stage.width > 0 ? stage : { width: window.width, height: window.height / 2 };
  const frame = pictureFrame(box, aspect, 'contain');
  const full = stuck.length >= room;
  const done = (): void => onDone(keptStickers(stuck));

  /** Slaps a sticker on the middle of the picture, a little apart from the last. */
  const add = (kind: StickerKind): void => {
    if (stuck.length >= room) return;
    setStuck((list) => (list.length >= room ? list : [...list, { key: nextStickerKey(list), sticker: placeSticker(kind, { x: area.width / 2, y: area.height / 2 }, area, list.length) }]));
    haptic('tap');
  };

  return (
    <Modal visible animationType={slide} onRequestClose={done}>
      <ReachReset>
        <View style={[styles.backdrop, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.sm }]} accessibilityViewIsModal testID="picture-stickers">
          <View style={[styles.top, { flexDirection: dir.row }]}>
            <Text style={[styles.title, dir.text]} accessibilityRole="header" numberOfLines={2}>
              {t('composer.stickers.add')}
            </Text>
            <ClayButton label={t('common.done')} tone="primary" onPress={done} testID="picture-stickers-done" />
          </View>
          <View style={styles.stage} onLayout={(e) => setStage({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel={t('composer.picture.label', { n: index + 1, total })}
              style={[styles.picture, { left: frame.left, top: frame.top, width: PICTURE_W * frame.scale, height: (PICTURE_W / aspect) * frame.scale }]}
            >
              {picture.localUri ? <Image source={{ uri: picture.localUri }} style={styles.fill} resizeMode="contain" accessibilityIgnoresInvertColors /> : null}
            </View>
            <StickerBoard stuck={stuck} onStuck={setStuck} area={area} frame={frame} active ring={ON_DARK} testID="picture-sticker" />
          </View>
          <View style={[styles.tray, { backgroundColor: colors.background }]}>
            <StickerShelf height={Math.round(window.height * SHELF)} onPick={add} full={full} fullSaid={t('composer.paper.stickersFull', { max: STICKERS_MAX })} testID="picture-stickers-tray" />
          </View>
        </View>
      </ReachReset>
    </Modal>
  );
}

// On the dark stage, whatever the theme.
const STAGE = '#0E0E10';
const ON_DARK = '#FFFFFF';
/** The stickers' share of the screen, under the picture. */
const SHELF = 0.36;

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: STAGE, gap: spacing.sm },
  top: { alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingHorizontal: spacing.md },
  title: { flex: 1, color: ON_DARK, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  // The stage clips nothing, so a sticker near the edge keeps its controls; where it is read, it ends at the picture's edge.
  stage: { flex: 1 },
  picture: { position: 'absolute' },
  fill: { width: '100%', height: '100%' },
  tray: { marginHorizontal: spacing.sm, paddingTop: spacing.sm, borderRadius: radii.lg, overflow: 'hidden' },
});
