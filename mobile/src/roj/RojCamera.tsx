import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import type { RojCorner } from '@kurda/shared';
import type { LensShot, LensSide } from '../../modules/hevalo-lens';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { useScreenReader } from '../a11y/useScreenReader';
import { CameraOff, CameraRest, LibraryButton, LightButton, NearButton, ROUND, Shutter, TorchButton } from '../camera/CameraParts';
import { LensPicture } from '../camera/LensPicture';
import { LensTouch } from '../camera/LensTouch';
import { useCameraAccess } from '../camera/useCameraAccess';
import { useLens } from '../camera/useLens';
import type { PickedPicture } from '../composer/picked';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { timing } from '../theme/animate';
import { Icon, type IconName } from '../theme/Icon';
import { MediaGlassButton, ON_MEDIA } from '../theme/MediaGlass';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { usePageWidth } from '../theme/pageWidth';
import { fitted, fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { WordRuler } from '../theme/WordRuler';
import { useAnimated } from '../theme/useAnimated';
import type { Film } from './film/films';
import { FilmButton, FilmPicture, useFilmLens } from './film/FilmLens';
import { RojLens, otherSide } from './RojLens';
import type { Stage } from './stage';

/**
 * The camera for a day. A Rûbirû is two photos: what you see, and you. Either may be the large one, before it is taken
 * as well as after. A phone that can run both cameras shows both and takes both at the same moment; another takes the
 * large one first and the other right after, on a count from three that starts by itself. A photo is one picture from
 * either side, a video is up to fifteen seconds of either (film/FilmLens.tsx), and words need no camera at all. What the camera sees stays on the phone until the day is shared. Opened
 * from the "+", where a post can come of it too, the row under it leads to a poll and to a post made with friends as well.
 */

export type RojWay = 'rubiru' | 'photo' | 'video' | 'words';

/** What the row under the camera can start: a way to make a day, or what only a post can be, a poll or one made with friends. */
export type RojStart = RojWay | 'poll' | 'together';
interface Start {
  way: RojStart;
  icon: IconName;
  label: TranslationKey;
  /** It opens a page of its own instead of changing this one. */
  leads?: true;
}
const PHOTO: Start = { way: 'photo', icon: 'camera', label: 'roj.make.photo' };
const RUBIRU: Start = { way: 'rubiru', icon: 'rubiru', label: 'roj.make.rubiru' };
const VIDEO: Start = { way: 'video', icon: 'video', label: 'roj.make.video' };
const PAGE_STARTS: readonly Start[] = [PHOTO, RUBIRU];
const DAY_STARTS: readonly Start[] = [RUBIRU, PHOTO, VIDEO, { way: 'words', icon: 'text-t', label: 'roj.make.words' }];
const POST_STARTS: readonly Start[] = [PHOTO, VIDEO, RUBIRU, { way: 'words', icon: 'pencil', label: 'postStart.write', leads: true }, { way: 'poll', icon: 'poll', label: 'postStart.poll', leads: true }, { way: 'together', icon: 'people', label: 'joint.way', leads: true }];

/** What the second photo is of, said as the camera turns to it. */
const NOW: Readonly<Record<LensSide, TranslationKey>> = { front: 'roj.make.face', back: 'roj.make.view' };
/** The count before the second photo is taken. */
const COUNT_FROM = 3;
const COUNT_MS = 900;
const FLASH_MS = 200;

export function RojCamera({
  stage,
  foot,
  way,
  onWay,
  swapped,
  onSwapped,
  corner,
  onCorner,
  onShots,
  onFilm,
  onLibrary,
  onClose,
  done = false,
  post = false,
  page = false,
}: {
  /** The frame the picture is taken in, the same one it is dressed in after. */
  stage: Stage;
  /** Kept free at the screen's foot, for the phone's own bar. */
  foot: number;
  way: Exclude<RojWay, 'words'>;
  onWay: (way: RojStart) => void;
  /** You are the large one, or the only one; how the pictures stand here is how they stand after. */
  swapped: boolean;
  onSwapped: (swapped: boolean) => void;
  corner: RojCorner;
  onCorner: (corner: RojCorner) => void;
  onShots: (view: PickedPicture, face: PickedPicture | null) => void;
  /** A video was recorded; without it none can be. */
  onFilm?: (film: Film) => void;
  onLibrary: () => void;
  onClose: () => void;
  /** Its photos are taken and coming up over it: the last picture stays, and the controls are gone. */
  done?: boolean;
  /** A post can come of it too. */
  post?: boolean;
  /** It is for a page of the post being written, so only a photo can come of it. */
  page?: boolean;
}): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const reader = useScreenReader();
  const awake = useScreenAwake();
  const [light, setLight] = useState(true);
  /** The large one of a Rûbirû, taken; the camera is on the other side now. */
  const [first, setFirst] = useState<PickedPicture | null>(null);
  const [count, setCount] = useState(COUNT_FROM);
  const shooting = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Without the picture check there are still words, which no picture service sees; from the "+" the camera rests again.
  const access = useCameraAccess({ rests: post, onNoCheck: () => (post ? undefined : onWay('words')) });
  const both = way === 'rubiru';
  const filming = way === 'video';
  const large: LensSide = swapped ? 'front' : 'back';
  const side = first ? otherSide(large) : large;
  // Another page over this one, such as the post being written, has the camera off meanwhile.
  const lens = useLens({ live: access.state === 'on' && awake && !filming, side, both, light, onButton: () => void shoot() });
  const [noFilm, setNoFilm] = useState(false);
  const broken = filming ? noFilm : lens.broken;
  const live = access.state === 'on' && !broken;
  const [torch, setTorch] = useState(false);
  const film = useFilmLens({ live: live && awake && filming && !done, side: large, onFilm: (made) => onFilm?.(made) });
  const { ready, take } = lens;
  // A face in the dark is lit by the screen itself, white from edge to edge.
  const screenLit = light && lens.dark && lens.sides.includes('front');

  /** Only the picture: its photos are taken, or a video is being recorded. */
  const alone = done || film.recording;
  const tight = stage.width < SHUTTER_ROW;

  const flash = useAnimated(0);
  const shoot = useCallback(async () => {
    if (!ready || shooting.current || done) return;
    shooting.current = true;
    haptic('tap');
    if (screenLit) flash.setValue(1);
    try {
      const taken = await take();
      if (!alive.current) return;
      const shot = taken?.[side];
      if (!shot) throw new Error('no photo');
      flash.setValue(reduce ? 0 : 1);
      timing(flash, 0, FLASH_MS).start();
      const picture = pictureOf(shot);
      const beside = taken[otherSide(side)];
      const other = beside ? pictureOf(beside) : first;
      if (!both) onShots(picture, null);
      else if (other) onShots(...(side === 'back' ? ([picture, other] as const) : ([other, picture] as const)));
      else {
        setCount(COUNT_FROM);
        setFirst(picture);
        AccessibilityInfo.announceForAccessibility?.(t(NOW[otherSide(side)]));
      }
    } catch {
      // No photo came back: the shutter works again, and the buzz says nothing was taken.
      flash.setValue(0);
      haptic('error');
    } finally {
      shooting.current = false;
    }
  }, [ready, done, screenLit, flash, take, side, reduce, first, both, onShots, t]);

  // Three, two, one; with a screen reader the shutter is pressed instead, so nobody is taken unawares.
  const counting = first !== null && ready && awake && !reader && !done;
  useEffect(() => {
    if (!counting) return undefined;
    if (count > 0) haptic('tap');
    const timer = setTimeout(() => (count > 0 ? setCount((n) => n - 1) : void shoot()), count > 0 ? COUNT_MS : 0);
    return () => clearTimeout(timer);
  }, [counting, count, shoot]);

  const turn = (): void => {
    if (shooting.current || film.recording) return;
    haptic('select');
    onSwapped(!swapped);
  };

  return (
    <>
      <View style={[styles.stage, { left: stage.left, top: stage.top, width: stage.width, height: stage.height }]} testID="roj-camera">
        {!live ? null : filming ? (
          awake ? <FilmPicture lens={film} torch={torch} onTurn={turn} onBroken={() => setNoFilm(true)} /> : null
        ) : both ? (
          <RojLens
            lens={lens}
            large={large}
            first={first?.uri ?? null}
            scale={stage.scale}
            corner={corner}
            onCorner={onCorner}
            onSwap={turn}
            swapLabel={t('roj.swap')}
          />
        ) : (
          <>
            <LensPicture key={side} lens={lens} side={side} />
            <LensTouch
              near={lens.near[side]}
              onNear={(factor) => lens.zoom(side, factor)}
              onPoint={(x, y) => lens.focus(side, x / stage.width, y / stage.height)}
              onTwice={turn}
              testID="roj-lens-touch"
            />
          </>
        )}
        {!live && (broken || access.state === 'off') ? <CameraOff dark broken={broken} mayAsk={access.mayAsk} onAsk={access.ask} onLibrary={onLibrary} testID="roj-camera" /> : null}

        {access.state === 'resting' ? (
          <>
            <CameraRest onOpen={access.open} low={stage.height < REST_WHOLE} testID="roj-camera" />
            <View style={[styles.foot, styles.controls, { flexDirection: dir.row }]} pointerEvents="box-none">
              {filming ? null : <LibraryButton onPress={onLibrary} testID="roj-camera-library" />}
            </View>
          </>
        ) : null}

        {first && live && !done ? (
          <View style={styles.middle} pointerEvents="none">
            <Text style={styles.now}>{t(NOW[side])}</Text>
            {counting && count > 0 ? <Count key={count} n={count} size={Math.round(stage.width * COUNT_SHARE)} reduce={reduce} /> : null}
          </View>
        ) : null}

        <View style={[styles.bar, { flexDirection: dir.row }, alone && styles.gone]} pointerEvents={alone ? 'none' : 'box-none'}>
          {first ? (
            <MediaGlassButton icon="undo" label={t('roj.make.again')} onPress={() => setFirst(null)} size={ROUND} testID="roj-camera-again" />
          ) : (
            <MediaGlassButton icon="close" label={t('common.close')} onPress={onClose} size={ROUND} testID="roj-camera-close" />
          )}
          {!live ? null : !filming ? (
            <LightButton on={light} onChange={setLight} testID="roj-camera-light" />
          ) : large === 'back' ? (
            <TorchButton on={torch} onChange={setTorch} testID="roj-camera-torch" />
          ) : null}
        </View>

        {live && !done && filming ? (
          <View style={styles.foot} pointerEvents="box-none">
            <View style={[styles.controls, { flexDirection: dir.row }, tight && styles.tight]} pointerEvents="box-none">
              <View style={[styles.beside, tight && styles.away]} />
              <FilmButton lens={film} testID="roj-camera-film" />
              <View style={[styles.beside, tight && styles.away]}>
                {alone || tight ? null : <MediaGlassButton icon="camera-flip" label={t('postCamera.flip')} onPress={turn} size={52} testID="roj-camera-turn" />}
              </View>
            </View>
          </View>
        ) : null}
        {live && !done && !filming ? (
          <View style={styles.foot} pointerEvents="box-none">
            <NearButton lens={lens} side={side} testID="roj-camera-near" />
            <View style={[styles.controls, { flexDirection: dir.row }, tight && styles.tight]} pointerEvents="box-none">
              <View style={[styles.beside, tight && styles.away]}>{first || tight ? null : <LibraryButton onPress={onLibrary} testID="roj-camera-library" />}</View>
              <Shutter ready={ready} onShoot={() => void shoot()} testID="roj-camera-shutter" />
              <View style={[styles.beside, tight && styles.away]}>
                {first || tight ? null : <MediaGlassButton icon="camera-flip" label={t(both ? 'roj.swap' : 'postCamera.flip')} onPress={turn} size={52} testID="roj-camera-turn" />}
              </View>
            </View>
          </View>
        ) : null}
      </View>

      <View style={[styles.panel, { top: stage.top + stage.height, paddingBottom: foot }]}>
        {alone ? null : first ? (
          <Pressable
            onPress={() => onShots(first, null)}
            accessibilityRole="button"
            testID="roj-camera-one"
            style={({ pressed }) => [styles.one, { flexDirection: dir.row }, pressed && { opacity: pressedDim }]}
          >
            <Icon name="image" size={24} color={ON_MEDIA.ink} />
            <Text style={styles.oneText}>{t('roj.make.one')}</Text>
          </Pressable>
        ) : (
          <RojWays starts={(page ? PAGE_STARTS : post ? POST_STARTS : DAY_STARTS).filter((start) => start.way !== 'video' || onFilm)} way={way} onWay={onWay} stage={stage.width} />
        )}
      </View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.light, { opacity: flash }]} />
    </>
  );
}

