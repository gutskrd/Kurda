import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { albumPaper, paperColors, paperOfPost, paperPrintRoom, type PageWords } from '@kurda/shared';
import { decorative } from '../../a11y/a11y';
import { useScreenReader } from '../../a11y/useScreenReader';
import { useAccountGate } from '../../auth/AccountGate';
import { menuPostOf, usePostMenu } from '../../composer/PostExtras';
import { haptic } from '../../feedback/haptics';
import { useI18n } from '../../i18n/I18nContext';
import { withStickers } from '../../letters/stickerKit';
import { clock } from '../../library/types';
import type { RootNavigation } from '../../navigation/rootStack';
import { formatCompact, sideBySide } from '../../i18n/format';
import { noticeTime } from '../../notifications/inbox';
import { Avatar } from '../../profile/Avatar';
import { HeldNote } from '../../pictures/PictureReview';
import { useDirection } from '../../reports/direction';
import { DayFace } from '../../roj/DayFace';
import { FaceRow, useComing } from '../../roj/FaceRow';
import { MakerFaces, madeBy, useMakers } from '../../social/Makers';
import { MentionText, OVER_PICTURE, PaperMentions } from '../../social/MentionText';
import { postPlace, useMentionsOf, usePeopleActions, withActions } from '../../social/mentions';
import { heldDim } from '../../theme/MotionParts';
import { Pressable, ReachGroup } from '../../theme/Pressable';
import { Text } from '../../theme/Text';
import { fitted, fontScaleCap, radii, spacing, typography } from '../../theme/tokens';
import { LAND_AFTER_MS } from '../../sides/TwoSides';
import { useSteady } from '../../theme/useSteady';
import type { Spot } from '../../theme/wheelShape';
import { PollBlock, pollFoot, type PollSize } from '../PollBlock';
import { OthersReacted } from '../PostFaces';
import { drawnSheets, useDrawnAgain } from '../DrawnSheet';
import { PageTags, tagsRoom } from '../postTags';
import { PostSides } from '../PostSides';
import { QuoteCard, quoteTall } from '../QuoteCard';
import { layOutSides, setBeside, sidesOf, wordsLarge, type PostSidesLayout, type WordsBeside } from '../postSides';
import { feedImages, spokenKind, voiceAlone, type FeedItem } from '../types';
import { PAGE_INK, PictureBed, WordsOnPaper, inkOver, settleWords } from '../PaperPage';
import { usePostDeeds } from '../usePostDeeds';
import { usePostWheel } from '../PostWheel';
import { someWait, speakersOf, spokenFor } from '../voice/speakers';
import { VOICE_TALL, VoiceButton, VoiceFace } from '../voice/VoiceFace';
import { usePostEngagement, type Mine } from '../usePostEngagement';
import { PagePictures, pictureBox } from './PagePictures';
import { useClearView, type ClearRoom } from './ClearView';
import { ClearWords } from './ClearWords';
import { AskedOnPaper, settleAsk, settlePoll, useAsked, type AskedPage } from './asked';
import { DrawnLeaf, isDrawn, PageLeaves, leavesOf, settleLeaves } from './leaves';
import { usePageLetters } from './letters';
import { ClearMixed, MixedLeaves, mixedLeavesOf, useSettledMixed } from './mixed';
import { DOTS_ROOM, DOTS_UNDER } from './PageSlides';
import { MINE_SIZE, PageRail, RAIL, besidePost, railHeight } from './PageRail';
import { REPOSTED, RepostedBy } from './RepostedBy';
import { ReactionFlight, type ReactionFlightRef } from './ReactionFlight';
import { SealedName } from '../../social/SealedName';
import { openPerson } from '../../social/openPerson';

