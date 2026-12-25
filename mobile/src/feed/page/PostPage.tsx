import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { albumPaper, drawnOn, linesOf, paperOfPost, type PageWords } from '@kurda/shared';
import { decorative } from '../../a11y/a11y';
import { useAccountGate } from '../../auth/AccountGate';
import { usePostMenu } from '../../composer/PostExtras';
import { haptic } from '../../feedback/haptics';
import { useI18n } from '../../i18n/I18nContext';
import { withStickers } from '../../letters/stickerKit';
import type { RootNavigation } from '../../navigation/rootStack';
import { noticeTime } from '../../notifications/inbox';
import { Avatar } from '../../profile/Avatar';
import { HeldNote } from '../../pictures/PictureReview';
import { useDirection } from '../../reports/direction';
import { ReportSheet } from '../../reports/ReportSheet';
import { DayFace } from '../../roj/DayFace';
import { FaceRow, useComing } from '../../roj/FaceRow';
import { heldDim } from '../../theme/MotionParts';
import { Pressable, ReachGroup } from '../../theme/Pressable';
import { SheetSlot } from '../../theme/SheetSlot';
import { Text } from '../../theme/Text';
import { fitted, fontScaleCap, radii, spacing, typography } from '../../theme/tokens';
import { LAND_AFTER_MS } from '../../sides/TwoSides';
import { useSteady } from '../../theme/useSteady';
import { PollBlock } from '../PollBlock';
import { OthersReacted } from '../PostFaces';
import { PostOnPaper } from '../PostPaper';
import { PostSides } from '../PostSides';
import { QuoteCard } from '../QuoteCard';
import { layOutSides, setBeside, sidesOf, wordsLarge, type PostSidesLayout, type WordsBeside } from '../postSides';
import { CARD_LABEL_KEY, feedImages, type FeedItem } from '../types';
import { PAGE_INK, PaperArt, PictureBed, UnderSheet, WordsOnPaper, inkOver, settleWords } from '../PaperPage';
import { usePostDeeds } from '../usePostDeeds';
import { usePostEngagement } from '../usePostEngagement';
import { PagePictures } from './PagePictures';
import { usePageLetters } from './letters';
import { PageRail, RAIL, mineSize, railHeight } from './PageRail';
import { ReactionFlight, type ReactionFlightRef } from './ReactionFlight';

/**
 * One post as a page of Home, filling the screen: its pictures, or its words set large on their paper, with who
 * wrote it at the foot, a few of those who reacted over that, and what can be done with it at the side. Two taps react,
 * and the reaction flies to its button; the button itself brings in the row of faces over the foot. A finger held down
 * opens the post's menu. A post with two sides shows both, one small in a corner.
 */

export type PagePost = FeedItem & { words?: PageWords };

/** What lies over a page: the header and status bar above, the tab bar below. */
export interface PageRoom {
  top: number;
  bottom: number;
  /** Nothing lies over the top, so a picture begins at the page's own edge. */
  open?: boolean;
}

const FACE = 40;
/** The author's line with the room round it, and the button to the whole text under it. */
const FOOT = FACE + spacing.ms * 2 + spacing.xs;
const MORE = 36 + spacing.sm;
/** The faces of others over the author's line, and the room they take. */
const OTHERS = 32;
const PILE = OTHERS + 4 + spacing.sm;
/** The writer's name with the kind and time under it, which outgrow the face where letters are set large. */
const NAMES = 39;
/** Under this much free room the side buttons move closer together. */
const SHORT = 560;
/** The largest words are set, as a share of the page's width, and the most on a wide screen. */
const WORDS_MOST = 0.15;
const WORDS_CAP = 72;
/** How long a finger rests before the menu opens, as a held row's does. */
const HOLD_MS = 380;
/** The longest pause between the two taps of a reaction. One tap does nothing here, so nothing waits for it, and slow fingers are given time. */
const TWICE_MS = 450;

