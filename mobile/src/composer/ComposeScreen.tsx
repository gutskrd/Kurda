import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Keyboard, Platform, StyleSheet, View } from 'react-native';
import { useCelebrationHold } from '../badges/celebrationGate';
import { Alert } from '../theme/Alert';
import { glassOver } from '../theme/ClearGlass';
import { ScrollView } from '../theme/Scroll';
import { Text, TextInput } from '../theme/Text';
import { useNavigation, usePreventRemove, type NavigationAction } from '@react-navigation/native';
import {
  DEFAULT_REPLY_RULE,
  POST_BODY_MAX_PLUS,
  POST_PAGES_MAX_PLUS,
  ROJ_TEXT_MAX,
  SLIDESHOW_MAX_PICTURES_PLUS,
  STICKERS_MAX,
  canPost,
  cleanRojText,
  emptyPollDraft,
  holdsAnything,
  pageCount,
  paperPages,
  postBodyLength,
  postBodyMax,
  postPagesMax,
  slideshowMaxPictures,
  type PictureRejection,
  type ReplyRule,
  type VoiceDraft,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useCanBuy } from '../checkout/CheckoutProvider';
import { isKnownAdult, isPlusMember } from '../gifts/nudges';
import { formatNumber } from '../i18n/format';
import type { ComposeStart, DayWords, RootNavigation } from '../navigation/rootStack';
import { useHardwareBack } from '../navigation/hardwareBack';
import { GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { radii, spacing, typography } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { useDirection } from '../reports/direction';
import { useI18n } from '../i18n/I18nContext';
import { showNotice } from '../theme/notice';
import { Skeleton, SkeletonLines } from '../theme/Skeleton';
import type { DeviceStore } from '../keyboard/deviceStore';
import { createWrittenPost, publishWrittenPost, updateWrittenPost, type ComposerPost } from './api';
import { clearDraft, dropPicture } from './drafts';
import { accountLimitOf, blockerText, describePostError } from './errors';
import { SendErrorNotice } from '../reports/SendError';
import { HeldNotice, useAccountHeld } from '../reports/HeldNotice';
import { ParentalNote } from '../parental/ParentalNote';
import { useParentalOff } from '../parental/supervision';
import type { ApiError } from '../api/types';
import { postSaved, postShared } from './postSaved';
import {
  FIELD_MAX,
  counterFor,
  drawnOrNoted,
  editablePictures,
  emptyComposer,
  hasChanges,
  isEmptyComposerDraft,
  onlyBrought,
  movePicture,
  postContent,
  roomForPictures,
  toPostRequest,
  toStoredDraft,
  toUpdateRequest,
  withoutEmptyPages,
  withPictureStickers,
  withPictures,
  type ComposerState,
} from './model';
import { allowsPictureCheck, pictureCheckAllowed } from '../legal/pictureCheck';
import { uploadPicture } from './upload';
import { haptic } from '../feedback/haptics';
import { PictureRefusal } from '../pictures/PictureReview';
import { PostCamera } from './PostCamera';
import { EmptyPrint, PageKinds } from './PageKinds';
import { onPagePictures } from './pagePicture';
import { CaptionStrip, PrintPager, PrintRow } from './PostPrints';
import { PictureStickers } from './PictureStickers';
import { PostLook } from './PostLook';
import { LeavesWhole } from '../letters/LeavesWhole';
import { PaperDesk, type DeskWords } from '../letters/PaperDesk';
import { usePaperScroll } from '../letters/usePaperScroll';
import { usePageWidth } from '../theme/pageWidth';
import { TypeRoom, useTypeRoom } from '../writing/TypeRoom';
import { fontOf } from '../writing/faces';
import { useSheetColors } from '../letters/PaperSheet';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { decorative } from '../a11y/a11y';
import { PaperPlane } from './PaperPlane';
import { ComposerBar } from './ComposerBar';
import { AuthorLine, ComposerFoot, ComposerTopBar, PictureCount, SourceField, TitleField } from './ComposerFields';
import { AltSheet, LeaveSheet, OldDraftsSheet, PlusLine, SwitchCard } from './ComposerParts';
import type { PickedPicture } from './picked';
import { pickFromLibrary, useComposerPictures } from './useComposerPictures';
import { useComposerLoad } from './useComposerLoad';
import { usePaperFlight } from './usePaperFlight';
import { usePostPaper, type PageKind } from './usePostPaper';
import { RecordingBar, VoiceRow, usePostVoice } from './PostVoice';
import { uploadVoiceNote } from '../library/voiceUpload';
import { Avatar, ownAvatarUrl } from '../profile/Avatar';
import { useBarRoom } from '../navigation/tabBarLayout';
import { QuoteCard } from '../feed/QuoteCard';
import type { SheetAction } from '../theme/actionSheet';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { SheetSlot } from '../theme/SheetSlot';
import { useNewest } from '../theme/useNewest';
import { MentionPeople, useMentioning } from '../social/MentionPeople';
import { PollEditor, PollLocked } from './PollEditor';
import { ReplyRuleChip, ReplyRuleSheet, saveReplyRule } from './ReplyRule';
import { TagsChip, TagsSheet } from './TagPicker';
import { useOfflineLine } from '../net/saysOffline';
import { useSteady } from '../theme/useSteady';

export type { PickedPicture } from './picked';

/** What the desk says of a post's notes and tools, where a letter's words would not fit. */
const POST_WORDS: DeskWords = {
  tools: 'composer.paper.tools',
  notesFull: 'composer.paper.notesFull',
  noteLink: 'composer.paper.noteLink',
  noteContact: 'composer.paper.noteContact',
  stickersFull: 'composer.paper.stickersFull',
};

/**
 * Writing a post: your face and name with a chip for a title, then the words across the whole
 * width. The way out is at the top; at the foot, above the keyboard, which is up as it opens, stand the tools and Post
 * with the count.
 *
 * Without pictures the post is written on a sheet of paper as a letter is (letters/PaperDesk.tsx): a face to type in, a
 * pen to draw with, notes to stick on and a paper to choose. It may go on over several pages (ten, or thirty with
 * Hevalo+), one on the desk at a time and the others a tap away on the bar (ComposerBar.tsx). With pictures (ten, or thirty with Hevalo+, uploading while
 * you write) they lie as instant prints with the caption on a strip of the paper under them (PostPrints.tsx). A page may be a
 * photo, words or the poll: a new one starts as what the last one is, and a row over the foot makes it another
 * (PageKinds.tsx). It opens for a new post (its draft kept on this phone,
 * drafts.ts), for editing your own post (`postId`), or to finish a draft an older app saved on the server.
 * `@kurda/shared` post-composer, which the API runs too, decides what may be posted, so Post is enabled exactly when the
 * server would accept it.
 *
 * A new post may carry a poll, its question the words of the page it is on. The chip at the foot says who may
 * reply to it.
 *
 * Opened from the "+" it lies over the page where new things begin (roj/RojMakeScreen.tsx), with what was made there in
 * it. Closed with nothing written that page shows again; a few plain words can go on the writer's day from here instead.
 *
 * Pictures chosen together set aside the day's checks they need first, all or none, so the daily limit never leaves a
 * slideshow half uploaded; they then upload a few at a time. A picture is moved by holding its small print and dragging,
 * or by a screen reader's actions. At everyone's limit, a known adult the checkout lets buy is told Hevalo+
 * members can add more.
 */
export function ComposeScreen(props: ComposeScreenProps): React.JSX.Element {
  // A badge waits until this is done: its page would cover what is being made.
  useCelebrationHold(true);
  return (
    <TypeRoom>
      <Composer {...props} />
    </TypeRoom>
  );
}

interface ComposeScreenProps {
  postId?: string;
  /** Pictures the app made for the post (a painted card), or made on the "+" screen, in it as it opens. */
  pictures?: PickedPicture[];
  /** Words written on the "+" screen, in it as it opens. */
  words?: string;
  /** Open the photo library as it opens: the way in from "Choose a picture". */
  startWithPictures?: boolean;
  /** How a new post begins. */
  start?: ComposeStart;
  /** Pictures added make a meme to start with (from Memes); the switch can still turn it off. */
  asMeme?: boolean;
  onExit: () => void;
  /** The post is up or kept as a draft, where that closes more than this page: the "+" screen under it goes too. */
  onDone?: () => void;
  /** Puts the words on the writer's day instead. */
  onDay?: (words: DayWords) => void;
  pick?: (room: number) => Promise<PickedPicture[]>;
  upload?: typeof uploadPicture;
  /** Where the draft is kept; this phone's storage when left out. */
  store?: DeviceStore;
}

function Composer({
  postId,
  pictures: brought,
  words: written,
  onExit,
  onDone,
  onDay,
  pick = pickFromLibrary,
  upload = uploadPicture,
  store,
  startWithPictures = false,
  start,
  asMeme = false,
}: ComposeScreenProps): React.JSX.Element {
  const { client, user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const canBuyPlus = useCanBuy('plus');
  // A held account is told before writing anything, rather than when Post is refused.
  const held = useAccountHeld();
  // A supervised teen whose parent turned posting off is told the same way.
  const postsOff = useParentalOff('posts');
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  // In right-to-left languages the rows start on the right and typing runs right to left, as on every other screen.
  const dir = useDirection();
  // On iPhone the page is a sheet, which starts below the status bar.
  const sheet = Platform.OS === 'ios';
  const foot = useBarRoom(spacing.sm);

  const [state, setState] = useState<ComposerState>(() => emptyComposer());
  // The post being edited or finished, as it was.
  const [original, setOriginal] = useState<ComposerPost | null>(null);
  const [showTitle, setShowTitle] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useOfflineLine(error);
  /** A limit on the account: said with the way to Account standing (reports/SendError). */
  const [refusal, setRefusal] = useState<ApiError | null>(null);
  const [closing, setClosing] = useState(false);
  const [altFor, setAltFor] = useState<string | null>(null);
  // The picture open large to stick stickers on.
  const [stickersFor, setStickersFor] = useState<string | null>(null);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  // Another page was turned to, and is not on the desk yet.
  const [waiting, setWaiting] = useState(false);
  // The camera over the composer; never for an account that may not post, which is told why instead.
  const [shooting, setShooting] = useState(false);
  const cameraUp = shooting && !held && !postsOff;

  // The paper and what is on it, joined to the draft (`full`) to save and to send; each picture keeps its own stickers.
  const setBody = useCallback((change: (body: string) => string) => setState((s) => ({ ...s, draft: { ...s.draft, body: change(s.draft.body) } })), []);
  const names = state.pictures.map((p) => p.id);
  const desk = usePostPaper({ body: state.draft.body, onBody: setBody, pictures: names, polled: !!(state.draft.poll || original?.poll) });
  const { paper, setPaper, decor, order, restorePaper } = desk;
  const setVoice = useCallback((voice: VoiceDraft | null) => setState((s) => ({ ...s, draft: { ...s.draft, voice } })), []);
  const mic = usePostVoice(state.draft.voice ?? null, setVoice);
  const full = useMemo<ComposerState>(
    () =>
      withPictureStickers({
        pictures: order.flatMap((id) => state.pictures.filter((p) => p.id === id)),
        draft: withoutEmptyPages({ ...state.draft, decor }),
      }),
    [state, decor, order],
  );
  // Pictures added to pages each take a page of their own.
  const loose = desk.album ? '' : names.filter((id) => !order.includes(id)).join(' ');
  const place = useEffectEvent(() => desk.placePictures(loose.split(' ')));
  useEffect(() => {
    if (loose) place();
  }, [loose]);
  const sheetColors = useSheetColors(paper);
  const reduce = useReducedMotion();
  /** A drawing the check refused, said under the sheet with the way to ask a person. */
  const [drawingRefused, setDrawingRefused] = useState<PictureRejection | null>(null);
  const poll = state.draft.poll ?? null;
  const asks = !!poll && (desk.keys.length < 2 || desk.kinds[desk.page] === 'poll');
  const page = usePaperScroll({ pinsTools: true, below: asks ? POLL_SHOWS : 0 });
  // The desk's bar of tools, laid straight on the page so that it can stay at the top as the writing goes by.
  const [deskTools, setDeskTools] = useState<ReactNode>(null);
  // Whether a small print is being dragged, which holds the page still.
  const [dragging, setDragging] = useState(false);

  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  const flight = usePaperFlight(alive);
  const { plane } = flight;

  const bodyRef = useRef<TextInput>(null);
  const titleRef = useRef<TextInput>(null);
  const sourceRef = useRef<TextInput>(null);

  // Hevalo+ now gives the bigger slideshow, longer text and more pages; a post made with it keeps them if membership has ended since.
  const member = isPlusMember(user);
  const maxPictures = Math.max(slideshowMaxPictures(member), original ? editablePictures(original).length : 0);
  const maxBody = Math.max(postBodyMax(member), original ? postBodyLength(original.body) : 0);
  // A quoted post or a poll already there leaves no room for a second page.
  const maxPages = original?.quoted || (original?.poll && !holdsAnything(original.decor)) ? 1 : Math.max(postPagesMax(member), original ? pageCount(original.body, original.decor) : 0);

  const pageRoom = desk.album || (desk.keys.length === 1 && desk.isEmpty(0)) ? maxPictures : maxPages - desk.keys.length + (desk.isEmpty(desk.page) ? 1 : 0);

  // Pictures: chosen, taken or brought back with a draft, kept on the phone and uploaded.
  const { notice, setNotice, shown, setShown, patchPicture, startUpload, addPicked, addPictures, placePicture, removePicture } = useComposerPictures({
    state,
    setState,
    maxPictures,
    pageRoom,
    asMeme,
    pick,
    upload,
  });

  // Loading: what the composer opens on, and the new post's draft kept on this phone.
  const { mode, ready, loadFailed, serverDrafts, open, forgetDraft } = useComposerLoad({
    postId,
    store,
    full,
    setState,
    setOriginal,
    startUpload,
    onOpen: (kept, title, source) => {
      restorePaper(
        kept.draft,
        kept.pictures.map((p) => p.id),
      );
      setShowTitle(title);
      setShowSource(source);
    },
  });

  // "Choose a picture" opens the library once, a moment after the composer has finished coming up, since a phone will
  // not show one screen over another still on its way in.
  const pickedOnOpen = useRef(false);
  const addPicturesNow = useRef(addPictures);
  useNewest(addPicturesNow, addPictures);
  useEffect(() => {
    if (!startWithPictures || !ready || mode !== 'new' || held || postsOff || pickedOnOpen.current) return;
    const timer = setTimeout(() => {
      pickedOnOpen.current = true;
      void addPicturesNow.current();
    }, 350);
    return () => clearTimeout(timer);
  }, [startWithPictures, ready, mode, held, postsOff]);

  const broughtIn = useRef(false);
  const bring = useEffectEvent(async (pictures: PickedPicture[]): Promise<void> => {
    if (!pictureCheckAllowed() && !(await allowsPictureCheck(t))) return;
    if (alive.current) await addPicked(pictures, !!onDone);
  });
  useEffect(() => {
    if (!brought || !ready || mode !== 'new' || held || postsOff || broughtIn.current) return;
    broughtIn.current = true;
    void bring(brought);
  }, [brought, ready, mode, held, postsOff]);

  // A poll never stays out of sight: among several pages it has one of its own.
  const pollAstray = mode === 'new' && !!state.draft.poll && desk.keys.length > 1 && !desk.kinds.includes('poll');
  const placePoll = useEffectEvent(() => desk.addPage('poll'));
  useEffect(() => {
    if (pollAstray) placePoll();
  }, [pollAstray]);

  // Words and a poll begun on the "+" screen join the draft once it is open: the words after any already there, the poll
  // with a page of words as its question, or on a page of its own behind several.
  const beginPoll = useEffectEvent(() => {
    const asked = desk.kinds.indexOf('poll');
    if (asked >= 0) return desk.turnTo(asked);
    if (state.draft.poll) return;
    const count = desk.album ? names.length : desk.keys.length;
    if (count > 1 && count >= maxPages && (desk.album || !desk.isEmpty(count - 1))) return showNotice(t('composer.pages.full', { max: formatNumber(maxPages, locale) }));
    setState((s) => ({ ...s, draft: { ...s.draft, poll: emptyPollDraft() } }));
    if (desk.album) desk.addPage('poll');
  });
  const begun = useRef(false);
  useEffect(() => {
    if (!ready || mode !== 'new' || held || postsOff || begun.current) return;
    begun.current = true;
    if (written) setBody((body) => (body.trim() ? `${body}\n${written}` : written));
    if (start === 'poll') beginPoll();
  }, [written, start, ready, mode, held, postsOff, setBody]);

  /*
   * The cursor goes into the words once the composer is in, so the keyboard is up at once, as the library waits above.
   * A post begun with a picture shows the whole of it instead, its caption a tap away. Who has gone on to the poll, the
   * title or the source by then is left there.
   */
  const pictured = startWithPictures || !!brought?.length;
  const [gone, setGone] = useState(false);
  const focused = useRef(false);
  const begin = useEffectEvent(() => {
    focused.current = true;
    if (state.pictures.length === 0) bodyRef.current?.focus();
  });
  useEffect(() => {
    if (!ready || shooting || pictured || held || postsOff || gone || focused.current) return;
    const timer = setTimeout(begin, 350);
    return () => clearTimeout(timer);
  }, [ready, shooting, pictured, held, postsOff, gone]);

  // What can be posted.

  const draft = withPictures(full);
  const check = canPost(postContent(draft), { maxPictures, maxBody, maxPages });
  const uploading = state.pictures.filter((p) => p.status === 'uploading').length;
  const failedAt = state.pictures.findIndex((p) => p.status === 'failed');
  const patch = original ? toUpdateRequest(original, full) : null;
  // A picture from the "+" screen is still there under this page, so alone it is nothing to ask about.
  const bare = onDone && onlyBrought(full);
  const changed = mic.recording || (mode === 'new' ? !bare && !isEmptyComposerDraft(toStoredDraft(full)) : hasChanges(patch));
  const hasContent = !!state.draft.body.trim() || !!state.draft.title.trim() || state.pictures.length > 0 || !!mic.voice || drawnOrNoted(decor);
  // The page in hand is an album's prints or its own one, with a caption, or a sheet of paper.
  const holds = desk.kinds[desk.page] ?? null;
  const single = holds === null || holds === 'poll' ? null : holds;
  const inHand = desk.album ? state.pictures : state.pictures.filter((p) => p.id === single?.picture);
  const prints = inHand.length > 0;
  const waits = single !== null && !prints;
  const front = desk.album ? Math.min(shown, state.pictures.length - 1) : 0;
  const several = desk.keys.length > 1;
  const words = [state.draft.title.trim(), state.draft.body.trim()].filter(Boolean).join('\n');
  // A drawing's checks are the day's picture checks.
  const drawn = !desk.album && paperPages(decor).some((page) => page.strokes.length > 0);
  const postable =
    !held && check.ok && !mic.busy && uploading === 0 && failedAt < 0 && !posting && !plane && (mode === 'new' ? true : mode === 'finish' || hasChanges(patch));
  const rule = state.draft.replyRule ?? DEFAULT_REPLY_RULE;
  // A poll goes on a new post only: once posted it cannot change, and an old draft is finished as it was begun.
  const pollOffered = mode === 'new';
  /** The choices of a posted poll, which stand under its question as they are. */
  const posted = mode !== 'new' && (!several || holds === 'poll') ? (original?.poll?.choices ?? null) : null;

  const setDraftField = (field: 'title' | 'sourceCredit', value: string) =>
    setState((s) => ({ ...s, draft: { ...s.draft, [field]: value } }));
  const naming = useMentioning(desk.words, desk.setWords);

  const addTitle = () => {
    setShowTitle(true);
    setGone(true);
    setTimeout(() => titleRef.current?.focus(), 50);
  };
  // Without its title a story or a poem is a saying again.
  const removeTitle = () => {
    setState((s) => ({ ...s, draft: { ...s.draft, title: '', type: null } }));
    setShowTitle(false);
  };
  const addSource = () => {
    setShowSource(true);
    setGone(true);
    setTimeout(() => sourceRef.current?.focus(), 50);
  };
  const removeSource = () => {
    setDraftField('sourceCredit', '');
    setShowSource(false);
  };

  const chooseRule = (next: ReplyRule) => {
    setState((s) => ({ ...s, draft: { ...s.draft, replyRule: next } }));
    // The writer's choice starts their next post too.
    if (user) void saveReplyRule(user.id, next, store);
  };

  const pageLabel = (page: number): string => t('post.pageOf', { n: formatNumber(page + 1, locale), total: formatNumber(desk.keys.length, locale) });
  // An empty page is there to be written on, so the keyboard is up for it; turning to read one leaves it as it was.
  const turned = () => setWaiting(true);
  useEffect(() => {
    if (!waiting) return;
    setWaiting(false);
    if (waits) Keyboard.dismiss();
    else if (!desk.words && !prints) bodyRef.current?.focus();
  }, [waiting, desk.words, waits, prints]);

  // A page is looked at from its photo down, wherever the page before it stood.
  const looked = waits || prints ? `${desk.page} ${single?.picture ?? ''}` : null;
  const { toTop } = page;
  useEffect(() => {
    if (looked) toTop();
  }, [looked, toTop]);

  // A poll asks the words of its page, so the cursor goes there while they are still empty.
  const openPoll = () => {
    if (poll) return;
    setState((s) => ({ ...s, draft: { ...s.draft, poll: emptyPollDraft() } }));
    if (desk.album) desk.addPage('poll');
    setGone(true);
    if (desk.album || !desk.words.trim()) setTimeout(() => bodyRef.current?.focus(), 50);
  };
  const removePoll = () => setState((s) => ({ ...s, draft: { ...s.draft, poll: null } }));
  const turnInto = (kind: PageKind) => {
    if (kind === 'poll') openPoll();
    desk.turnInto(kind);
    turned();
  };
  // A page goes with the picture or the poll on it.
  const removePage = (page: number) => {
    const held = desk.kinds[page];
    if (held === 'poll') removePoll();
    else if (held?.picture) removePicture(held.picture);
    desk.removePage(page);
  };

  // Everything written goes, after asking: the words, the pictures, the paper and the poll.
  const startOver = () =>
    Alert.alert(t('composer.startOverTitle'), t('composer.startOverBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('composer.startOver'),
        style: 'destructive',
        onPress: () => {
          for (const p of state.pictures) void dropPicture(p.localUri);
          void dropPicture(mic.voice?.localUri ?? null);
          setState(() => {
            const fresh = emptyComposer();
            return { ...fresh, draft: { ...fresh.draft, ...(rule !== DEFAULT_REPLY_RULE ? { replyRule: rule } : {}) } };
          });
          restorePaper(null);
          setShowTitle(false);
          setShowSource(false);
          setError(null);
          setRefusal(null);
          setDrawingRefused(null);
          setNotice(null);
          if (user) void clearDraft(user.id, store);
          setTimeout(() => bodyRef.current?.focus(), 50);
        },
      },
    ], { userInterfaceStyle: glassOver(desk.ground) });

  // Posting and leaving.

  /*
   * Anything else closing the composer while something is written (a link, a tapped notification) asks as Cancel does,
   * then goes on where it was headed. The composer's own ways out are let through.
   */
  const [headedTo, setHeadedTo] = useState<NavigationAction | null>(null);
  const leaving = useRef(false);
  // The page sheet is pulled away as any sheet, and one with something in it asks. It stays put while it posts, and while
  // a finger going down belongs to the camera or to something being moved.
  const pullable = sheet && !cameraUp && !posting && !plane && !dragging && page.scroll.scrollEnabled;
  useEffect(() => navigation.setOptions({ gestureEnabled: pullable }), [navigation, pullable]);
  usePreventRemove(changed && ready, ({ data }) => {
    if (leaving.current) return navigation.dispatch(data.action);
    if (sheet && !pullable && data.action.type === 'POP') return;
    setHeadedTo(data.action);
    setClosing(true);
  });
  const leave = useCallback(() => {
    leaving.current = true;
    setClosing(false);
    if (headedTo) navigation.dispatch(headedTo);
    else onExit();
  }, [headedTo, navigation, onExit]);
  /** Out with the post up or kept: a sheet pulled down was headed only for the page under it, which goes as well. */
  const finish = useCallback(() => {
    if (!onDone || (headedTo && headedTo.type !== 'POP')) return leave();
    leaving.current = true;
    setClosing(false);
    onDone();
  }, [onDone, headedTo, leave]);
  const stay = () => {
    setClosing(false);
    setHeadedTo(null);
  };

  const submit = async () => {
    if (!postable) return;
    if (drawn && !pictureCheckAllowed() && !(await allowsPictureCheck(t))) return;
    setPosting(true);
    setError(null);
    setRefusal(null);
    setDrawingRefused(null);
    // A sheet going out, not an edit being saved, folds into a plane while it goes; the part of it on screen is what
    // the plane is folded from.
    const flying = mode !== 'edit' && !prints && !reduce && flight.sheetRef.current ? await flight.fold() : false;
    // The voice goes up with the post, once: kept on the draft, it is not sent again if the post itself is refused.
    let voiceKey = mic.voice?.mediaKey ?? null;
    if (mic.voice && !voiceKey) {
      const { localUri, bars } = mic.voice;
      const up = await uploadVoiceNote(client, { uri: localUri ?? '', bars }, t, locale);
      if (!alive.current) return;
      if (!up.ok) {
        haptic('error');
        if (flying) flight.unfold();
        setPosting(false);
        setError(up.error);
        return;
      }
      voiceKey = up.audioMediaId;
      setVoice({ ...mic.voice, mediaKey: voiceKey });
    }
    let res;
    if (mode === 'new') {
      const request = toPostRequest(mic.voice ? { ...draft, voice: { ...mic.voice, mediaKey: voiceKey } } : draft);
      if (!request) {
        setPosting(false);
        if (flying) flight.unfold();
        return;
      }
      res = await createWrittenPost(client, request);
    } else {
      const id = original!.id;
      const edit = patch?.audioMediaId === '' ? { ...patch, audioMediaId: voiceKey } : patch;
      res = edit && Object.keys(edit).length > 0 ? await updateWrittenPost(client, id, edit) : { ok: true as const, data: original! };
      if (res.ok && mode === 'finish') res = await publishWrittenPost(client, id);
    }
    if (!alive.current) return;
    setPosting(false);
    if (!res.ok) {
      // It did not go out and the post is still here to send: felt as an error, and the plane unfolds onto the desk.
      haptic('error');
      if (flying) flight.unfold();
      if (accountLimitOf(res.error)) setRefusal(res.error);
      // A refused drawing is said under the sheet as a refused picture is, with the way to ask a person.
      else if (res.error.code === 'IMAGE_REJECTED' && res.error.rejection && drawn) setDrawingRefused(res.error.rejection);
      else setError(describePostError(res.error, t, maxPictures, drawn));
      return;
    }
    // Posted or saved: a light knock as the composer closes, as a comment or a message gets; a plane is felt as it
    // takes off instead, and the composer closes once it is out of sight.
    if (!flying) haptic('tap');
    if (mode === 'new') {
      await forgetDraft();
      for (const p of state.pictures) void dropPicture(p.localUri);
      void dropPicture(mic.voice?.localUri ?? null);
    }
    if (mode === 'edit') postSaved(res.data);
    else postShared(res.data);
    if (flying && alive.current) flight.fly(finish);
    else finish();
  };

  const requestClose = useSteady(() => {
    if (posting || plane) return;
    if (changed && ready) setClosing(true);
    else leave();
  });

  const closeCamera = useCallback(() => setShooting(false), []);
  const openCamera = () => {
    Keyboard.dismiss();
    setNotice(null);
    setShooting(true);
  };
  const openBoth = () => {
    setNotice(null);
    navigation.navigate('RojMake', { page: true });
  };
  const tookBoth = useEffectEvent((pictures: readonly PickedPicture[]) => void addPicked(pictures));
  useEffect(() => onPagePictures((pictures) => tookBoth(pictures)), []);
  const tookPhoto = useCallback(
    (picture: PickedPicture) => {
      setNotice(null);
      void addPicked([picture]);
    },
    [addPicked, setNotice],
  );
  const photoIn = useCallback(() => setShooting(false), []);
  const cameraToLibrary = useCallback(() => {
    setShooting(false);
    void addPictures();
  }, [addPictures]);

  // Android's back asks too rather than dropping an edit, only while the composer is in front; over it, the camera goes.
  useHardwareBack(cameraUp ? closeCamera : requestClose);

  // Left with no more than it was opened with, it is no draft to keep: the "+" screen still has it.
  const letGo = useRef<(() => void) | null>(null);
  useNewest(letGo, ready && mode === 'new' && bare ? () => [forgetDraft(), ...state.pictures.map((p) => dropPicture(p.localUri))] : null);
  useEffect(() => () => letGo.current?.(), []);

  // A few plain words can go on the writer's day instead; anything a day cannot carry is a post's alone.
  const plain = onDay && mode === 'new' && state.pictures.length === 0 && !poll && !mic.voice && !mic.recording && !state.draft.title.trim() && desk.keys.length === 1 && !drawnOrNoted(decor);
  const dayText = plain ? cleanRojText(state.draft.body) : '';
  const toDay = async () => {
    leaving.current = true;
    await forgetDraft();
    onDay?.({ text: dayText, font: fontOf(paper) });
  };

  const deleteDraft = async () => {
    setClosing(false);
    await forgetDraft();
    for (const p of state.pictures) void dropPicture(p.localUri);
    void dropPicture(mic.voice?.localUri ?? null);
    leave();
  };

  // Drawing.

  const bodyCounter = counterFor(state.draft.body, maxBody);
  const titleCounter = counterFor(state.draft.title, FIELD_MAX.title);
  const sourceCounter = counterFor(state.draft.sourceCredit, FIELD_MAX.sourceCredit);
  const postLabel = mode === 'edit' ? t('composer.save') : mode === 'finish' ? t('composer.publish') : t('post.button');
  const altPicture = state.pictures.find((p) => p.id === altFor) ?? null;
  const stickerPicture = state.pictures.find((p) => p.id === stickersFor) ?? null;

  const name = user?.displayName || user?.username || '';
  const titled = showTitle || !!state.draft.title.trim();
  // What Post waits for, said over it when pressed: what the poll still needs, a picture on its way, or words for an empty post.
  const blocked = !check.ok ? blockerText(check.problem, t) : null;
  const pictureWait =
    failedAt >= 0 ? t('composer.wait.failed') : uploading === 1 ? t('composer.wait.one') : uploading > 1 ? t('composer.wait.many', { n: uploading }) : null;
  const whyDisabled = (mic.busy ? t('composer.voice.running') : null) ?? blocked ?? pictureWait ?? (mode === 'new' && !hasContent ? t('press.why.writeFirst') : null);
  // Asking why leads to what is missing: the picture that did not go up, or the words.
  const showWhy = () => {
    if (mic.busy) return;
    if (blocked || !pictureWait) bodyRef.current?.focus();
    else if (failedAt >= 0) setShown(failedAt);
  };

  // The "⋯": who may reply, the title and source fields on or off, and starting a new post over.
  const menu: SheetAction[] | null =
    ready && !loadFailed && !held && !postsOff
      ? [
          { label: t('replyRule.menu'), symbol: 'bubble.left.and.bubble.right', onPress: () => setRuleOpen(true) },
          titled
            ? { label: t('composer.removeTitle'), symbol: 'textformat', onPress: removeTitle }
            : { label: t('composer.addTitle'), symbol: 'textformat', onPress: addTitle },
          showSource
            ? { label: t('composer.removeSource'), symbol: 'link', onPress: removeSource }
            : { label: t('composer.addSource'), symbol: 'link', onPress: addSource },
          ...(mode === 'new' ? [{ label: t('composer.startOver'), symbol: 'arrow.counterclockwise', destructive: true, group: 1, onPress: startOver }] : []),
        ]
      : null;

  // The typewriter's paper lies in a dark room of its own, as wide as a phone's screen.
  useTypeRoom(ready && !prints && !waits && !held && !postsOff && fontOf(paper) === 'typewriter');
  const bleed = usePageWidth() <= COLUMN ? spacing.md : 0;

  return (
    <GradientBackground>
      <View
        style={styles.flex}
        accessibilityElementsHidden={cameraUp}
        importantForAccessibility={cameraUp ? 'no-hide-descendants' : 'auto'}
        aria-hidden={cameraUp}
      >
        <KeyboardFollow behind={foot.behind}>
          <ComposerTopBar
            heading={mode === 'edit' ? t('composer.editTitle') : mode === 'finish' ? t('composer.finishTitle') : t('composer.newTitle')}
            sheet={sheet}
            onCancel={requestClose}
            drafts={mode === 'new' && serverDrafts.length > 0 && !held && !postsOff ? { count: serverDrafts.length, open: () => setDraftsOpen(true) } : null}
            menu={menu}
          />

          {loadFailed ? (
            <View style={styles.loading}>
              <Text style={[styles.hint, { color: colors.textSecondary }]}>{t('composer.loadFailed')}</Text>
            </View>
          ) : !ready ? (
            <View style={styles.loading} accessibilityLabel={t('common.loading')}>
              <Skeleton width="40%" height={20} />
              <SkeletonLines count={3} />
            </View>
          ) : held || postsOff ? (
            <View style={[styles.body, styles.column]}>
              {held ? <HeldNotice /> : <ParentalNote part="posts" />}
            </View>
          ) : (
            <ScrollView
              {...page.scroll}
              scrollEnabled={page.scroll.scrollEnabled && !dragging}
              contentContainerStyle={[styles.body, styles.column]}
              keyboardShouldPersistTaps="handled"
              // The page keeps the line being written in sight. Android brings the whole sheet instead, which hides its first line.
              scrollsChildToFocus={titled || showSource || asks || prints}
              stickyHeaderIndices={page.pinned && deskTools ? [1] : undefined}
            >
              {/* One child of the scroller, whether or not there is a title, so the tools are always its second. */}
              <>
                <View ref={page.host.row?.('who')} collapsable={false}>
                  <LeavesWhole past={page.scrolled} style={[styles.who, { flexDirection: dir.row }]}>
                    <View {...decorative()} aria-hidden>
                      <Avatar name={name} size={FACE} photoUrl={ownAvatarUrl(user)} />
                    </View>
                    <View style={styles.name}>
                      <AuthorLine name={name} onTitle={titled ? undefined : addTitle} />
                    </View>
                  </LeavesWhole>
                </View>

                {titled ? (
                  <TitleField
                    inputRef={titleRef}
                    value={state.draft.title}
                    onChange={(v) => setDraftField('title', v)}
                    counter={titleCounter}
                    onNext={() => bodyRef.current?.focus()}
                  />
                ) : null}
              </>

              {deskTools ? (
                <View ref={page.host.row?.('tools')} collapsable={false} style={styles.tools} testID="composer-page-tools">
                  <View style={[styles.toolsBand, page.stuck && { backgroundColor: colors.background, borderColor: colors.separator }]}>{deskTools}</View>
                </View>
              ) : null}

              {waits ? (
                <EmptyPrint camera={!postsOff} onCamera={openCamera} onRubiru={openBoth} onLibrary={() => void addPictures()} />
              ) : prints ? (
                <>
                  <PrintPager
                    pictures={inHand}
                    shown={front}
                    onShown={setShown}
                    onRemove={desk.album ? removePicture : () => removePage(desk.page)}
                    onDescribe={setAltFor}
                    onRetry={(p) => void startUpload(p)}
                    onMove={placePicture}
                    onStickers={(id) => {
                      Keyboard.dismiss();
                      setStickersFor(id);
                    }}
                  />
                  <CaptionStrip
                    body={desk.words}
                    onBody={desk.setWords}
                    naming={naming.field}
                    paper={paper}
                    onPaper={setPaper}
                    label={t('composer.bodyLabel')}
                    placeholder={t('composer.captionPlaceholder')}
                    inputRef={bodyRef}
                    tones={!desk.sides}
                    look={
                      desk.album ? (
                      <PostLook
                        sides={desk.sides}
                        onSides={(sides) => {
                          desk.setSides(sides);
                          // A side of words needs some.
                          if (sides && !words) bodyRef.current?.focus();
                        }}
                        picture={state.pictures[front]!}
                        words={words}
                        paper={paper}
                        onPaper={setPaper}
                      />
                      ) : null
                    }
                  />
                  {desk.album ? <PictureCount count={state.pictures.length} max={maxPictures} /> : null}
                  {inHand.length > 1 ? (
                    <PrintRow
                      pictures={state.pictures}
                      shown={front}
                      onShow={setShown}
                      onMove={(from, to) => setState((s) => movePicture(s, from, to))}
                      onDragging={setDragging}
                    />
                  ) : null}
                </>
              ) : (
                <Animated.View style={{ opacity: flight.deskFade }}>
                  <PaperDesk
                    label={t('composer.bodyLabel')}
                    fieldLabel={t('composer.bodyLabel')}
                    hint={t('composer.paper.hint')}
                    placeholder={asks ? t('composer.poll.ask') : desk.page > 0 ? pageLabel(desk.page) : t('whatsNew.p1')}
                    page={desk.page}
                    whole={decor}
                    body={desk.words}
                    onBody={desk.setWords}
                    naming={naming.field}
                    paper={paper}
                    onPaper={setPaper}
                    drawing={desk.drawing}
                    onDrawing={desk.setDrawing}
                    placed={desk.placed}
                    onPlaced={desk.setPlaced}
                    stuck={desk.stuck}
                    onStuck={desk.setStuck}
                    canDraw
                    maxLength={maxBody + 200}
                    autoFocus={mode === 'new' && !pictured && !gone}
                    host={page.host}
                    words={POST_WORDS}
                    inputRef={bodyRef}
                    sheetRef={flight.sheetRef}
                    short={asks || posted !== null}
                    below={asks ? POLL_SHOWS : 0}
                    bleed={bleed}
                    onTools={setDeskTools}
                    testID="composer-paper"
                  />
                </Animated.View>
              )}

              {asks && pollOffered ? <PollEditor poll={poll} onChange={(next) => setState((s) => ({ ...s, draft: { ...s.draft, poll: next } }))} onRemove={removePoll} reveal={page.host.reveal} /> : null}
              {posted ? <PollLocked choices={posted.map((c) => c.text)} /> : null}
              {original?.quoted ? <QuoteCard quoted={original.quoted} openable={false} /> : null}

              <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{t('composer.copyHint')}</Text>

              {drawingRefused ? <PictureRefusal rejection={drawingRefused} testID="composer-drawing-refused" /> : null}
              {bodyCounter.left <= 0 && maxBody < POST_BODY_MAX_PLUS && !member && isKnownAdult(user) && canBuyPlus ? (
                <PlusLine text={t('composer.plusLonger', { max: formatNumber(POST_BODY_MAX_PLUS, locale) })} testID="composer-plus-longer" />
              ) : null}
              {desk.keys.length >= maxPages && maxPages > 1 && maxPages < POST_PAGES_MAX_PLUS && !member && isKnownAdult(user) && canBuyPlus ? (
                <PlusLine text={t('composer.plusPages', { max: formatNumber(POST_PAGES_MAX_PLUS, locale) })} testID="composer-plus-pages" />
              ) : null}
              {state.pictures.length >= maxPictures && !member && isKnownAdult(user) && canBuyPlus ? (
                <PlusLine text={t('composer.plusMore', { max: SLIDESHOW_MAX_PICTURES_PLUS })} testID="composer-plus-more" />
              ) : null}
              {/* Why a picture was refused, under them all, with the way to ask a person; removing it posts the rest. */}
              {state.pictures.map((p, i) =>
                p.status === 'failed' && p.rejection ? (
                  <PictureRefusal
                    key={`refused-${p.id}`}
                    rejection={p.rejection}
                    label={state.pictures.length > 1 ? t('composer.picture.label', { n: i + 1, total: state.pictures.length }) : undefined}
                    testID={`composer-refused-${i}`}
                  />
                ) : null,
              )}

              {desk.album || state.draft.meme ? (
                <SwitchCard
                  title={t('composer.meme')}
                  hint={t('composer.memeHint')}
                  value={state.draft.meme}
                  onValueChange={(meme) => setState((s) => ({ ...s, draft: { ...s.draft, meme } }))}
                />
              ) : null}

              {showSource ? (
                <SourceField inputRef={sourceRef} value={state.draft.sourceCredit} onChange={(v) => setDraftField('sourceCredit', v)} counter={sourceCounter} />
              ) : null}

              {notice ? <Text style={[styles.hint, { color: colors.textSecondary }]}>{notice}</Text> : null}
            </ScrollView>
          )}

          {/* What stopped the post, just over the foot, so it is in sight with the keyboard up. */}
          <SendErrorNotice error={refusal} onDismiss={() => setRefusal(null)} style={styles.column} heldShownBeside />
          {error ? (
            <View style={[styles.banner, styles.column, { flexDirection: dir.row, backgroundColor: colors.dangerFill }]} accessibilityLiveRegion="assertive" accessibilityRole="alert">
              <Icon name="alert" size={18} color={colors.danger} grows />
              <Text style={[styles.bannerText, dir.text, { color: colors.textPrimary }]}>{error}</Text>
            </View>
          ) : null}

          {ready && !loadFailed && !held && !postsOff ? (
            <ComposerFoot
              tools={
                mic.recording ? (
                  <RecordingBar desk={mic} />
                ) : (
                  <>
                    {mic.voice ? <VoiceRow voice={mic.voice} onRemove={mic.remove} /> : null}
                    {naming.people.length > 0 ? (
                      <MentionPeople of={naming} style={styles.naming} />
                    ) : (
                      <>
                      {several && desk.isEmpty(desk.page) ? (
                        <PageKinds
                          kind={waits ? 'photo' : 'words'}
                          kinds={[...(roomForPictures(state, maxPictures) > 0 ? (['photo'] as const) : []), 'words', ...(pollOffered && !poll ? (['poll'] as const) : [])]}
                          onKind={turnInto}
                        />
                      ) : null}
                      <ComposerBar
                        desk={desk}
                        onRemovePage={removePage}
                        uriOf={(id) => state.pictures.find((p) => p.id === id)?.localUri ?? null}
                        maxPages={maxPages}
                        noRoom={Math.min(roomForPictures(state, maxPictures), pageRoom) <= 0}
                        camera={!postsOff}
                        pollOffered={pollOffered}
                        pollOn={!!poll}
                        onPictures={() => void addPictures()}
                        onCamera={openCamera}
                        onPoll={openPoll}
                        onVoice={mic.start}
                        voiced={!!mic.voice}
                        onTurned={turned}
                        tags={
                          <TagsChip
                            tags={state.draft.tags ?? []}
                            onPress={() => {
                              Keyboard.dismiss();
                              setTagsOpen(true);
                            }}
                          />
                        }
                      />
                      </>
                    )}
                  </>
                )
              }
              rule={<ReplyRuleChip rule={rule} onPress={() => setRuleOpen(true)} />}
              count={{ counter: bodyCounter, max: maxBody }}
              postLabel={postLabel}
              posting={posting}
              postable={postable}
              whyDisabled={whyDisabled}
              day={
                plain
                  ? {
                      why: !dayText ? t('roj.make.empty') : [...dayText].length > ROJ_TEXT_MAX ? t('composer.dayLong', { max: formatNumber(ROJ_TEXT_MAX, locale) }) : null,
                      onPress: () => void toDay(),
                    }
                  : null
              }
              bottom={foot.bottom}
              behind={foot.behind}
              onPost={() => void submit()}
              onWhy={showWhy}
            />
          ) : null}
        </KeyboardFollow>
      </View>
      {plane ? <PaperPlane from={plane.from} colors={sheetColors} stage={plane.stage} onDone={flight.planeDone} /> : null}

      {cameraUp ? <PostCamera onPicture={tookPhoto} onDone={photoIn} onClose={closeCamera} onLibrary={cameraToLibrary} /> : null}

      <LeaveSheet visible={closing} isNew={mode === 'new'} onKeep={finish} onDelete={() => void deleteDraft()} onStay={stay} />

      {stickerPicture ? (
        <PictureStickers
          picture={stickerPicture}
          index={full.pictures.indexOf(stickerPicture)}
          total={full.pictures.length}
          // A post holds so many stickers in all, those on its other pictures counted.
          room={STICKERS_MAX - state.pictures.reduce((n, p) => n + (p === stickerPicture ? 0 : (p.stickers?.length ?? 0)), 0)}
          onDone={(stickers) => {
            patchPicture(stickerPicture.id, { stickers });
            setStickersFor(null);
          }}
        />
      ) : null}

      <SheetSlot>
        {altPicture ? (
          <AltSheet
            picture={altPicture}
            // On a page of its own it moves with the page.
            index={desk.album ? state.pictures.indexOf(altPicture) : 0}
            total={desk.album ? state.pictures.length : 1}
            onMove={(to) => placePicture(state.pictures.indexOf(altPicture), to)}
            onChange={(patchPic) => patchPicture(altPicture.id, patchPic)}
            onClose={() => setAltFor(null)}
          />
        ) : null}
      </SheetSlot>

      <ReplyRuleSheet visible={ruleOpen} value={rule} onChange={chooseRule} onClose={() => setRuleOpen(false)} />
      <TagsSheet
        visible={tagsOpen}
        value={state.draft.tags ?? []}
        onChange={(tags) => setState((s) => ({ ...s, draft: { ...s.draft, tags } }))}
        onClose={() => setTagsOpen(false)}
      />

      <OldDraftsSheet
        visible={draftsOpen}
        drafts={serverDrafts}
        onOpen={(d) => {
          setDraftsOpen(false);
          open(d, 'finish');
        }}
        onClose={() => setDraftsOpen(false)}
      />
    </GradientBackground>
  );
}

/** The writer's face beside the post. */
const FACE = 36;
/** How much of a poll shows under its question as that is typed: its name and the first choice, in points. */
const POLL_SHOWS = 116;

/** How wide the page is written on a screen wider than a phone's, in points. */
const COLUMN = 640;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // On a tablet or a wide window the composer keeps a reading width.
  column: { width: '100%', maxWidth: COLUMN, alignSelf: 'center' },
  who: { alignItems: 'center', gap: spacing.ms },
  // Margins alone: a phone's scroller takes these styles to a frame of its own round what it keeps at the top, and any
  // padding here would then be missing from the height the page measures (letters/usePaperScroll.ts).
  tools: { marginHorizontal: -spacing.md, marginTop: -spacing.xs, marginBottom: -spacing.ms },
  // Edge to edge, so what goes by under them is hidden across the whole page.
  toolsBand: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
  name: { flex: 1, minWidth: 0 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
  },
  // As tall as the tools whose place it takes, so nothing moves as a name is begun.
  naming: { paddingVertical: 0 },
  bannerText: { flex: 1, fontSize: typography.sizes.text },
  loading: { padding: spacing.lg, gap: spacing.md },
  body: { paddingHorizontal: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.xl, gap: spacing.md },
  hint: { fontSize: typography.sizes.text },
});
