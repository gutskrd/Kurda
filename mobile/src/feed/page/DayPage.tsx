import { Suspense, lazy, memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { SEEN_AFTER_MS, rojWords, type RojItem, type RojPerson } from '@kurda/shared';
import { decorative } from '../../a11y/a11y';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { useScreenAwake } from '../../a11y/useMotionAlive';
import { useScreenReader } from '../../a11y/useScreenReader';
import { useAuth } from '../../auth/AuthContext';
import { haptic } from '../../feedback/haptics';
import { useI18n } from '../../i18n/I18nContext';
import { useClock } from '../../i18n/useClock';
import type { RootNavigation } from '../../navigation/rootStack';
import { useParentalOff } from '../../parental/supervision';
import { Avatar } from '../../profile/Avatar';
import { useReport } from '../../reports/ask';
import { useDirection } from '../../reports/direction';
import { DayFace } from '../../roj/DayFace';
import { DayAbout, DayMenu } from '../../roj/DayMenu';
import { FaceRow, useComing } from '../../roj/FaceRow';
import { useFilms } from '../../roj/film/films';
import { FilmSound, useFilmsByThemselves } from '../../roj/film/RojFilm';
import { isPainted } from '../../roj/make';
import { rojLabel } from '../../roj/RojCard';
import { RojScene, opensOnWords, swapLabel } from '../../roj/RojScene';
import { sidesOf } from '../../roj/RojShots';
import { ShareDay } from '../../roj/ShareDay';
import { stageFor } from '../../roj/stage';
import { noteSeen, noteWatched } from '../../roj/store';
import { shownName } from '../../social/format';
import { elapsed } from '../../social/time';
import { heldDim } from '../../theme/MotionParts';
import { Pressable, ReachGroup } from '../../theme/Pressable';
import { SheetSlot } from '../../theme/SheetSlot';
import { Text } from '../../theme/Text';
import { fitted, fontScaleCap, radii, spacing, typography } from '../../theme/tokens';
import { useSteady } from '../../theme/useSteady';
import { HELD_MS } from '../../theme/wheelFinger';
import { PAGE_INK } from '../PaperPage';
import type { PostDeed } from '../usePostDeeds';
import { MINE_SIZE, PageRail, RAIL } from './PageRail';
import type { PageRoom } from './PostPage';
import { ReactionFlight, type ReactionFlightRef } from './ReactionFlight';
import { useDayReaction } from './useDayReaction';

/**
 * One picture, video or page of words out of somebody's day, as a page of Home among the posts: drawn as its own player
 * draws it, with whose day it is at the foot and what can be done with it at the side. A video plays over and over while
 * the page stands. Two taps react as on a post, and a finger held down stops it and leaves the picture alone, as in the
 * player. The line at the foot opens the whole day there.
 */

export interface PagedDay {
  user: RojPerson;
  item: RojItem;
}

const FACE = 40;
/** The rail's distance from the page's edge. */
const EDGE = spacing.xs;
/** The longest pause between the two taps of a reaction, as on a post. */
const TWICE_MS = 450;
const INK = PAGE_INK.light;

/** Read when the first face is taken, so a page of posts opens without the camera. */
const FaceCameraOver = lazy(() => import('../../roj/FaceCameraOver').then((m) => ({ default: m.FaceCameraOver })));

export const DayPage = memo(function DayPage({
  day: { user: person, item },
  width,
  height,
  room,
  near = true,
  front = near,
  onHold,
}: {
  day: PagedDay;
  width: number;
  height: number;
  room: PageRoom;
  near?: boolean;
  /** The page is the one on screen. */
  front?: boolean;
  /** A finger is on the small side, or has left it. */
  onHold?: (held: boolean) => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const ago = useClock((now) => elapsed(item.createdAt, t, now));
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const insets = useSafeAreaInsets();
  const awake = useScreenAwake();
  const chatsOff = useParentalOff('chat');
  const report = useReport();
  const { id } = item;
  const name = shownName(person);
  const stage = useMemo(() => stageFor({ width, height }, insets.top), [width, height, insets.top]);
  // What stands over the picture stands wholly on it, never half over its edge.
  const foot = Math.max(room.bottom, stage.below);

  const { mine, answering, open, twice: given, love } = useDayReaction(person.id, item);
  const { row, taking } = answering;
  const shut = row === 'shut';
  const coming = useComing(!shut);
  const [sheet, setSheet] = useState<'menu' | 'share' | 'about' | null>(null);
  // What was chosen in the menu, done once it has slid off.
  const chosen = useRef<(() => void) | null>(null);

  // Its picture is there, and the page has stood long enough to have been looked at.
  const [here, setHere] = useState(isPainted(item.kind) || opensOnWords(item));
  const [failed, setFailed] = useState(false);
  const looked = front && awake;
  useEffect(() => {
    if (!looked || !here) return undefined;
    const timer = setTimeout(() => noteSeen(client, id), SEEN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [looked, here, client, id]);

  const [traded, setTraded] = useState(false);
  const twoSided = !isPainted(item.kind) && sidesOf(item).length > 1;
  const trade = (): void => {
    haptic('select');
    setTraded(!traded);
  };

  // Nobody asked for this one, so it moves by itself only where nothing on the phone speaks against it.
  const reader = useScreenReader();
  const reduce = useReducedMotion();
  const itself = useFilmsByThemselves() && !reader && !reduce;
  const [asked, setAsked] = useState(false);
  const [lost, setLost] = useState(false);
  const url = item.video?.url ?? null;
  const film = url !== null && !lost;
  const plays = itself || asked;
  const player = useFilms([{ id, url: film && near && plays ? url : null }]).get(id);
  const [bare, setBare] = useState(false);

  const root = useRef<View>(null);
  const flight = useRef<ReactionFlightRef>(null);
  const railTop = useRef(0);
  const button = useRef(0);
  const mayReact = item.mayReact !== false;
  // Given as it lands, so the button takes it when it arrives.
  const twice = useSteady((x: number, y: number) => {
    if (!mayReact) return;
    haptic('tap');
    flight.current?.fly(given, { x, y }, { x: dir.rtl ? RAIL / 2 + EDGE : width - RAIL / 2 - EDGE, y: railTop.current + button.current }, love);
  });
  const hold = useSteady(setBare);
  const gesture = useMemo(
    () =>
      Gesture.Race(
        Gesture.Tap()
          .numberOfTaps(2)
          .maxDelay(TWICE_MS)
          .onEnd((e, done) => {
            if (done) scheduleOnRN(twice, e.x, e.y);
          }),
        Gesture.LongPress()
          .minDuration(HELD_MS)
          .onStart(() => {
            scheduleOnRN(hold, true);
          })
          .onFinalize(() => {
            scheduleOnRN(hold, false);
          }),
      ),
    [twice, hold],
  );

  const deeds: PostDeed[] = [
    ...(mayReact ? [{ key: 'react', icon: 'smiley', mine, label: mine ? `${t('roj.face.yours')} ${mine.mark}` : t('chat.reactions.pick'), onPress: open } as const] : []),
    ...(chatsOff ? [] : [{ key: 'share', icon: 'share', label: t('share.title'), onPress: () => setSheet('share') } as const]),
  ];
  const openDay = (): void => navigation.navigate('Roj', { userId: person.id, itemId: id, only: true });
  const said = [rojLabel(t, item, name, name), rojWords(item.layers)].filter(Boolean).join('. ');
  const over = { opacity: coming.away };
  const side = dir.rtl ? { left: RAIL + EDGE + spacing.sm, right: spacing.md } : { left: spacing.md, right: RAIL + EDGE + spacing.sm };

  return (
    <View ref={root} style={[styles.page, { width, height }]} testID="day-page">
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={said}
          // The small side and a video's button lie inside this one element, where an iPhone's reader does not go.
          accessibilityActions={[
            ...(twoSided ? [{ name: 'trade', label: swapLabel(t, item) }] : []),
            ...(film && !plays ? [{ name: 'play', label: t('roj.film.play') }] : []),
          ]}
          onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'play' ? setAsked(true) : trade())}
          style={[styles.stage, { left: stage.left, top: stage.top, width: stage.width, height: stage.height }]}
          testID="day-stage"
        >
          <RojScene
            item={item}
            owner={name}
            stage={stage}
            swapped={opensOnWords(item) !== traded}
            onSwap={trade}
            onHold={(held) => onHold?.(held)}
            failed={failed}
            onReady={(ok) => {
              if (ok) setHere(true);
              setFailed(!ok);
            }}
            film={
              film
                ? {
                    player,
                    asked: plays,
                    onAsk: () => setAsked(true),
                    running: plays && looked && !bare && sheet === null && taking === null,
                    loop: !reader,
                    away: !looked,
                    onGoing: (now) => now && setHere(true),
                    onEnd: () => reader && setAsked(false),
                    onLost: () => setLost(true),
                    onLeft: (ms, ended) => noteWatched(client, id, ms, ended),
                  }
                : null
            }
          />
        </View>
      </GestureDetector>
      {bare ? null : (
        <>
          <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.42)', 'rgba(0,0,0,0)']} style={[styles.shade, { top: 0, height: room.top + spacing.xl }]} />
          <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.62)']} style={[styles.shade, { bottom: 0, height: Math.min(height * 0.5, foot + 260) }]} />
          {film ? <FilmSound style={[{ top: room.top + spacing.sm }, dir.rtl ? { left: EDGE + (RAIL - SOUND) / 2 } : { right: EDGE + (RAIL - SOUND) / 2 }]} /> : null}
          <Animated.View style={[styles.foot, over, side, { bottom: foot + spacing.ms, flexDirection: dir.row }]} pointerEvents={shut ? 'box-none' : 'none'} {...(shut ? {} : decorative())}>
            <ReachGroup gap={spacing.sm}>
              <DayFace userId={person.id} name={name} sign={{ fresh: !item.seen, until: item.expiresAt }} size={FACE} onPress={openDay}>
                <Avatar name={name} size={FACE} photoUrl={person.avatarUrl} />
              </DayFace>
              <Pressable onPress={openDay} accessibilityRole="button" testID="day-open" reach="open" style={({ pressed }) => [styles.names, pressed && heldDim]}>
                <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={1} style={[styles.name, dir.text]}>
                  {t('roj.card.theirs', { name })}
                </Text>
                <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={1} style={[styles.when, dir.text]}>
                  {ago}
                </Text>
              </Pressable>
            </ReachGroup>
          </Animated.View>
          <Animated.View
            style={[styles.rail, over, { bottom: foot + spacing.xs }, dir.rtl ? { left: EDGE } : { right: EDGE }]}
            onLayout={(e) => (railTop.current = e.nativeEvent.layout.y)}
            pointerEvents={shut ? 'box-none' : 'none'}
            {...(shut ? {} : decorative())}
          >
            <PageRail deeds={deeds} menu={() => setSheet('menu')} ink={INK} onReact={(y) => (button.current = y)} />
          </Animated.View>
        </>
      )}
      <FaceRow
        mine={mine?.mark ?? null}
        mineFace={mine?.face ?? null}
        faces={answering.faces}
        row={row}
        coming={coming}
        width={width}
        bottom={foot + spacing.sm}
        onPick={(mark) => answering.pick(null, mark)}
        onRow={answering.setRow}
        onDelete={answering.forget}
      />
      <ReactionFlight ref={flight} lands={MINE_SIZE} />
      {taking ? (
        <Suspense fallback={null}>
          <FaceCameraOver mark={taking.mark} who={t('roj.face.who', { name })} onGive={(how) => answering.give(null, taking.mark, how)} onLeave={answering.leave} />
        </Suspense>
      ) : null}
      <SheetSlot
        onGone={() => {
          const then = chosen.current;
          chosen.current = null;
          then?.();
        }}
      >
        {sheet === 'menu' ? (
          <DayMenu
            person={person}
            passing
            onPick={(then) => {
              chosen.current = then;
              setSheet(null);
            }}
            onReport={() => report({ target: { type: 'roj', rojId: id }, blockable: { userId: person.id, name } })}
            onAbout={() => setSheet('about')}
            onClose={() => setSheet(null)}
          />
        ) : null}
      </SheetSlot>
      <SheetSlot>{sheet === 'about' ? <DayAbout person={person} onClose={() => setSheet(null)} /> : null}</SheetSlot>
      <SheetSlot>{sheet === 'share' ? <ShareDay item={item} name={name} onClose={() => setSheet(null)} /> : null}</SheetSlot>
    </View>
  );
});

/** The side of the sound's button (roj/film/RojFilm.tsx), which stands in line with the rail. */
const SOUND = 44;
/** The time beside the name's size, as on a post. */
const WHEN = 0.8;

const styles = StyleSheet.create({
  page: { overflow: 'hidden', backgroundColor: '#0B1013' },
  stage: { position: 'absolute', overflow: 'hidden', borderRadius: radii.lg, backgroundColor: '#17242B' },
  shade: { position: 'absolute', left: 0, right: 0 },
  foot: { position: 'absolute', alignItems: 'center', gap: spacing.sm + 2 },
  names: { flexShrink: 1 },
  name: { flexShrink: 1, color: INK, fontSize: typography.sizes.text, lineHeight: 21, fontWeight: typography.weights.bold },
  when: { color: INK, fontSize: fitted(typography.sizes.text, WHEN), lineHeight: 18, fontWeight: typography.weights.medium, opacity: 0.86 },
  rail: { position: 'absolute' },
});