export const PostPage = memo(function PostPage({
  item,
  width,
  height,
  room,
  near = true,
  turned = false,
  onTurned,
  onHold,
  onComments,
}: {
  item: PagePost;
  width: number;
  height: number;
  room: PageRoom;
  near?: boolean;
  /** Of two sides, the one its writer left small is the large one now. */
  turned?: boolean;
  /** Told once that side covers the page, so what stands over it takes its ink. */
  onTurned?: (key: string, turned: boolean) => void;
  /** A finger is on the small side, or has left it. */
  onHold?: (held: boolean) => void;
  /** Opens the post's comments over the page. */
  onComments: (item: FeedItem) => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const letters = usePageLetters();
  // Kept as the page first stood, so nothing on it moves when somebody reacts.
  const [piled] = useState(item.engagement.reacted.count > 0);
  const foot = FOOT + Math.max(0, Math.round(NAMES * letters) - FACE) + (piled ? PILE : 0);
  const least = Math.round(WORDS_LEAST * letters);
  const { require: mayDo } = useAccountGate();
  const [reporting, setReporting] = useState(false);
  const engage = usePostEngagement(item);
  const { answering, mine, shown } = engage;
  const shut = answering.row === 'shut';
  const coming = useComing(!shut);
  const open = useCallback(() => {
    if (item.targetType === 'library') navigation.navigate('LibraryPost', { postId: item.id });
    else navigation.navigate('MemeDetail', { postId: item.id });
  }, [navigation, item.targetType, item.id]);
  const gone = item.author.unavailable === true;
  const menu = usePostMenu(
    { targetType: item.targetType, id: item.id, authorId: item.author.id, authorName: gone ? undefined : item.author.username, href: item.review === 'held' ? undefined : item.href, replyRule: item.replyRule, saved: shown.bookmarked },
    { onActivate: open, onReport: () => setReporting(true), onWall: true },
  );
  const { deeds, sheets, showReacted } = usePostDeeds(item, engage, () => onComments(item));

  const pictures = useMemo(() => withStickers(feedImages(item), item.decor), [item]);
  const pictured = pictures.length > 0;
  const paper = useMemo(() => paperOfPost(item), [item]);
  // Something drawn on the sheet keeps its measure, so the sheet is shown as it was written.
  const drawn = !pictured && drawnOn(item.decor) ? item.decor : null;
  const album = useMemo(() => albumPaper(item.id), [item.id]);
  const text = item.words?.text ?? item.excerpt;
  const sides = useMemo(() => sidesOf(item), [item]);
  // The side is told a moment after it is chosen, when it has grown over what stands at the page's top and foot.
  const [flipped, setFlipped] = useState(turned);
  const swap = useSteady(() => {
    haptic('select');
    setFlipped((was) => !was);
  });
  const tell = useSteady((now: boolean) => onTurned?.(item.key, now));
  useEffect(() => {
    if (flipped === turned) return undefined;
    const timer = setTimeout(() => tell(flipped), LAND_AFTER_MS);
    return () => clearTimeout(timer);
  }, [flipped, turned, tell]);
  const onPicture = pictured && !(sides && wordsLarge(sides, turned));
  const ink = onPicture ? PAGE_INK.light : inkOver(paper);
  const short = height - room.top - room.bottom < SHORT;

  // Where the reaction's button stands, for the one that flies to it.
  const flight = useRef<ReactionFlightRef>(null);
  const railTop = useRef(0);
  const button = useRef(0);
  const twice = useSteady((x: number, y: number) => {
    if (!mayDo('react')) return;
    haptic('tap');
    flight.current?.fly({ x, y }, { x: dir.rtl ? RAIL / 2 + EDGE : width - RAIL / 2 - EDGE, y: railTop.current + button.current });
  });
  const held = useSteady(() => menu.open?.());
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
          .minDuration(HOLD_MS)
          .onStart(() => scheduleOnRN(held)),
      ),
    [twice, held],
  );

  const badgeKey = CARD_LABEL_KEY[item.kind];
  const badge = item.firstPost ? t('firstPost.mark') : badgeKey ? t(badgeKey) : item.kind;
  const who = gone ? t('account.unavailableByline') : item.author.displayName || item.author.username;
  const openAuthor = (): void => navigation.navigate('UserProfile', { userId: item.author.id });
  const side = dir.rtl ? { left: RAIL + EDGE + spacing.sm, right: spacing.lg } : { left: spacing.lg, right: RAIL + EDGE + spacing.sm };
  const under = item.poll || item.quoted;
  const said = [item.title, text].filter(Boolean).join('. ');
  const most = Math.min(WORDS_CAP, Math.round(width * WORDS_MOST));
  // There is more to read than the page shows: the server sent only the opening, or it is too long for the page.
  const [paperCut, setPaperCut] = useState(false);
  const buttons = deeds.length + 1;
  // Where pictures and what is printed on the paper begin, and the dots of several pictures.
  const head = room.open ? 0 : room.top;
  const dots = room.open ? room.top : undefined;
  const pair = useMemo(() => {
    if (!sides) return null;
    const words = { title: item.title, text, paper };
    const railTop = height - room.bottom - spacing.xs - railHeight(buttons, short);
    const lay = (more: number): { layout: PostSidesLayout; set: WordsBeside; bed: number } => {
      const bed = room.bottom + foot + more;
      const free = { top: room.top + spacing.sm, bottom: bed };
      const layout = layOutSides({ width, height, room: free, inset: spacing.md, rtl: dir.rtl, railTop });
      return { layout, bed, set: setBeside({ ...words, frame: layout.frame, room: free, bed, width: width - RAIL - EDGE - spacing.sm - spacing.lg, most, least }) };
    };
    const whole = lay(0);
    // What does not fit is read on the post's own page, by a button that needs room of its own.
    return item.words?.goesOn || whole.set.fit.cut ? { ...lay(MORE), words, cut: true } : { ...whole, words, cut: false };
  }, [sides, paper, item.title, item.words?.goesOn, text, width, height, room, buttons, short, dir.rtl, most, foot, least]);
  const goesOn = useMemo(() => {
    if (pictured) return pair?.cut ?? false;
    if (item.words?.goesOn) return true;
    if (drawn) return paperCut;
    const wide = width - RAIL - EDGE - spacing.sm - spacing.lg;
    if (under) return linesOf(text ?? '', typography.sizes.title, wide) + linesOf(item.title ?? '', typography.sizes.title, wide) > ASKED_LINES;
    const from = room.bottom + foot;
    return settleWords({ paper, title: item.title, text, width, height, head, bed: from, room: { top: room.top + spacing.md, bottom: from + spacing.md, left: 0, right: width - wide }, most, least }).fit.cut;
  }, [pictured, pair, item.words?.goesOn, drawn, paper, paperCut, under, width, height, text, item.title, room, head, most, foot, least]);
  // What the name and the bar stand on, clear of what is printed on the paper.
  const bed = room.bottom + foot + (goesOn ? MORE : 0);
  const words = { top: room.top + spacing.md, bottom: bed + spacing.md, ...side };
  const page = { paper, width, height, head, bed, rail: RAIL + EDGE, mirrored: dir.rtl };

  const shade = (
    <>
      {room.open ? null : <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.42)', 'rgba(0,0,0,0)']} style={[styles.shade, { top: 0, height: room.top + spacing.xl }]} />}
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.62)']} style={[styles.shade, { bottom: 0, height: Math.min(height * 0.5, room.bottom + 260) }]} />
    </>
  );
  /** What the post is of, with the touches that belong to it: two taps, and a finger held down. */
  const body = (of: React.ReactNode): React.JSX.Element => (
    <GestureDetector gesture={gesture}>
      <View style={StyleSheet.absoluteFill} {...menu.a11y} accessible={!pictured} accessibilityLabel={pictured ? undefined : `${badge} — ${who}. ${said}`} accessibilityHint={t('feed.doubleTapHint')} testID="page-body">
        {of}
      </View>
    </GestureDetector>
  );
  const over = (
    <>
      {under && !pictured ? (
        <View style={[styles.under, words]} pointerEvents="box-none">
          {said ? (
            <Text allowFontScaling={false} numberOfLines={ASKED_LINES} style={[styles.asked, dir.free, { color: ink }]}>
              {item.title ? `${item.title}\n${text ?? ''}`.trim() : text}
            </Text>
          ) : null}
          {item.poll ? <PollBlock postId={item.id} poll={item.poll} /> : null}
          {item.quoted ? <QuoteCard quoted={item.quoted} /> : null}
        </View>
      ) : null}

      <Animated.View
        style={[styles.foot, { bottom: room.bottom + spacing.ms, opacity: coming.away }, dir.rtl ? { left: side.left, right: spacing.md } : { left: spacing.md, right: side.right }]}
        pointerEvents={shut ? 'box-none' : 'none'}
        {...(shut ? {} : decorative())}
      >
        {item.review === 'held' ? <HeldNote testID="post-held" /> : null}
        {piled ? (
          <View style={{ flexDirection: dir.row }} pointerEvents="box-none">
            <OthersReacted reacted={shown.reacted} size={OTHERS} ink={onPicture ? undefined : ink} line={onPicture ? undefined : 'transparent'} onPress={showReacted} />
          </View>
        ) : null}
        <View style={[styles.byline, { flexDirection: dir.row }]} pointerEvents="box-none">
          <ReachGroup gap={spacing.sm}>
            {gone ? (
              <Avatar name="" size={FACE} photoUrl={null} />
            ) : (
              <DayFace userId={item.author.id} name={who} sign={item.author.day} size={FACE} onPress={openAuthor}>
                <Avatar name={who} size={FACE} photoUrl={item.author.avatarUrl} />
              </DayFace>
            )}
            <Pressable onPress={gone ? undefined : openAuthor} disabled={gone} accessibilityRole="link" testID="post-author" reach="open" style={({ pressed }) => [styles.names, pressed && heldDim]}>
              <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={1} style={[styles.name, dir.text, { color: ink }]}>
                {who}
              </Text>
              <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={1} style={[styles.when, dir.text, { color: ink }]}>
                {`${badge} · ${noticeTime(item.at, t, locale)}`}
              </Text>
            </Pressable>
          </ReachGroup>
        </View>
        {pictured && !pair && said ? (
          <Pressable onPress={open} accessibilityRole="button" testID="page-caption" style={({ pressed }) => pressed && heldDim}>
            <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={2} style={[styles.caption, dir.free, { color: ink }]}>
              {said}
            </Text>
          </Pressable>
        ) : null}
        {goesOn ? (
          <Pressable onPress={open} accessibilityRole="button" testID="page-more" reach="open" style={({ pressed }) => [styles.more, { alignSelf: dir.rtl ? 'flex-end' : 'flex-start', borderColor: ink }, pressed && heldDim]}>
            <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.moreText, { color: ink }]}>
              {t('page.more')}
            </Text>
          </Pressable>
        ) : null}
      </Animated.View>

      <Animated.View
        style={[styles.rail, { bottom: room.bottom + spacing.xs, opacity: coming.away }, dir.rtl ? { left: EDGE } : { right: EDGE }]}
        onLayout={(e) => (railTop.current = e.nativeEvent.layout.y)}
        pointerEvents={shut ? 'box-none' : 'none'}
        {...(shut ? {} : decorative())}
      >
        <PageRail deeds={deeds} menu={menu.actions ?? null} ink={ink} short={short} onReact={(y) => (button.current = y)} />
      </Animated.View>
    </>
  );

  return (
    <View style={{ width, height, overflow: 'hidden' }} testID="post-page">
      {pair ? (
        <PostSides
          words={pair.words}
          set={pair.set}
          layout={pair.layout}
          images={pictures}
          room={{ top: head, bottom: pair.bed }}
          dots={dots}
          side={side}
          head={head}
          bed={pair.bed}
          rail={RAIL + EDGE}
          mirrored={dir.rtl}
          under={album}
          wordsLarge={wordsLarge(sides!, flipped)}
          onSwap={swap}
          near={near}
          shade={shade}
          onHold={onHold}
          within={body}
        >
          {over}
        </PostSides>
      ) : (
        <>
          {body(
            pictured ? (
              <>
                <PictureBed paper={album} />
                <View style={StyleSheet.absoluteFill}>
                  <PagePictures images={pictures} width={width} height={height} room={{ top: head, bottom: room.bottom + foot }} dots={dots} near={near} />
                </View>
                {shade}
              </>
            ) : drawn ? (
              <>
                <UnderSheet paper={paper} />
                <View style={[styles.paper, words]}>
                  {item.title ? (
                    <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={2} style={[styles.paperTitle, dir.free, { color: ink }]}>
                      {item.title}
                    </Text>
                  ) : null}
                  <PostOnPaper body={text ?? ''} decor={drawn} card onCut={setPaperCut} testID="page-paper" />
                </View>
              </>
            ) : under ? (
              <PaperArt paper={paper} width={width} height={height} top={head} bed={bed} rail={RAIL + EDGE} mirrored={dir.rtl} />
            ) : (
              <WordsOnPaper {...page} title={item.title} text={text} room={words} most={most} least={least} />
            ),
          )}
          {over}
        </>
      )}
      <FaceRow
        mine={mine?.mark ?? null}
        mineFace={mine?.face ?? null}
        faces={answering.faces}
        row={answering.row}
        coming={coming}
        width={width}
        bottom={room.bottom + spacing.sm}
        ink={onPicture ? undefined : ink}
        onPick={(mark) => answering.pick(null, mark)}
        onRow={answering.setRow}
        onDelete={answering.forget}
      />
      {/* Given as it lands, so the button takes it when it arrives; one already given stays. */}
      <ReactionFlight ref={flight} mine={engage.twice} lands={mineSize(short)} onLanded={engage.love} />
      {sheets}
      {menu.sheet}
      <SheetSlot>
        {reporting ? (
          <ReportSheet
            visible
            target={item.targetType === 'library' ? { type: 'library_post', postId: item.id } : { type: 'image_post', postId: item.id }}
            blockable={{ userId: item.author.id, name: item.author.username }}
            onClose={() => setReporting(false)}
          />
        ) : null}
      </SheetSlot>
    </View>
  );
});