/**
 * One post as a page of Home, filling the screen: its pictures, or its words set large on their paper, with who
 * wrote it at the foot, over that the friends who passed it on and a few of those who reacted, and what can be done with it at the side. Two taps react,
 * and the reaction flies to its button; the button itself brings in the row of faces over the foot. A finger held down
 * opens the post's round menu under it (PostWheel.tsx), and two fingers going apart leave the post alone on the screen (ClearView.tsx). Its writer's voice, where it has one, is heard as the page comes
 * to stand (voice/VoiceFace.tsx). A post with two sides shows both, one small in a corner.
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
/** The writer's name with the time under it, which outgrow the face where letters are set large. */
const NAMES = 39;
/** The largest words are set, as a share of the page's width, and the most on a wide screen. */
const WORDS_MOST = 0.15;
const WORDS_CAP = 72;
const NO_LEAVES: never[] = [];
/** Without its buttons a picture has the whole screen. */
const BARE = { top: 0, bottom: 0 };
/** The longest pause between the two taps of a reaction. One tap does nothing here, so nothing waits for it, and slow fingers are given time. */
const TWICE_MS = 450;

export const PostPage = memo(function PostPage({
  item,
  width,
  height,
  room,
  near = true,
  front = near,
  byItself = false,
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
  /** The page is the one on screen. */
  front?: boolean;
  /** Its voice starts as the page comes to stand, unless voices were turned off. */
  byItself?: boolean;
  /** Of two sides, the one its writer left small is the large one now. */
  turned?: boolean;
  /** Told once that side covers the page, so what stands over it takes its ink. */
  onTurned?: (key: string, turned: boolean) => void;
  /** A finger is on the small side, or has left it. */
  onHold?: (held: boolean) => void;
  /** Opens the post's comments over the page. */
  onComments: (item: FeedItem) => void;
}): React.JSX.Element {
  const { t, locale, digits } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const letters = usePageLetters();
  // Kept as the page first stood, so nothing on it moves when somebody reacts.
  const [piled] = useState(item.engagement.reacted.count > 0);
  // What is said stands over the names, or, where it is the whole post, as the picture of whoever speaks large on the paper.
  const speakers = speakersOf(item);
  const spoken = speakers.length > 0;
  const alone = voiceAlone(item);
  // Made by hand from its first line, it can be watched being drawn again.
  const byHand = useMemo(
    () => drawnSheets({ decor: item.decor, title: item.title, words: item.words ? [item.words, ...(item.words.more ?? [])].map(({ text: said }) => said) : [item.excerpt], photos: feedImages(item).length }),
    [item],
  );
  const { watch, watching } = useDrawnAgain(byHand);
  const tagged = Boolean(item.tags?.length || watch);
  const foot = FOOT + Math.max(0, Math.round(NAMES * letters) - FACE) + (piled ? PILE : 0) + (item.repostedBy ? REPOSTED + spacing.sm : 0) + (tagged ? tagsRoom(letters) + spacing.sm : 0) + (spoken && !alone ? VOICE_TALL + spacing.ms : 0);
  const least = Math.round(WORDS_LEAST * letters);
  const most = Math.min(WORDS_CAP, Math.round(width * WORDS_MOST));
  const { require: mayDo } = useAccountGate();
  const engage = usePostEngagement(item);
  const { answering, mine, shown } = engage;
  const shut = answering.row === 'shut';
  const coming = useComing(!shut);
  // The page being read is the one the post opens on.
  const reading = useRef(0);
  const [at, setAt] = useState(0);
  const onShown = useCallback((index: number) => {
    reading.current = index;
    setAt(index);
  }, []);
  const open = useCallback(() => {
    if (item.targetType === 'library') navigation.navigate('LibraryPost', { postId: item.id, ...(reading.current > 0 ? { page: reading.current } : null) });
    else navigation.navigate('MemeDetail', { postId: item.id });
  }, [navigation, item.targetType, item.id]);
  const makers = useMakers(item);
  const gone = item.author.unavailable === true && !makers;
  // Its clear view is made further down, from the page as it is laid out.
  const clearly = useRef<() => void>(() => undefined);
  const reader = useScreenReader();
  const menu = usePostMenu(menuPostOf(item), { onActivate: open, onWall: true, onClear: alone || reader ? undefined : () => clearly.current() });
  const mentions = useMentionsOf(postPlace(item), item.id, item.mentions);
  const called = useMemo(() => (mentions?.length ? { mentions } : null), [mentions]);
  const people = usePeopleActions();
  const { deeds, sheets, showReacted } = usePostDeeds(item, engage, () => onComments(item));

  const pictures = useMemo(() => withStickers(feedImages(item), item.decor), [item]);
  const mixed = useMemo(() => mixedLeavesOf(item, pictures), [item, pictures]);
  const pictured = !mixed && pictures.length > 0;
  const paper = useMemo(() => paperOfPost(item), [item]);
  const leaves = useMemo(() => (pictured ? [] : (mixed ?? leavesOf(item))), [pictured, mixed, item]);
  const paged = leaves.length > 1;
  // Something drawn on the sheet keeps its measure, so the sheet is shown as it was written.
  const drawn = !paged && isDrawn(leaves[0]) ? leaves[0] : null;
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
    if (mixed || flipped === turned) return undefined;
    const timer = setTimeout(() => tell(flipped), LAND_AFTER_MS);
    return () => clearTimeout(timer);
  }, [mixed, flipped, turned, tell]);
  // Of pages of several kinds the one shown says what the page is on, and what stands over it is told where that is not the first's.
  const picturedNow = Boolean(mixed?.[at]?.picture);
  const other = picturedNow !== Boolean(mixed?.[0]?.picture);
  useEffect(() => {
    if (mixed && other !== turned) tell(other);
  }, [mixed, other, turned, tell]);
  const onPicture = mixed ? picturedNow : pictured && !(sides && wordsLarge(sides, turned));
  const ink = onPicture ? PAGE_INK.light : inkOver(paper);

  // Where the reaction's button stands, for the one that flies to it.
  const flight = useRef<ReactionFlightRef>(null);
  const railTop = useRef(0);
  const button = useRef(0);
  const root = useRef<View>(null);
  const toButton = (): Spot => ({ x: dir.rtl ? RAIL / 2 + EDGE : width - RAIL / 2 - EDGE, y: railTop.current + button.current });
  // Given as it lands, so the button takes it when it arrives; two taps leave one already given.
  const twice = useSteady((x: number, y: number) => {
    if (!mayDo('react')) return;
    haptic('tap');
    flight.current?.fly(engage.twice, { x, y }, toButton(), engage.love);
  });
  const give = useSteady((mark: Mine['mark']) => answering.give(null, mark));
  // With nothing over it: its large side alone, on the page being read.
  const wordy = !pictured || (sides !== null && wordsLarge(sides, flipped));
  const [landed, setLanded] = useState<{ at: number } | null>(null);
  const [cleared, setCleared] = useState<{ at: number } | null>(null);
  const drawClear = (screen: ClearRoom): React.JSX.Element =>
    mixed ? (
      <ClearMixed item={item} leaves={mixed} paper={paper} screen={screen} most={most} least={least} letters={letters} under={album} at={at} land={cleared} onShown={onShown} />
    ) : wordy ? (
      <ClearWords title={item.title} text={text} paper={paper} leaves={leaves} screen={screen} most={most} least={least} land={cleared} onShown={onShown} />
    ) : (
      <>
        <PictureBed paper={album} />
        <PagePictures images={pictures} width={screen.width} height={screen.height} room={BARE} dots={null} near front under={album} rail={false} land={cleared} onShown={onShown} />
      </>
    );
  const { spread, view, clear } = useClearView({
    draw: alone ? null : drawClear,
    light: (mixed ? picturedNow : !wordy) || inkOver(paper) === PAGE_INK.light,
    shift: (screen) => {
      // Words stand in the middle of the room they have, here and there.
      const image = mixed ? mixed[reading.current]?.picture : pictures[Math.min(reading.current, pictures.length - 1)];
      if (!image || (wordy && !mixed)) return (from + height - to) / 2 - screen.height / 2;
      const [here, there] = [pictureBox(image, { width, height }, { top: head, bottom: pair ? pair.bed : room.bottom + foot }), pictureBox(image, screen, BARE)];
      return here.top + here.height / 2 - (there.top + there.height / 2);
    },
    busy: onHold,
    onOpen: () => setCleared(reading.current > 0 ? { at: reading.current } : null),
    onGone: () => {
      if (reading.current !== (cleared?.at ?? 0)) setLanded({ at: reading.current });
    },
    frame: (tell) => root.current?.measureInWindow((_x, y, _w, h) => tell(y, h)),
  });
  useEffect(() => {
    clearly.current = clear;
  }, [clear]);
  const { hold, wheel, openAt } = usePostWheel({
    item,
    menu,
    engage,
    deeds,
    onReact: (given, from) => root.current?.measureInWindow((x, y) => flight.current?.fly(given, { x: from.x - x, y: from.y - y }, toButton(), () => give(given.mark))),
  });
  const gesture = useMemo(
    () =>
      Gesture.Race(
        spread,
        Gesture.Tap()
          .numberOfTaps(2)
          .maxDelay(TWICE_MS)
          .onEnd((e, done) => {
            if (done) scheduleOnRN(twice, e.x, e.y);
          }),
        hold,
      ),
    [spread, twice, hold],
  );

  const who = madeBy(item, t);
  const openAuthor = (): void => (makers ? makers.open() : openPerson(navigation, item.author.id, item.author));
  const side = dir.rtl ? { left: RAIL + EDGE + spacing.sm, right: spacing.lg } : { left: spacing.lg, right: RAIL + EDGE + spacing.sm };
  const runs = spoken ? t('voice.label', { time: digits(clock(spokenFor(speakers))) }) : null;
  const said = [item.title, text, ...leaves.slice(1).map((leaf) => leaf.text)].filter(Boolean).join('. ');
  // There is more to read than the page shows: the server sent only the opening, or it is too long for the page.
  const [paperCut, setPaperCut] = useState(false);
  const beside = besidePost(deeds);
  const railTall = railHeight(beside);
  const cutLeaf = useCallback((cut: boolean): void => {
    if (cut) setPaperCut(true);
  }, []);
  // Several pictures, or pages, have their dots under the header, and begin below those.
  const dots = room.top + DOTS_UNDER;
  const top = room.top + (paged || pictures.length > 1 ? DOTS_ROOM : 0);
  const head = room.open ? 0 : top;
  // The page its words have to themselves, before a button to read on takes some of it.
  const wide = width - side.left - side.right;
  const free = useMemo(() => {
    const bed = room.bottom + foot;
    return { paper, title: item.title, text, width, height, head, bed, room: { top: top + spacing.md, bottom: bed + spacing.md, left: 0, right: width - wide }, most, least };
  }, [paper, item.title, text, width, height, head, top, room, foot, wide, most, least]);
  // What the words ask is answered under them: by a poll, or with the post they speak of.
  const { poll, quoted } = item;
  const { under, pollSize, shortened } = useMemo((): { under: number; pollSize: PollSize; shortened: boolean } => {
    const card = quoted ? quoteTall(quoted, wide, letters) : 0;
    if (pictured || mixed || !(poll || quoted)) return { under: 0, pollSize: 'roomy', shortened: false };
    if (!poll) return { under: card, pollSize: 'roomy', shortened: settleAsk({ ...free, under: card }).fit.cut };
    const foot = pollFoot(poll, t, locale, (n) => formatCompact(n, locale));
    const { under, size, shortened } = settlePoll({ poll, foot, letters, after: card ? card + spacing.md : 0, more: MORE, page: free });
    return { under, pollSize: size, shortened };
  }, [pictured, mixed, poll, quoted, wide, letters, t, locale, free]);
  const pair = useMemo(() => {
    if (!sides) return null;
    const words = { title: item.title, text, paper };
    const railTop = height - room.bottom - spacing.xs - railTall;
    const lay = (more: number): { layout: PostSidesLayout; set: WordsBeside; bed: number } => {
      const bed = room.bottom + foot + more;
      const free = { top: top + spacing.sm, bottom: bed };
      const layout = layOutSides({ width, height, room: free, inset: spacing.md, rtl: dir.rtl, railTop });
      return { layout, bed, set: setBeside({ ...words, frame: layout.frame, room: free, bed, width: width - RAIL - EDGE - spacing.sm - spacing.lg, most, least }) };
    };
    const whole = lay(0);
    // What does not fit is read on the post's own page, by a button that needs room of its own.
    return item.words?.goesOn || whole.set.fit.cut ? { ...lay(MORE), words, cut: true } : { ...whole, words, cut: false };
  }, [sides, paper, item.title, item.words?.goesOn, text, width, height, top, room, railTall, dir.rtl, most, foot, least]);
  // Reckoned with the room there is before a button to read on takes some of it.
  const { room: around } = free;
  const mixedFree = useMemo(() => ({ paper, width, height, head, bed: free.bed, room: around, most, least, letters, more: MORE }), [paper, width, height, head, free.bed, around, most, least, letters]);
  const mixedCut = useSettledMixed(mixed ?? NO_LEAVES, mixedFree).cut;
  const goesOn = useMemo(() => {
    if (pictured) return pair?.cut ?? false;
    if (mixed) return paperCut || mixedCut;
    if (paged) return paperCut || settleLeaves(leaves, free).cut;
    if (item.words?.goesOn) return true;
    if (drawn) return paperCut;
    return under ? shortened : settleWords(free).fit.cut;
  }, [pictured, mixed, mixedCut, pair, paged, leaves, item.words?.goesOn, drawn, paperCut, under, shortened, free]);
  // What the name and the bar stand on, clear of what is printed on the paper.
  const bed = room.bottom + foot + (goesOn ? MORE : 0);
  const words = { top: top + spacing.md, bottom: bed + spacing.md, ...side };
  const page = { paper, width, height, head, bed, rail: RAIL + EDGE, mirrored: dir.rtl };
  const { top: from, bottom: to, left, right } = words;
  const textMost = useMemo(
    () => (paged ? settleLeaves(leaves, { paper, width, height, head, bed, room: { top: from, bottom: to, left, right }, most, least }).textMost : []),
    [paged, leaves, paper, width, height, head, bed, from, to, left, right, most, least],
  );
  const mixedSetting = useMemo(
    () => ({ paper, width, height, head, bed, room: { top: from, bottom: to, left, right }, most, least, letters, more: 0 }),
    [paper, width, height, head, bed, from, to, left, right, most, least, letters],
  );
  const settledMixed = useSettledMixed(mixed ?? NO_LEAVES, mixedSetting);
  const asking = useMemo<AskedPage | null>(
    () => (under && !drawn ? { paper, title: item.title, text, width, height, head, bed, room: { top: from, bottom: to, left, right }, under, most, least } : null),
    [under, drawn, paper, item.title, text, width, height, head, bed, from, to, left, right, most, least],
  );
  const settled = useMemo(() => settleAsk(asking), [asking]);
  const { answers, ...asked } = useAsked(settled, under, Boolean(item.title));

  const shade = (
    <>
      {room.open ? null : <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.42)', 'rgba(0,0,0,0)']} style={[styles.shade, { top: 0, height: room.top + spacing.xl }]} />}
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.62)']} style={[styles.shade, { bottom: 0, height: Math.min(height * 0.5, room.bottom + 260) }]} />
    </>
  );
  /** What the post is of, with the touches that belong to it: two taps, and a finger held down. */
  const body = (of: React.ReactNode): React.JSX.Element => (
    <GestureDetector gesture={gesture}>
      <View style={StyleSheet.absoluteFill} {...withActions(menu.a11y, people(said, mentions))} accessible={!pictured && !mixed} accessibilityLabel={pictured || mixed ? undefined : [`${t(spokenKind(item))} — ${who}`, said, runs].filter(Boolean).join('. ')} accessibilityHint={t('feed.doubleTapHint')} testID="page-body">
        {of}
      </View>
    </GestureDetector>
  );
  const look = { ink, glyph: onPicture ? PAGE_INK.dark : paperColors(paper).sheet };
  // A voice alone on its page, between what is printed at the paper's head and foot.
  const print = paperPrintRoom(paper, width);
  const heard = { top: Math.max(from, head + print.head + spacing.md), bottom: Math.max(to, bed + print.foot) };
  const over = (
    <>
      {spoken && alone ? (
        <View style={[styles.alone, { left: Math.max(left, right), right: Math.max(left, right), ...heard }]} pointerEvents="box-none">
          <VoiceFace speakers={speakers} look={look} room={height - heard.top - heard.bottom} front={front} near={near} byItself={byItself} />
        </View>
      ) : null}
      {under ? (
        <View style={[styles.under, { left, right }, asking ? { top: answers } : { bottom: to }]} pointerEvents="box-none">
          {poll ? <PollBlock postId={item.id} poll={poll} ink={ink} size={pollSize} /> : null}
          {quoted ? <QuoteCard quoted={quoted} ink={ink} /> : null}
        </View>
      ) : null}

      <Animated.View
        style={[styles.foot, { bottom: room.bottom + spacing.ms, opacity: coming.away }, dir.rtl ? { left: side.left, right: spacing.md } : { left: spacing.md, right: side.right }]}
        pointerEvents={shut ? 'box-none' : 'none'}
        {...(shut ? {} : decorative())}
      >
        {item.review === 'held' ? <HeldNote body={someWait(speakers) ? 'voice.held' : undefined} testID="post-held" /> : null}
        {item.repostedBy ? <RepostedBy by={item.repostedBy} ink={ink} /> : null}
        {piled ? (
          <View style={{ flexDirection: dir.row }} pointerEvents="box-none">
            <OthersReacted reacted={shown.reacted} size={OTHERS} ink={onPicture ? undefined : ink} line={onPicture ? undefined : 'transparent'} onPress={showReacted} />
          </View>
        ) : null}
        {spoken && !alone ? (
          <View style={styles.voice} pointerEvents="box-none">
            <VoiceButton speakers={speakers} look={look} front={front} near={near} byItself={byItself} />
          </View>
        ) : null}
        <View style={[styles.byline, { flexDirection: dir.row }]} pointerEvents="box-none">
          <ReachGroup gap={spacing.sm}>
            {gone ? (
              <Avatar name="" size={FACE} photoUrl={null} />
            ) : speakers.length > 1 ? null : makers ? (
              // Hidden from a screen reader, which reads the names beside them. Friends who speak are seen right above.
              <Pressable onPress={openAuthor} {...decorative()} testID="post-makers" style={({ pressed }) => pressed && heldDim}>
                <MakerFaces people={makers.people} size={FACE} ground={paperColors(paper).sheet} />
              </Pressable>
            ) : (
              <DayFace userId={item.author.id} name={who} sign={item.author.day} size={FACE} onPress={openAuthor}>
                <Avatar name={who} size={FACE} photoUrl={item.author.avatarUrl} />
              </DayFace>
            )}
            <Pressable onPress={gone ? undefined : openAuthor} disabled={gone} accessibilityRole={makers ? 'button' : 'link'} testID="post-author" reach="open" style={({ pressed }) => [styles.names, pressed && heldDim]}>
              <SealedName member={!makers && item.author.member} size={17}>
                <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={1} style={[styles.name, dir.text, { color: ink }]}>
                  {who}
                </Text>
              </SealedName>
              <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={1} style={[styles.when, dir.text, { color: ink }]}>
                {sideBySide([...(item.firstPost ? [t('firstPost.mark')] : []), noticeTime(item.at, t, locale)], locale)}
              </Text>
            </Pressable>
          </ReachGroup>
        </View>
        {pictured && !pair && said ? (
          <Pressable onPress={open} {...withActions({}, people(said, mentions))} accessibilityRole="button" testID="page-caption" style={({ pressed }) => pressed && heldDim}>
            <MentionText text={said} mentions={mentions} look={OVER_PICTURE} maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={2} style={[styles.caption, dir.own, { color: ink }]} />
          </Pressable>
        ) : null}
        {goesOn ? (
          <Pressable onPress={open} accessibilityRole="button" testID="page-more" reach="open" style={({ pressed }) => [styles.more, { alignSelf: dir.rtl ? 'flex-end' : 'flex-start', borderColor: ink }, pressed && heldDim]}>
            <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.moreText, { color: ink }]}>
              {t('page.more')}
            </Text>
          </Pressable>
        ) : null}
        {tagged ? <PageTags tags={item.tags ?? []} drawn={watch} ink={ink} letters={letters} /> : null}
      </Animated.View>

      <Animated.View
        style={[styles.rail, { bottom: room.bottom + spacing.xs, opacity: coming.away }, dir.rtl ? { left: EDGE } : { right: EDGE }]}
        onLayout={(e) => (railTop.current = e.nativeEvent.layout.y)}
        pointerEvents={shut ? 'box-none' : 'none'}
        {...(shut ? {} : decorative())}
      >
        <PageRail deeds={beside} menu={openAt} ink={ink} onReact={(y) => (button.current = y)} />
      </Animated.View>
    </>
  );

  return (
    <PaperMentions.Provider value={called}>
      <View ref={root} style={{ width, height, overflow: 'hidden' }} testID="post-page">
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
            front={front}
            shade={shade}
            onHold={onHold}
            land={landed}
            onShown={onShown}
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
                    <PagePictures images={pictures} width={width} height={height} room={{ top: head, bottom: room.bottom + foot }} dots={dots} near={near} front={front} under={album} land={landed} onShown={onShown} />
                  </View>
                  {shade}
                </>
              ) : mixed ? (
                <MixedLeaves
                  item={item}
                  leaves={mixed}
                  settled={settledMixed}
                  setting={mixedSetting}
                  mentions={mentions}
                  rail={RAIL + EDGE}
                  dots={dots}
                  at={at}
                  front={front}
                  under={album}
                  onCut={cutLeaf}
                  land={landed}
                  onShown={onShown}
                />
              ) : paged ? (
                <PageLeaves {...page} leaves={leaves} textMost={textMost} mentions={mentions} room={words} most={most} least={least} dots={dots} front={front} onCut={cutLeaf} land={landed} onShown={onShown} />
              ) : drawn ? (
                <DrawnLeaf
                  paper={paper}
                  leaf={drawn}
                  width={width}
                  height={height}
                  mentions={mentions}
                  room={under ? { ...words, bottom: to + under + spacing.md } : words}
                  onCut={setPaperCut}
                />
              ) : asking ? (
                <AskedOnPaper page={asking} settled={settled} {...asked} rail={RAIL + EDGE} mirrored={dir.rtl} />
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
        <ReactionFlight ref={flight} lands={MINE_SIZE} />
        {sheets}
        {watching}
        {menu.sheet}
        {makers?.sheet}
        {wheel}
        {view}
      </View>
    </PaperMentions.Provider>
  );
});