const pictureOf = ({ uri, width, height }: LensShot): PickedPicture => ({ uri, contentType: 'image/jpeg', width, height });

/** Room under the line for the dots of ب and ي, which a line of its own height cuts away. */
const WAY_LINE = 23;
/** Between the ways, and either side of a word. */
const WAY_GAP = spacing.xs;
const WAY_PAD = spacing.xs;
const WAYS_LEAST = 360;
/** Five long words still stand whole on the narrowest phone at this share of their size. */
const WAY_SMALLEST = 0.55;

/** The ways stand evenly while every word fits its share; else each takes what its word needs, all of them shrunk alike if they must. */
export function waysFit(widths: readonly number[], room: number): { fit: number; even: boolean } {
  if (widths.length === 0) return { fit: 1, even: true };
  const free = room - (widths.length - 1) * WAY_GAP - widths.length * 2 * WAY_PAD;
  // A point to spare each, since a word drawn alone can need a little more than it measured.
  const needs = widths.map((width) => width + 1);
  if (Math.max(...needs) <= free / widths.length) return { fit: 1, even: true };
  return { fit: Math.min(1, Math.max(WAY_SMALLEST, free / needs.reduce((sum, width) => sum + width, 0))), even: false };
}

/** What can be made here: a picture and a word each, the chosen one lit. */
function RojWays({ starts, way, onWay, stage }: { starts: readonly Start[]; way: RojWay; onWay: (way: RojStart) => void; /** How wide the picture over them is. */ stage: number }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  // A low screen's picture is narrower than the words need, and there the row reaches past it.
  const width = usePageWidth();
  const room = Math.min(width - 2 * spacing.ms, Math.max(stage - 2 * spacing.ms, WAYS_LEAST));
  const [widths, setWidths] = useState<readonly number[]>([]);
  const { fit, even } = waysFit(widths, room);
  return (
    <View style={[styles.ways, { flexDirection: dir.row, width: room }]} accessibilityRole="tablist">
      <WordRuler words={starts.map((w) => t(w.label))} style={styles.wayText} maxFontSizeMultiplier={fontScaleCap.fixedBox} onWidths={setWidths} />
      {starts.map((w) => {
        const on = w.way === way;
        return (
          <Pressable
            key={w.way}
            onPress={() => {
              if (on) return;
              haptic('select');
              onWay(w.way);
            }}
            accessibilityRole={w.leads ? 'button' : 'tab'}
            accessibilityState={w.leads ? {} : { selected: on }}
            accessibilityLabel={t(w.label)}
            testID={`roj-way-${w.way}`}
            style={({ pressed }) => [styles.way, !even && styles.wayOwn, on && styles.wayOn, pressed && { opacity: pressedDim }]}
          >
            <Icon name={w.icon} size={28} color={on ? '#17242B' : ON_MEDIA.ink} />
            <Text style={[styles.wayText, { color: on ? '#17242B' : ON_MEDIA.ink, fontSize: fitted(typography.sizes.text, fit) }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
              {t(w.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One number of the count, landing and fading as the next one comes. */
function Count({ n, size, reduce }: { n: number; size: number; reduce: boolean }): React.JSX.Element {
  const beat = useAnimated(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) return undefined;
    const run = Animated.timing(beat, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [beat, reduce]);
  return (
    <Animated.View style={{ opacity: beat, transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: [1.5, 1] }) }] }} testID="roj-count">
      <Text allowFontScaling={false} style={[styles.count, { fontSize: size, lineHeight: size * 1.16 }]}>
        {n}
      </Text>
    </Animated.View>
  );
}

/** From this height on, the resting camera has room for its picture, its words and the photos under them. */
const REST_WHOLE = 340;

/** Under this width, in half a screen, the shutter stands alone in the picture: its neighbours would push it out. */
const SHUTTER_ROW = 2 * 52 + 78 + 2 * spacing.lg;

/** How much of the picture's width a number of the count takes, so it is read from an arm's length away. */
const COUNT_SHARE = 0.34;
const SHADE = { textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 14, textShadowOffset: { width: 0, height: 0 } } as const;

const styles = StyleSheet.create({
  stage: { position: 'absolute', overflow: 'hidden', borderRadius: radii.xl, backgroundColor: '#17242B' },
  middle: { position: 'absolute', left: 0, right: 0, top: '46%', alignItems: 'center', gap: spacing.sm },
  now: { color: ON_MEDIA.ink, fontSize: typography.sizes.title, fontWeight: typography.weights.bold, ...SHADE },
  count: { color: ON_MEDIA.ink, fontWeight: typography.weights.bold, ...SHADE },
  bar: { position: 'absolute', left: spacing.ms, right: spacing.ms, top: spacing.ms, justifyContent: 'space-between' },
  foot: { position: 'absolute', left: 0, right: 0, bottom: spacing.ml, alignItems: 'center', gap: spacing.ms },
  controls: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  beside: { width: 52, alignItems: 'center' },
  away: { display: 'none' },
  tight: { justifyContent: 'center', paddingHorizontal: 0 },
  light: { backgroundColor: '#FFFFFF' },
  gone: { opacity: 0 },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  ways: { gap: WAY_GAP },
  way: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 64, borderRadius: radii.lg, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: WAY_PAD },
  wayOwn: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  wayOn: { backgroundColor: ON_MEDIA.ink },
  // As wide as its button, as in `Segmented`: measured to its own words it can lose the second one on Android.
  wayText: { textAlign: 'center', fontSize: typography.sizes.text, lineHeight: WAY_LINE, fontWeight: typography.weights.semibold },
  one: { minHeight: 56, borderRadius: radii.pill, borderWidth: 2, borderColor: ON_MEDIA.rim, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  oneText: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
