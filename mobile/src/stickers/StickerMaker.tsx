import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CUT_BOX, DECOR_POINTS_MAX, DEFAULT_PAPER, type LetterDecor, type MadeSticker, type StickerCut } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import type { PickedPicture } from '../composer/picked';
import { PostCamera } from '../composer/PostCamera';
import { pickFromLibrary } from '../composer/useComposerPictures';
import { DrawPage } from '../draw/Drawing';
import { EMPTY_DRAWING, type Drawing } from '../draw/drawKit';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { strokesLeft } from '../letters/paperKit';
import { PictureRefusal } from '../pictures/PictureReview';
import { Alert } from '../theme/Alert';
import { Modal } from '../theme/Modal';
import { ReachReset } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { CutPage, type Photo } from './CutPage';
import type { Part } from './cutFrame';
import { makeFromDrawing, makeFromPhoto, uprightPhoto, type Making } from './made';

/**
 * Making a sticker, over the whole screen: from a photo already on the phone, one taken now, or a drawing. One page holds
 * the photo's whole way, from choosing it to cutting it, so nothing has to open while something else is still closing.
 */
export type MadeFrom = 'photo' | 'camera' | 'drawing';

export function StickerMaker({ from, onMade, onClose }: { from: MadeFrom; onMade: (made: MadeSticker) => void; onClose: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Extract<Making, { ok: false }> | null>(null);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const make = async (making: Promise<Making>): Promise<void> => {
    setBusy(true);
    setFailed(null);
    const answer = await making;
    if (answer.ok) {
      haptic('correct');
      return onMade(answer.made);
    }
    if (!alive.current) return;
    haptic('error');
    setBusy(false);
    setFailed(answer);
  };

  if (from === 'drawing') return <DrawnSticker busy={busy} said={failed?.said ?? null} onStrokes={(drawing) => void make(makeFromDrawing(client, drawing.strokes, t))} onClose={onClose} />;
  return (
    <CutSticker
      camera={from === 'camera'}
      busy={busy}
      failed={failed}
      onCut={(photo, part, cut) => void make(makeFromPhoto(client, photo, part, cut, t, locale))}
      onClose={onClose}
    />
  );
}

function CutSticker({ camera, busy, failed, onCut, onClose }: {
  camera: boolean;
  busy: boolean;
  failed: Extract<Making, { ok: false }> | null;
  onCut: (photo: Photo, part: Part, cut: StickerCut) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors, scheme } = useTheme();
  const reduce = useReducedMotion();
  const pageInsets = useSafeAreaInsets();
  const insets = initialWindowMetrics?.insets ?? pageInsets;
  const [shooting, setShooting] = useState(camera);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [unread, setUnread] = useState(false);

  const bring = async (picture: PickedPicture): Promise<void> => {
    try {
      setPhoto(await uprightPhoto(picture));
    } catch {
      setUnread(true);
    }
  };
  const pick = async (): Promise<void> => {
    setShooting(false);
    const [picture] = await pickFromLibrary(1);
    if (picture) await bring(picture);
    else onClose();
  };

  const said = unread ? t('composer.picture.unreadable') : failed ? failed.said : null;
  return (
    <Modal visible animationType={reduce ? 'none' : 'slide'} onRequestClose={onClose} onShow={() => (camera ? undefined : void pick())} statusBarTranslucent>
      <ReachReset>
        <StatusBar style={shooting || scheme === 'dark' ? 'light' : 'dark'} />
        <View style={[styles.page, { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, spacing.md) }]} accessibilityViewIsModal>
          <CutPage
            photo={photo}
            busy={busy}
            said={
              failed?.rejection ? (
                <PictureRefusal rejection={failed.rejection} testID="sticker-refused" />
              ) : said ? (
                <Text style={[styles.said, { color: colors.danger }]} accessibilityLiveRegion="assertive" testID="sticker-failed">
                  {said}
                </Text>
              ) : null
            }
            onCut={(part, cut) => photo && onCut(photo, part, cut)}
            onClose={onClose}
            testID="sticker-cut"
          />
        </View>
        {shooting ? (
          <View style={StyleSheet.absoluteFill}>
            <PostCamera onPicture={(picture) => void bring(picture)} onDone={() => setShooting(false)} onClose={onClose} onLibrary={() => void pick()} />
          </View>
        ) : null}
      </ReachReset>
    </Modal>
  );
}

/** The sheet a sticker is drawn on: square, blank, and white in the dark too, as the sticker's own paper is. */
const SHEET: LetterDecor = { paper: { ...DEFAULT_PAPER, tone: 'white', style: 'plain' }, strokes: [], notes: [] };

function DrawnSticker({ busy, said, onStrokes, onClose }: { busy: boolean; said: string | null; onStrokes: (drawing: Drawing) => void; onClose: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const [drawing, setDrawing] = useState<Drawing>(EMPTY_DRAWING);
  const leave = (): void => {
    if (drawing.strokes.length === 0) return onClose();
    Alert.alert(t('stickers.made.deleteTitle'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: onClose },
    ]);
  };
  return (
    <DrawPage
      decor={SHEET}
      body=""
      length={CUT_BOX}
      label={t('stickers.make.title')}
      drawing={drawing}
      onDrawing={setDrawing}
      room={DECOR_POINTS_MAX - drawing.strokes.reduce((sum, stroke) => sum + stroke.points.length / 2, 0)}
      strokes={strokesLeft({ ...SHEET, strokes: [...drawing.strokes] })}
      busy={busy}
      said={said}
      onLeave={leave}
      onDone={() => (drawing.strokes.length > 0 ? onStrokes(drawing) : onClose())}
      testID="sticker-draw"
    />
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  said: { fontSize: typography.sizes.text, textAlign: 'center' },
});