/** The rail's distance from the page's edge. */
const EDGE = spacing.xs;
/** The time beside the name's size: the byline is one block with the face, and cannot grow. */
const WHEN = 0.8;
/** The smallest a page's words are set: easy to read at arm's length. */
const WORDS_LEAST = 20;

const styles = StyleSheet.create({
  shade: { position: 'absolute', left: 0, right: 0 },
  under: { position: 'absolute', gap: spacing.md },
  alone: { position: 'absolute', justifyContent: 'center' },
  foot: { position: 'absolute', gap: spacing.sm },
  voice: { marginBottom: spacing.xs },
  byline: { alignItems: 'center', gap: spacing.sm + 2 },
  names: { flexShrink: 1 },
  name: { flexShrink: 1, fontSize: typography.sizes.text, lineHeight: 21, fontWeight: typography.weights.bold },
  when: { fontSize: fitted(typography.sizes.text, WHEN), lineHeight: 18, fontWeight: typography.weights.medium, opacity: 0.86 },
  caption: { fontSize: typography.sizes.text, lineHeight: 23, fontWeight: typography.weights.medium },
  more: { minHeight: 36, justifyContent: 'center', borderWidth: 1.5, borderRadius: radii.pill, paddingHorizontal: spacing.md },
  moreText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  rail: { position: 'absolute' },
});