/** The rail's distance from the page's edge. */
const EDGE = spacing.xs;
/** The kind and the time beside the name's size: the byline is one block with the face, and cannot grow. */
const WHEN = 0.8;
/** How many lines a question or an answer to a quoted post takes over what stands under it. */
const ASKED_LINES = 7;
/** The smallest a page's words are set: easy to read at arm's length. */
const WORDS_LEAST = 20;

const styles = StyleSheet.create({
  shade: { position: 'absolute', left: 0, right: 0 },
  paper: { position: 'absolute', justifyContent: 'center', gap: spacing.ms },
  paperTitle: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold },
  under: { position: 'absolute', justifyContent: 'center', gap: spacing.md },
  asked: { fontSize: typography.sizes.title, lineHeight: 36, fontWeight: typography.weights.bold },
  foot: { position: 'absolute', gap: spacing.sm },
  byline: { alignItems: 'center', gap: spacing.sm + 2 },
  names: { flexShrink: 1 },
  name: { fontSize: typography.sizes.text, lineHeight: 21, fontWeight: typography.weights.bold },
  when: { fontSize: fitted(typography.sizes.text, WHEN), lineHeight: 18, fontWeight: typography.weights.medium, opacity: 0.86 },
  caption: { fontSize: typography.sizes.text, lineHeight: 23, fontWeight: typography.weights.medium },
  more: { minHeight: 36, justifyContent: 'center', borderWidth: 1.5, borderRadius: radii.pill, paddingHorizontal: spacing.md },
  moreText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  rail: { position: 'absolute' },
});
