import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, TextInput } from '../theme/Text';
import { useNavigation, usePreventRemove, type NavigationAction } from '@react-navigation/native';
import { Pressable, ReachReset } from '../theme/Pressable';
import { PressableScale, heldDim } from '../theme/MotionParts';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { ToggleRow } from '../theme/Toggle';
import * as ImagePicker from 'expo-image-picker';
import {
  DEFAULT_PAPER,
  PICTURE_CHECKS_PATH,
  POST_ALT_MAX,
  POST_BODY_MAX_PLUS,
  SLIDESHOW_MAX_PICTURES_PLUS,
  STICKERS_MAX,
  canPost,
  checksLeftOf,
  derivePostType,
  limitConcurrency,
  postBodyMax,
  postTextLength,
  slideshowMaxPictures,
  type LetterDecor,
  type LetterPaper,
  type PictureCheckAllowance,
  type PictureRejection,
  type WrittenPostType,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useCanBuy } from '../checkout/CheckoutProvider';
import { isKnownAdult, isPlusMember } from '../gifts/nudges';
import { formatNumber } from '../i18n/format';
import type { ComposeStart, RootNavigation } from '../navigation/rootStack';
import { useHardwareBack } from '../navigation/hardwareBack';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { ClayButton, GradientBackground } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { useDirection } from '../reports/direction';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useScreenTopInset } from '../navigation/tabBarLayout';
import { Skeleton, SkeletonLines } from '../theme/Skeleton';
import type { DeviceStore } from '../keyboard/deviceStore';
import {
  createWrittenPost,
  getWrittenPost,
  listServerDrafts,
  publishWrittenPost,
  updateWrittenPost,
  type ComposerPost,
} from './api';
import { clearDraft, dropPicture, keepPicture, loadDraft, pictureExists, saveDraft } from './drafts';
import { accountLimitOf, describePostError } from './errors';
import { SendErrorNotice } from '../reports/SendError';
import { HeldNotice, useAccountHeld } from '../reports/HeldNotice';
import { ParentalNote } from '../parental/ParentalNote';
import { useParentalOff } from '../parental/supervision';
import type { ApiError } from '../api/types';
import { postSaved } from './postSaved';
import {
  FIELD_MAX,
  counterFor,
  drawnOrNoted,
  editablePictures,
  emptyComposer,
  fromPost,
  fromStoredDraft,
  hasChanges,
  isEmptyComposerDraft,
  movePicture,
  pictureId,
  postContent,
  roomForPictures,
  toPostRequest,
  toStoredDraft,
  toUpdateRequest,
  withPictureStickers,
  withPictures,
  type ComposerPicture,
  type ComposerState,
} from './model';
import { uploadPicture } from './upload';
import { haptic } from '../feedback/haptics';
import { PictureRefusal } from '../pictures/PictureReview';
import { PostCamera } from './PostCamera';
import { CaptionStrip, PrintPager, PrintRow } from './PostPrints';
import { PictureStickers } from './PictureStickers';
import { EMPTY_DRAWING, type Drawing } from '../letters/paperKit';
import { PaperDesk, decorOf, drawingFrom, placedFrom, type DeskWords, type Placed } from '../letters/PaperDesk';
import { paperStickers, stuckFrom, type Stuck } from '../letters/stickerKit';
import { usePaperScroll } from '../letters/usePaperScroll';
import { useSheetColors } from '../letters/PaperSheet';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { timing } from '../theme/animate';
import { PaperPlane, type PlaneStage } from './PaperPlane';

/** Pictures uploading at once; the rest of a slideshow waits its turn. */
const UPLOADS_AT_ONCE = 3;
/** How long a sheet may take to say where it is before it goes without the plane, and the longest a flight or an unfold may take. */
const MEASURE_WAIT_MS = 250;
const PLANE_WAIT_MS = 3500;

/** A picture somebody picked, before it is kept and uploaded; its size when the picker or camera says it. */
export interface PickedPicture {
  uri: string;
  contentType: string;
  width?: number;
  height?: number;
}

/** What the desk says of a post's notes and tools, where a letter's words would not fit. */
const POST_WORDS: DeskWords = {
  tools: 'composer.paper.tools',
  notesFull: 'composer.paper.notesFull',
  noteLink: 'composer.paper.noteLink',
  noteContact: 'composer.paper.noteContact',
  stickersFull: 'composer.paper.stickersFull',
};

const KINDS: ReadonlyArray<{ type: WrittenPostType; label: TranslationKey }> = [
  { type: 'gotin', label: 'civak.kind.saying' },
  { type: 'story', label: 'civak.kind.story' },
  { type: 'poem', label: 'civak.kind.poem' },
];

/** The type a picture's file most likely is; the server reads the bytes and decides. */
function typeOf(uri: string): string {
  const ext = /\.([a-z0-9]+)(?:\?|$)/i.exec(uri)?.[1]?.toLowerCase();
  if (ext === 'gif') return 'image/gif';
  return ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'application/octet-stream';
}

/**
 * The photo library, several at once, in the order tapped. No permission is asked first: the system picker runs outside
 * the app and hands back only the chosen pictures, and asking would block anyone who said no.
 */
async function pickFromLibrary(room: number): Promise<PickedPicture[]> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: room > 1,
    selectionLimit: room,
    orderedSelection: true,
    quality: 0.9,
  });
  if (picked.canceled) return [];
  return picked.assets.slice(0, room).map((a) => ({ uri: a.uri, contentType: a.mimeType ?? typeOf(a.uri), width: a.width, height: a.height }));
}

/**
 * Writing a post. Without pictures it is written on a sheet of paper as a letter is (letters/PaperDesk.tsx): a face to
 * type in, a pen to draw with, notes to stick on and a paper to choose. With pictures (ten, or thirty with Hevalo+,
 * uploading while you write) they lie as instant prints with the caption on a strip of the paper under them
 * (PostPrints.tsx); a drawing cannot go over pictures, so adding pictures to one asks first. A title, the kind of post
 * and a source are there when wanted, and Cancel and Post sit at the top, clear of the keyboard. It opens for a new post (its draft kept on this phone, drafts.ts), for editing your own post (`postId`), or
 * to finish a draft an older app saved on the server. `@kurda/shared` post-composer, which the API runs too, decides
 * what may be posted, so Post is enabled exactly when the server would accept it.
 *
 * Pictures chosen together set aside the day's checks they need first, all or none, so the daily limit never leaves a
 * slideshow half uploaded; they then upload a few at a time. A picture is moved by holding its small print and dragging,
 * by a screen reader's actions, or from its details. At everyone's limit, a known adult the checkout lets buy is told Hevalo+
 * members can add more.
 */
export function ComposeScreen({
  postId,
  onExit,
  pick = pickFromLibrary,
  upload = uploadPicture,
  store,
  startWithPictures = false,
  start,
  asMeme = false,
}: {
  postId?: string;
  /** Open the photo library as it opens: the way in from "Choose a picture". */
  startWithPictures?: boolean;
  /** A new post opened on the camera, or with the words ready to type: the ways in from the "+" (PostChooser). */
  start?: ComposeStart;
  /** Pictures added make a meme to start with (from Memes); the switch can still turn it off. */
  asMeme?: boolean;
  onExit: () => void;
  pick?: (room: number) => Promise<PickedPicture[]>;
  upload?: typeof uploadPicture;
  /** Where the draft is kept; this phone's storage when left out. */
  store?: DeviceStore;
}): React.JSX.Element {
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
  const topInset = useScreenTopInset();

  const [mode, setMode] = useState<'new' | 'edit' | 'finish'>(postId ? 'edit' : 'new');
  const [original, setOriginal] = useState<ComposerPost | null>(null);
  const [state, setState] = useState<ComposerState>(() => emptyComposer());
  const [ready, setReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [showTitle, setShowTitle] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** A limit on the account: said with the way to Account standing (reports/SendError). */
  const [refusal, setRefusal] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [altFor, setAltFor] = useState<string | null>(null);
  // The picture open large to stick stickers on.
  const [stickersFor, setStickersFor] = useState<string | null>(null);
  const [serverDrafts, setServerDrafts] = useState<ComposerPost[]>([]);
  const [draftsOpen, setDraftsOpen] = useState(false);
  // The camera over the composer; never for an account that may not post, which is told why instead.
  const [shooting, setShooting] = useState(start === 'camera' && !postId);
  const cameraUp = shooting && !held && !postsOff;
  const took = useRef(false);

  // The paper a post without pictures is written on, and what is drawn and stuck on it; a post with pictures keeps
  // only its colour and face, for the caption, and each picture its own stickers. Kept apart from the draft while
  // writing, and joined to it (`full`) to save and to send. Stickers on the paper wait unsent under pictures.
  const [paper, setPaper] = useState<LetterPaper>(DEFAULT_PAPER);
  // A written post leaves as a paper plane (PaperPlane.tsx): the sheet it is folded from, where it was on screen and
  // how far it has got, the desk faded while it is away, and what to do once it has flown.
  const sheetRef = useRef<View>(null);
  const sheetColors = useSheetColors(paper);
  const reduce = useReducedMotion();
  const window = useWindowDimensions();
  const [plane, setPlane] = useState<{ from: { x: number; y: number; width: number; height: number }; stage: PlaneStage } | null>(null);
  const deskFade = useRef(new Animated.Value(1)).current;
  const afterFlight = useRef<(() => void) | null>(null);
  const [drawing, setDrawing] = useState<Drawing>(EMPTY_DRAWING);
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [stuck, setStuck] = useState<Stuck[]>([]);
  const decor = useMemo(() => decorOf(paper, drawing, placed, stuck), [paper, drawing, placed, stuck]);
  const full = useMemo<ComposerState>(() => withPictureStickers({ ...state, draft: { ...state.draft, decor } }), [state, decor]);
  /** Puts a kept or posted paper back on the desk, its drawing replayed so it can be undone as it was made. */
  const restorePaper = (kept: LetterDecor | null | undefined): void => {
    setPaper(kept?.paper ?? DEFAULT_PAPER);
    setDrawing(drawingFrom(kept?.strokes ?? []));
    setPlaced(placedFrom(kept?.notes ?? []));
    setStuck(stuckFrom(paperStickers(kept?.stickers)));
  };
  /** A drawing the check refused, said under the sheet with the way to ask a person. */
  const [drawingRefused, setDrawingRefused] = useState<PictureRejection | null>(null);
  const page = usePaperScroll();
  // The print in front, and whether a small print is being dragged, which holds the page still.
  const [shown, setShown] = useState(0);
  const [dragging, setDragging] = useState(false);

  /*
   * Pictures and a drawing cannot share a post, so adding pictures to a sheet with something drawn or stuck on it asks
   * first: keep the drawing, or let it go and add them. Nothing is dropped without the writer saying so.
   */
  const [asking, setAsking] = useState(false);
  const afterAsking = useRef<(() => void) | null>(null);
  const drawnNow = useRef(false);
  drawnNow.current = drawnOrNoted(decor);
  const unlessDrawn = useCallback((then: () => void) => {
    if (!drawnNow.current) return then();
    afterAsking.current = then;
    Keyboard.dismiss();
    setAsking(true);
  }, []);
  const keepDrawing = () => {
    afterAsking.current = null;
    setAsking(false);
  };
  const dropDrawing = () => {
    setAsking(false);
    setDrawing(EMPTY_DRAWING);
    setPlaced([]);
    drawnNow.current = false;
    const then = afterAsking.current;
    afterAsking.current = null;
    then?.();
  };

  // Hevalo+ now gives the bigger slideshow and longer text; a post made with it keeps both if membership has ended since.
  const member = isPlusMember(user);
  const maxPictures = Math.max(slideshowMaxPictures(member), original ? editablePictures(original).length : 0);
  const maxBody = Math.max(postBodyMax(member), original ? postTextLength(original.body) : 0);
  const maxRef = useRef(maxPictures);
  maxRef.current = maxPictures;

  const bodyRef = useRef<TextInput>(null);
  const titleRef = useRef<TextInput>(null);
  const sourceRef = useRef<TextInput>(null);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  // Pictures.

  const patchPicture = useCallback((id: string, patch: Partial<ComposerPicture>) => {
    if (!alive.current) return;
    setState((s) => ({ ...s, pictures: s.pictures.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  }, []);

  const queue = useMemo(() => limitConcurrency(UPLOADS_AT_ONCE), []);
  const startUpload = useCallback(
    async (picture: Pick<ComposerPicture, 'id' | 'localUri' | 'ownWork'>) => {
      if (!picture.localUri) return;
      patchPicture(picture.id, { status: 'uploading', progress: 0, error: null, mediaKey: null, review: undefined, rejection: null });
      const res = await queue(() =>
        upload(
          client,
          { uri: picture.localUri!, contentType: typeOf(picture.localUri!), ownWork: picture.ownWork },
          t,
          (progress) => patchPicture(picture.id, { progress }),
          undefined,
          locale,
        ),
      );
      if (res.ok) {
        patchPicture(picture.id, {
          status: 'done',
          progress: 1,
          mediaKey: res.mediaKey,
          review: res.review,
          // The stored picture's own shape, which its stickers are laid out on.
          ...(res.width && res.height ? { aspect: res.width / res.height } : {}),
          // The web build's picked file lives only as long as the tab; the uploaded copy outlasts it, unless it is held,
          // when its link is private and lasts minutes.
          ...(Platform.OS === 'web' && res.url && res.review === 'clear' ? { localUri: res.url } : {}),
        });
      } else patchPicture(picture.id, { status: 'failed', error: res.error, rejection: res.rejection ?? null });
    },
    [client, t, locale, upload, patchPicture, queue],
  );

  /** Pictures chosen or taken: the day's checks for them, then each kept on the phone and uploaded. */
  const addPicked = useCallback(async (chosen: PickedPicture[]): Promise<void> => {
    // A photo taken over a drawing (a draft brought back under the camera) waits for the writer to choose.
    if (drawnNow.current) return unlessDrawn(() => void addPicked(chosen));
    // The server takes no GIFs, so they are left out here, before they spend a daily check or fail an upload.
    const picked = chosen.filter((p) => p.contentType !== 'image/gif' && typeOf(p.uri) !== 'image/gif');
    if (picked.length < chosen.length && alive.current) setNotice(t('composer.noGif'));
    if (picked.length === 0) return;
    // The day's checks for all of them, or none are added: a slideshow is never left half uploaded by the limit.
    const checks = await client.post<PictureCheckAllowance>(PICTURE_CHECKS_PATH, { count: picked.length });
    const left = checks.ok ? null : checksLeftOf(checks.error.details);
    if (!checks.ok && checks.error.status === 429 && left !== null) {
      if (alive.current) setNotice(left > 0 ? t('composer.checksLeft', { count: left }) : t('composer.checksNone'));
      return;
    }
    for (const p of picked) {
      const localUri = await keepPicture(p.uri);
      const picture: ComposerPicture = {
        id: pictureId(),
        mediaKey: null,
        localUri,
        altText: '',
        ownWork: true,
        status: 'uploading',
        progress: 0,
        error: null,
        existing: false,
        ...(p.width && p.height ? { aspect: p.width / p.height } : {}),
      };
      setState((s) =>
        s.pictures.length >= maxRef.current
          ? s
          : { draft: asMeme ? { ...s.draft, meme: true } : s.draft, pictures: [...s.pictures, picture] },
      );
      void startUpload(picture);
      // The new print comes to the front.
      setShown(Number.MAX_SAFE_INTEGER);
    }
  }, [startUpload, t, asMeme, client, unlessDrawn]);

  const addPictures = useCallback(async () => {
    const room = roomForPictures(state, maxPictures);
    if (room === 0) {
      setNotice(t('composer.error.tooManyPictures', { max: maxPictures }));
      return;
    }
    setNotice(null);
    await addPicked((await pick(room)).slice(0, room));
  }, [pick, addPicked, state, t, maxPictures]);

  /** Moves a picture, and tells a screen reader where it went. */
  const placePicture = useCallback(
    (from: number, to: number) => {
      setState((s) => movePicture(s, from, to));
      AccessibilityInfo.announceForAccessibility?.(t('composer.movedTo', { n: to + 1, total: state.pictures.length }));
    },
    [t, state.pictures.length],
  );

  const removePicture = useCallback(
    (id: string) => {
      const gone = state.pictures.find((p) => p.id === id);
      setState((s) => {
        const pictures = s.pictures.filter((p) => p.id !== id);
        // A meme is a post with pictures; with the last one gone, it is a post again.
        return { draft: { ...s.draft, meme: s.draft.meme && pictures.length > 0 }, pictures };
      });
      if (gone && !gone.existing) void dropPicture(gone.localUri);
    },
    [state.pictures],
  );

  // Loading.

  useEffect(() => {
    let active = true;
    void (async () => {
      if (postId) {
        const res = await getWrittenPost(client, postId);
        if (!active) return;
        if (!res.ok) {
          setLoadFailed(true);
          return;
        }
        open(res.data, 'edit');
        return;
      }
      // A new post: this phone's draft, and any left on the server by an older app.
      const [draft, drafts] = await Promise.all([
        user ? loadDraft(user.id, store) : Promise.resolve(null),
        listServerDrafts(client),
      ]);
      if (!active) return;
      if (drafts.ok) setServerDrafts(drafts.data.posts);
      if (draft) {
        const restored = fromStoredDraft(draft);
        const pictures: ComposerPicture[] = [];
        for (const p of restored.pictures) {
          // A kept file the phone has since lost cannot come back.
          if (p.status === 'done' || (await pictureExists(p.localUri))) pictures.push(p);
        }
        if (!active) return;
        // A photo the camera took while the draft was loading joins the draft's pictures.
        setState((s) => ({ draft: restored.draft, pictures: [...pictures, ...s.pictures] }));
        restorePaper(restored.draft.decor);
        setShowTitle(!!restored.draft.title.trim() || (restored.draft.type !== null && restored.draft.type !== 'gotin'));
        setShowSource(!!restored.draft.sourceCredit.trim());
        for (const p of pictures) if (p.status === 'uploading') void startUpload(p);
      }
      setReady(true);
    })();
    return () => {
      active = false;
    };
    // Once, on opening.
  }, []);

  // "Choose a picture" opens the library once, a moment after the composer has finished coming up, since a phone will
  // not show one screen over another still on its way in.
  const pickedOnOpen = useRef(false);
  const addPicturesNow = useRef(addPictures);
  addPicturesNow.current = addPictures;
  useEffect(() => {
    if (!startWithPictures || !ready || mode !== 'new' || held || postsOff || pickedOnOpen.current) return;
    const timer = setTimeout(() => {
      pickedOnOpen.current = true;
      unlessDrawn(() => void addPicturesNow.current());
    }, 350);
    return () => clearTimeout(timer);
  }, [startWithPictures, ready, mode, held, postsOff, unlessDrawn]);

  // "Write" from the "+" puts the cursor in the words once the composer is in, as the library waits above.
  useEffect(() => {
    if (start !== 'write' || !ready || mode !== 'new') return;
    const timer = setTimeout(() => bodyRef.current?.focus(), 350);
    return () => clearTimeout(timer);
  }, [start, ready, mode]);

  /** Load a post into the composer, to edit it or to finish an old draft. */
  const open = (post: ComposerPost, as: 'edit' | 'finish') => {
    const next = fromPost(post);
    setOriginal(post);
    setMode(as);
    setState(next);
    // A post opens on its own paper, with its drawing and notes.
    restorePaper(post.decor);
    setShowTitle(!!post.title);
    setShowSource(!!post.sourceCredit);
    setReady(true);
  };

  // The draft is saved a moment after each change, for a new post only. Once the post is up or the draft deleted, a
  // pending save would write it straight back as a draft (with used picture keys), so both cancel it first.
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const discarded = useRef(false);
  useEffect(() => {
    if (!ready || mode !== 'new' || !user || discarded.current) return;
    const timer = setTimeout(() => {
      saveTimer.current = null;
      if (!discarded.current) void saveDraft(user.id, toStoredDraft(full), store);
    }, 500);
    saveTimer.current = timer;
    return () => clearTimeout(timer);
  }, [ready, mode, full, user, store]);

  /** No more saving: the draft is done with. */
  const forgetDraft = async () => {
    discarded.current = true;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (user) await clearDraft(user.id, store);
  };

  // What can be posted.

  const draft = withPictures(full);
  const check = canPost(postContent(draft), { maxPictures, maxBody });
  const uploading = state.pictures.some((p) => p.status === 'uploading');
  const failedPicture = state.pictures.some((p) => p.status === 'failed');
  const patch = original ? toUpdateRequest(original, full) : null;
  const changed = mode === 'new' ? !isEmptyComposerDraft(toStoredDraft(full)) : hasChanges(patch);
  const kind = derivePostType(state.draft);
  const hasContent = !!state.draft.body.trim() || !!state.draft.title.trim() || state.pictures.length > 0 || drawnOrNoted(decor);
  // With pictures the post is its prints and a caption; without, a sheet of paper.
  const prints = state.pictures.length > 0;
  const front = Math.min(shown, Math.max(0, state.pictures.length - 1));
  // A drawing goes up only on a post without pictures; its checks are the day's picture checks.
  const drawn = !prints && drawing.strokes.length > 0;
  const postable =
    !held && check.ok && !uploading && !failedPicture && !posting && !plane && (mode === 'new' ? true : mode === 'finish' || hasChanges(patch));

  const setDraftField = (field: 'title' | 'body' | 'sourceCredit', value: string) =>
    setState((s) => ({ ...s, draft: { ...s.draft, [field]: value } }));

  const chooseKind = (type: WrittenPostType) => {
    setState((s) => ({ ...s, draft: { ...s.draft, type } }));
    if (type !== 'gotin') {
      setShowTitle(true);
      setTimeout(() => titleRef.current?.focus(), 50);
    }
  };

  const toggleTitle = () => {
    if (!showTitle) {
      setShowTitle(true);
      setTimeout(() => titleRef.current?.focus(), 50);
    } else if (!state.draft.title.trim() && kind === 'gotin') {
      setShowTitle(false);
    } else {
      titleRef.current?.focus();
    }
  };

  const toggleSource = () => {
    if (!showSource) {
      setShowSource(true);
      setTimeout(() => sourceRef.current?.focus(), 50);
    } else if (!state.draft.sourceCredit.trim()) {
      setShowSource(false);
    } else {
      sourceRef.current?.focus();
    }
  };

  // Posting and leaving.

  /*
   * Anything else closing the composer while something is written (a link, a tapped notification) asks as Cancel does,
   * then goes on where it was headed. The composer's own ways out are let through.
   */
  const [headedTo, setHeadedTo] = useState<NavigationAction | null>(null);
  const leaving = useRef(false);
  usePreventRemove(changed && ready, ({ data }) => {
    if (leaving.current) return navigation.dispatch(data.action);
    setHeadedTo(data.action);
    setClosing(true);
  });
  const leave = useCallback(() => {
    leaving.current = true;
    setClosing(false);
    if (headedTo) navigation.dispatch(headedTo);
    else onExit();
  }, [headedTo, navigation, onExit]);
  const stay = () => {
    setClosing(false);
    setHeadedTo(null);
  };

  const submit = async () => {
    if (!postable) return;
    setPosting(true);
    setError(null);
    setRefusal(null);
    setDrawingRefused(null);
    // A sheet going out, not an edit being saved, folds into a plane while it goes; the part of it on screen is what
    // the plane is folded from.
    let flying = false;
    if (mode !== 'edit' && !prints && !reduce && sheetRef.current) {
      const from = await new Promise<{ x: number; y: number; width: number; height: number } | null>((resolve) => {
        if (!sheetRef.current) return resolve(null);
        // A sheet that cannot be measured at once just goes without the plane.
        const late = setTimeout(() => resolve(null), MEASURE_WAIT_MS);
        sheetRef.current.measureInWindow((x, y, width, height) => {
          clearTimeout(late);
          const top = Math.max(y, 0);
          const bottom = Math.min(y + height, window.height);
          resolve(width > 0 && bottom - top > 40 ? { x, y: top, width, height: bottom - top } : null);
        });
      });
      if (from && alive.current) {
        flying = true;
        Keyboard.dismiss();
        setPlane({ from, stage: 'fold' });
        timing(deskFade, 0, 200).start();
      }
    }
    let res;
    if (mode === 'new') {
      const request = toPostRequest(draft);
      if (!request) {
        setPosting(false);
        if (flying) setPlane((p) => p && { ...p, stage: 'back' });
        return;
      }
      res = await createWrittenPost(client, request);
    } else {
      const id = original!.id;
      res = patch && Object.keys(patch).length > 0 ? await updateWrittenPost(client, id, patch) : { ok: true as const, data: original! };
      if (res.ok && mode === 'finish') res = await publishWrittenPost(client, id);
    }
    if (!alive.current) return;
    setPosting(false);
    if (!res.ok) {
      // It did not go out and the post is still here to send: felt as an error, and the plane unfolds onto the desk.
      haptic('error');
      if (flying) setPlane((p) => p && { ...p, stage: 'back' });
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
    }
    if (mode === 'edit') postSaved(res.data);
    if (flying && alive.current) {
      afterFlight.current = leave;
      setPlane((p) => p && { ...p, stage: 'fly' });
    } else leave();
  };

  const planeDone = useCallback(
    (stage: PlaneStage) => {
      if (stage === 'fly') {
        const next = afterFlight.current;
        afterFlight.current = null;
        next?.();
        return;
      }
      deskFade.setValue(1);
      setPlane(null);
    },
    [deskFade],
  );
  // However the plane's animation goes, the composer closes once the post is in, and the desk comes back when it is not.
  const planeStage = plane?.stage;
  useEffect(() => {
    if (planeStage !== 'fly' && planeStage !== 'back') return;
    const stuck = setTimeout(() => planeDone(planeStage), PLANE_WAIT_MS);
    return () => clearTimeout(stuck);
  }, [planeStage, planeDone]);

  const requestClose = useCallback(() => {
    if (posting || plane) return true;
    if (changed && ready) setClosing(true);
    else leave();
    return true;
  }, [changed, ready, posting, plane, leave]);

  // The camera's ways out. Shut with nothing taken from the "+", it was the whole errand: back to where it began.
  const closeCamera = useCallback(() => {
    if (start === 'camera' && !took.current && !changed) leave();
    else setShooting(false);
  }, [start, changed, leave]);
  const openCamera = () => {
    Keyboard.dismiss();
    setNotice(null);
    setShooting(true);
  };
  const tookPhoto = useCallback(
    (picture: PickedPicture) => {
      took.current = true;
      setNotice(null);
      void addPicked([picture]);
    },
    [addPicked],
  );
  // The print is in the post: the words come next, so the cursor waits under it for a caption.
  const photoIn = useCallback(() => {
    setShooting(false);
    setTimeout(() => bodyRef.current?.focus(), 50);
  }, []);
  const cameraToLibrary = useCallback(() => {
    setShooting(false);
    void addPictures();
  }, [addPictures]);

  // Android's back asks too rather than dropping an edit, only while the composer is in front; over it, the camera goes.
  useHardwareBack(cameraUp ? closeCamera : requestClose);

  const deleteDraft = async () => {
    setClosing(false);
    await forgetDraft();
    for (const p of state.pictures) void dropPicture(p.localUri);
    leave();
  };

  // Drawing.

  const bodyCounter = counterFor(state.draft.body, maxBody);
  const titleCounter = counterFor(state.draft.title, FIELD_MAX.title);
  const sourceCounter = counterFor(state.draft.sourceCredit, FIELD_MAX.sourceCredit);
  const titleMissing = !check.ok && check.problem.code === 'TITLE_REQUIRED' && (state.draft.type === 'story' || state.draft.type === 'poem');
  const postLabel = mode === 'edit' ? t('composer.save') : mode === 'finish' ? t('composer.publish') : t('post.button');
  const altPicture = state.pictures.find((p) => p.id === altFor) ?? null;
  const stickerPicture = state.pictures.find((p) => p.id === stickersFor) ?? null;

  return (
    <GradientBackground>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        accessibilityElementsHidden={cameraUp}
        importantForAccessibility={cameraUp ? 'no-hide-descendants' : 'auto'}
        aria-hidden={cameraUp}
      >
        <View style={[styles.top, styles.column, { flexDirection: dir.row, paddingTop: topInset }]}>
          <Pressable
            onPress={requestClose}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
            style={({ pressed }) => [styles.cancel, pressed && heldDim]}
            // The way out stands alone at the bar's start, as a back button does, and reaches past every edge.
            reach="open"
          >
            <Text style={[styles.cancelText, { color: colors.textPrimary }]}>{t('common.cancel')}</Text>
          </Pressable>
          <View style={styles.heading}>
            <Text style={[styles.headingText, { color: colors.textPrimary }]} accessibilityRole="header" numberOfLines={1}>
              {mode === 'edit' ? t('composer.editTitle') : mode === 'finish' ? t('composer.finishTitle') : t('composer.newTitle')}
            </Text>
            {ready && !held && !postsOff ? <BodyCount counter={bodyCounter} max={maxBody} /> : null}
          </View>
          <ClayButton label={postLabel} tone="primary" busy={posting} disabled={!postable} onPress={() => void submit()} style={styles.post} />
        </View>

        <SendErrorNotice error={refusal} onDismiss={() => setRefusal(null)} style={styles.column} heldShownBeside />
        {error ? (
          <View style={[styles.banner, styles.column, { flexDirection: dir.row, backgroundColor: colors.dangerFill }]} accessibilityLiveRegion="assertive" accessibilityRole="alert">
            <Icon name="alert" size={18} color={colors.danger} />
            <Text style={[styles.bannerText, dir.text, { color: colors.textPrimary }]}>{error}</Text>
          </View>
        ) : null}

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
            {held ? <HeldNotice /> : <ParentalNote />}
          </View>
        ) : (
          <ScrollView
            {...page.scroll}
            scrollEnabled={page.scroll.scrollEnabled && !dragging}
            contentContainerStyle={[styles.body, styles.column]}
            keyboardShouldPersistTaps="handled"
          >
            {mode === 'new' && serverDrafts.length > 0 && !hasContent ? (
              <PressableScale
                onPress={() => setDraftsOpen(true)}
                accessibilityRole="button"
                style={[styles.oldDrafts, { flexDirection: dir.row, backgroundColor: colors.glassFill }]}
              >
                <Icon name="pencil" size={18} tone="primary" />
                <Text style={[styles.oldDraftsText, { color: colors.textPrimary }]}>
                  {t('composer.oldDrafts', { count: serverDrafts.length })}
                </Text>
                <View style={dir.flip}>
                  <Icon name="chevron-right" size={16} color={colors.textSecondary} />
                </View>
              </PressableScale>
            ) : null}

            {showTitle ? (
              <View>
                <TextInput
                  ref={titleRef}
                  value={state.draft.title}
                  onChangeText={(v) => setDraftField('title', v)}
                  placeholder={t('composer.titlePlaceholder')}
                  placeholderTextColor={colors.textSecondary}
                  accessibilityLabel={t('composer.titleLabel')}
                  style={[styles.titleInput, dir.free, { color: colors.textPrimary }]}
                  returnKeyType="next"
                  onSubmitEditing={() => bodyRef.current?.focus()}
                />
                {titleMissing ? (
                  // A hint while the title is still to come, not an error: nothing has gone wrong yet.
                  <Text style={[styles.fieldNote, { color: colors.textSecondary }]}>{t('composer.error.titleRequired')}</Text>
                ) : null}
                {titleCounter.show ? <Counter counter={titleCounter} /> : null}
              </View>
            ) : null}

            {prints ? (
              <>
                <PrintPager
                  pictures={state.pictures}
                  shown={front}
                  onShown={setShown}
                  onRemove={removePicture}
                  onDescribe={setAltFor}
                  onRetry={(p) => void startUpload(p)}
                  onMove={placePicture}
                  onStickers={(id) => {
                    Keyboard.dismiss();
                    setStickersFor(id);
                  }}
                />
                <CaptionStrip
                  body={state.draft.body}
                  onBody={(v) => setDraftField('body', v)}
                  paper={paper}
                  onPaper={setPaper}
                  label={t('composer.bodyLabel')}
                  placeholder={t('composer.captionPlaceholder')}
                  inputRef={bodyRef}
                />
                <View style={[styles.picturesHead, { flexDirection: dir.row }]}>
                  <Text
                    style={[styles.pictureCount, { color: colors.textPrimary }]}
                    accessibilityLabel={t('composer.pictureCountLabel', { count: state.pictures.length, max: maxPictures })}
                    testID="composer-picture-count"
                  >
                    {t('composer.pictureCount', { count: state.pictures.length, max: maxPictures })}
                  </Text>
                  {state.pictures.length > 1 ? (
                    <Text style={[styles.hint, styles.picturesHint, { color: colors.textSecondary, textAlign: dir.rtl ? 'left' : 'right' }]}>
                      {t('composer.reorderHint')}
                    </Text>
                  ) : null}
                </View>
                {state.pictures.length > 1 ? (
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
              <Animated.View style={{ opacity: deskFade }}>
              <PaperDesk
                label={t('composer.bodyLabel')}
                fieldLabel={t('composer.bodyLabel')}
                hint={t('composer.paper.hint')}
                placeholder={t('composer.placeholder')}
                body={state.draft.body}
                onBody={(v) => setDraftField('body', v)}
                paper={paper}
                onPaper={setPaper}
                drawing={drawing}
                onDrawing={setDrawing}
                placed={placed}
                onPlaced={setPlaced}
                stuck={stuck}
                onStuck={setStuck}
                canDraw
                maxLength={maxBody + 200}
                autoFocus={mode === 'new' && start !== 'camera'}
                host={page.host}
                words={POST_WORDS}
                inputRef={bodyRef}
                sheetRef={sheetRef}
                testID="composer-paper"
              />
              </Animated.View>
            )}
            {drawingRefused ? <PictureRefusal rejection={drawingRefused} testID="composer-drawing-refused" /> : null}
            {bodyCounter.left <= 0 && maxBody < POST_BODY_MAX_PLUS && !member && isKnownAdult(user) && canBuyPlus ? (
              // As with pictures: a calm word at the limit, only to a known adult whom the checkout lets buy.
              <View style={[styles.plusLine, { flexDirection: dir.row }]} testID="composer-plus-longer">
                <Text style={[styles.hint, styles.plusText, dir.text, { color: colors.textSecondary }]}>
                  {t('composer.plusLonger', { max: formatNumber(POST_BODY_MAX_PLUS, locale) })}
                </Text>
                <Pressable
                  onPress={() => navigation.navigate('Plus')}
                  accessibilityRole="link"
                  style={({ pressed }) => [styles.plusLink, pressed && heldDim]}
                >
                  <Text style={[styles.plusLinkText, { color: colors.primary }]}>{t('composer.plusMoreLink')}</Text>
                </Pressable>
              </View>
            ) : null}
            {state.pictures.length >= maxPictures && !member && isKnownAdult(user) && canBuyPlus ? (
              // A calm word at the limit, only to a known adult whom the checkout lets buy.
              <View style={[styles.plusLine, { flexDirection: dir.row }]} testID="composer-plus-more">
                <Text style={[styles.hint, styles.plusText, dir.text, { color: colors.textSecondary }]}>
                  {t('composer.plusMore', { max: SLIDESHOW_MAX_PICTURES_PLUS })}
                </Text>
                <Pressable
                  onPress={() => navigation.navigate('Plus')}
                  accessibilityRole="link"
                  style={({ pressed }) => [styles.plusLink, pressed && heldDim]}
                >
                  <Text style={[styles.plusLinkText, { color: colors.primary }]}>{t('composer.plusMoreLink')}</Text>
                </Pressable>
              </View>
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

            {hasContent ? (
              <View style={styles.kinds}>
                <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>
                  {t('composer.kind')}
                </Text>
                <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('composer.kind')}>
                  {KINDS.map((k) => {
                    const on = kind === k.type;
                    return (
                      <Pressable
                        key={k.type}
                        onPress={() => chooseKind(k.type)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={t(k.label)}
                        style={({ pressed }) => [styles.chip, { backgroundColor: on ? colors.pickedFill : colors.controlTrack }, pressed && heldDim]}
                      >
                        <Text style={[styles.chipText, { color: on ? colors.pickedInk : colors.textPrimary }]}>{t(k.label)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {state.pictures.length > 0 ? (
              <SwitchCard
                title={t('composer.meme')}
                hint={t('composer.memeHint')}
                value={state.draft.meme}
                onValueChange={(meme) => setState((s) => ({ ...s, draft: { ...s.draft, meme } }))}
              />
            ) : null}

            {showSource ? (
              <View>
                <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>{t('composer.sourceLabel')}</Text>
                <TextInput
                  ref={sourceRef}
                  value={state.draft.sourceCredit}
                  onChangeText={(v) => setDraftField('sourceCredit', v)}
                  placeholder={t('composer.sourcePlaceholder')}
                  placeholderTextColor={colors.textSecondary}
                  accessibilityLabel={t('composer.sourceLabel')}
                  style={[styles.sourceInput, dir.free, { color: colors.textPrimary, backgroundColor: colors.controlTrack }]}
                />
                {sourceCounter.show ? <Counter counter={sourceCounter} /> : null}
              </View>
            ) : null}

            {notice ? <Text style={[styles.hint, { color: colors.textSecondary }]}>{notice}</Text> : null}
          </ScrollView>
        )}

        {ready && !held ? (
          <View style={[styles.toolbarWrap, { borderTopColor: colors.separator }]}>
            <Text style={[styles.copyHint, styles.column, { color: colors.textSecondary }]}>{t('composer.copyHint')}</Text>
            <View style={[styles.toolbar, styles.column, { flexDirection: dir.row }]}>
              <Tool
                icon="image"
                label={t('composer.addPicture')}
                disabled={roomForPictures(state, maxPictures) === 0}
                onPress={() => unlessDrawn(() => void addPictures())}
              />
              {postsOff ? null : (
                <Tool icon="camera" label={t('postCamera.take')} disabled={roomForPictures(state, maxPictures) === 0} onPress={() => unlessDrawn(openCamera)} />
              )}
              <Tool icon="text-t" label={t('composer.addTitle')} on={showTitle} onPress={toggleTitle} />
              <Tool icon="quotes" label={t('composer.addSource')} on={showSource} onPress={toggleSource} />
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
      {plane ? <PaperPlane from={plane.from} colors={sheetColors} stage={plane.stage} onDone={planeDone} /> : null}

      {cameraUp ? <PostCamera onPicture={tookPhoto} onDone={photoIn} onClose={closeCamera} onLibrary={cameraToLibrary} /> : null}

      {/* Leaving with something written: keep it, throw it away, or stay. */}
      <Modal visible={closing} transparent animationType="fade" onRequestClose={stay}>
        <ReachReset>
          <View style={[styles.scrim, { backgroundColor: colors.scrim }]}>
            <View style={[styles.sheet, { backgroundColor: colors.background }]} accessibilityViewIsModal>
              <Text style={[styles.sheetTitle, { color: colors.textPrimary }]} accessibilityRole="header">
                {mode === 'new' ? t('composer.close.title') : t('composer.close.editTitle')}
              </Text>
              {mode === 'new' ? (
                <>
                  <Text style={[styles.hint, { color: colors.textSecondary }]}>{t('composer.close.body')}</Text>
                  <ClayButton label={t('composer.close.keep')} tone="primary" onPress={leave} />
                  <ClayButton label={t('composer.close.delete')} tone="danger" variant="outline" onPress={() => void deleteDraft()} />
                </>
              ) : (
                <ClayButton label={t('composer.close.discard')} tone="danger" variant="outline" onPress={leave} />
              )}
              <ClayButton label={t('composer.close.stay')} onPress={stay} />
            </View>
          </View>
        </ReachReset>
      </Modal>

      {/* Pictures asked for over a drawing: keep the drawing, or let it go and add them. Gone at once when answered. */}
      {asking ? (
        <Modal visible transparent animationType="fade" onRequestClose={keepDrawing}>
          <ReachReset>
            <View style={[styles.scrim, { backgroundColor: colors.scrim }]}>
              <View style={[styles.sheet, { backgroundColor: colors.background }]} accessibilityViewIsModal testID="composer-drawing-ask">
                <Text style={[styles.sheetTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
                  {t('composer.drawing.askTitle')}
                </Text>
                <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{t('composer.drawing.askBody')}</Text>
                <ClayButton label={t('composer.drawing.keep')} tone="primary" onPress={keepDrawing} />
                <ClayButton label={t('composer.drawing.drop')} variant="outline" onPress={dropDrawing} />
              </View>
            </View>
          </ReachReset>
        </Modal>
      ) : null}

      {stickerPicture ? (
        <PictureStickers
          picture={stickerPicture}
          index={state.pictures.indexOf(stickerPicture)}
          total={state.pictures.length}
          // A post holds so many stickers in all, those on its other pictures counted.
          room={STICKERS_MAX - state.pictures.reduce((n, p) => n + (p === stickerPicture ? 0 : (p.stickers?.length ?? 0)), 0)}
          onDone={(stickers) => {
            patchPicture(stickerPicture.id, { stickers });
            setStickersFor(null);
          }}
        />
      ) : null}

      {altPicture ? (
        <AltSheet
          picture={altPicture}
          index={state.pictures.indexOf(altPicture)}
          total={state.pictures.length}
          onMove={(to) => placePicture(state.pictures.indexOf(altPicture), to)}
          onChange={(patchPic) => {
            patchPicture(altPicture.id, patchPic);
            // "I made this" decides the signature, which is added at upload, so a new choice means a new upload.
            if (patchPic.ownWork !== undefined && patchPic.ownWork !== altPicture.ownWork) {
              void startUpload({ ...altPicture, ownWork: patchPic.ownWork });
            }
          }}
          onClose={() => setAltFor(null)}
        />
      ) : null}

      <Modal visible={draftsOpen} transparent animationType="fade" onRequestClose={() => setDraftsOpen(false)}>
        <ReachReset>
          <View style={[styles.scrim, { backgroundColor: colors.scrim }]}>
            <View style={[styles.sheet, { backgroundColor: colors.background }]} accessibilityViewIsModal>
              <Text style={[styles.sheetTitle, { color: colors.textPrimary }]} accessibilityRole="header">
                {t('composer.oldDraftsTitle')}
              </Text>
              <Text style={[styles.hint, { color: colors.textSecondary }]}>{t('composer.oldDraftsBody')}</Text>
              {serverDrafts.map((d) => (
                <PressableScale
                  key={d.id}
                  onPress={() => {
                    setDraftsOpen(false);
                    open(d, 'finish');
                  }}
                  accessibilityRole="button"
                  style={[styles.draftRow, { backgroundColor: colors.controlTrack }]}
                >
                  <Text style={[styles.switchTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                    {d.title || d.body.slice(0, 60) || t('civak.kind.saying')}
                  </Text>
                  {d.title && d.body ? (
                    <Text style={[styles.hint, { color: colors.textSecondary }]} numberOfLines={1}>{d.body}</Text>
                  ) : null}
                </PressableScale>
              ))}
              <ClayButton label={t('common.close')} onPress={() => setDraftsOpen(false)} />
            </View>
          </View>
        </ReachReset>
      </Modal>
    </GradientBackground>
  );
}

/**
 * The text's count against its limit, always in sight under the title as the server counts it. Read as what is left, and
 * spoken as it changes only near the end, so a screen reader is not interrupted at every letter.
 */
function BodyCount({ counter, max }: { counter: { show: boolean; left: number; over: boolean }; max: number }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const count = (n: number): string => formatNumber(n, locale);
  return (
    <Text
      style={[styles.count, styles.bodyCount, { color: counter.over ? colors.danger : colors.textSecondary }]}
      accessibilityLabel={counter.over ? t('composer.charsOver', { count: count(-counter.left) }) : t('composer.charsLeft', { count: count(counter.left) })}
      accessibilityLiveRegion={counter.show ? 'polite' : 'none'}
      numberOfLines={1}
      testID="composer-count"
    >
      {t('composer.charCount', { count: count(max - counter.left), max: count(max) })}
    </Text>
  );
}

/** Characters left, or how many over, counted as the server counts. */
function Counter({ counter }: { counter: { left: number; over: boolean } }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <Text
      style={[styles.count, { color: counter.over ? colors.danger : colors.textSecondary }]}
      accessibilityLiveRegion="polite"
    >
      {counter.over ? t('composer.over', { count: -counter.left }) : t('composer.left', { count: counter.left })}
    </Text>
  );
}

function Tool({
  icon,
  label,
  on = false,
  disabled = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  on?: boolean;
  disabled?: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: on }}
      style={({ pressed }) => [styles.tool, on && { backgroundColor: colors.controlTrack }, disabled && styles.disabled, pressed && heldDim]}
    >
      <Icon name={icon} size={22} color={colors.primary} />
    </Pressable>
  );
}

/**
 * A switch on a card of its own, with its name and what it does under it. The whole card toggles it, so the words are
 * the target rather than a 31pt switch at the card's edge.
 */
function SwitchCard({
  title,
  hint,
  value,
  onValueChange,
}: {
  title: string;
  hint: string;
  value: boolean;
  onValueChange: (on: boolean) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <ToggleRow
      label={title}
      hint={hint}
      value={value}
      onValueChange={onValueChange}
      style={({ pressed }) => [styles.switchRow, { flexDirection: dir.row, backgroundColor: colors.glassFill }, pressed && heldDim]}
    >
      {(toggle) => (
        <>
          <View style={styles.flex}>
            <Text style={[styles.switchTitle, dir.text, { color: colors.textPrimary }]}>{title}</Text>
            <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{hint}</Text>
          </View>
          {toggle}
        </>
      )}
    </ToggleRow>
  );
}

/** Describe a picture for someone who cannot see it, and say whose it is. */
function AltSheet({
  picture,
  index,
  total,
  onMove,
  onChange,
  onClose,
}: {
  picture: ComposerPicture;
  index: number;
  total: number;
  onMove: (to: number) => void;
  onChange: (patch: Partial<ComposerPicture>) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const counter = counterFor(picture.altText, POST_ALT_MAX);
  return (
    <BottomSheet visible onClose={onClose} title={t('composer.alt.title')} contentStyle={styles.altScroller}>
      <SheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.altBody}>
        {picture.localUri ? (
          <Image source={{ uri: picture.localUri }} style={styles.altPreview} resizeMode="contain" accessibilityIgnoresInvertColors />
        ) : null}
        <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>{t('composer.alt.label')}</Text>
        <TextInput
          value={picture.altText}
          onChangeText={(altText) => onChange({ altText })}
          placeholder={t('composer.alt.placeholder')}
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel={t('composer.alt.label')}
          multiline
          autoFocus
          textAlignVertical="top"
          style={[styles.altInput, { color: colors.textPrimary, backgroundColor: colors.controlTrack }]}
        />
        <Text style={[styles.hint, { color: colors.textSecondary }]}>{t('composer.alt.hint')}</Text>
        {counter.show ? <Counter counter={counter} /> : null}
        {!picture.existing ? (
          <SwitchCard
            title={t('composer.ownWork')}
            hint={picture.ownWork ? t('composer.ownWorkOn') : t('composer.ownWorkOff')}
            value={picture.ownWork}
            onValueChange={(ownWork) => onChange({ ownWork })}
          />
        ) : null}
        {total > 1 ? (
          <View style={[styles.moveRow, { flexDirection: dir.row }]}>
            <ClayButton label={t('composer.moveEarlier', { n: index + 1 })} variant="outline" disabled={index === 0} onPress={() => onMove(index - 1)} style={styles.moveButton} />
            <ClayButton label={t('composer.moveLater', { n: index + 1 })} variant="outline" disabled={index === total - 1} onPress={() => onMove(index + 1)} style={styles.moveButton} />
          </View>
        ) : null}
        <ClayButton label={t('common.done')} tone="primary" onPress={onClose} />
      </SheetScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // On a tablet or a wide window the composer keeps a reading width.
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  cancel: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.xs },
  cancelText: { fontSize: typography.sizes.text },
  heading: { flex: 1, minWidth: 0, alignItems: 'center' },
  headingText: { textAlign: 'center', fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  post: { minWidth: 88 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
  },
  bannerText: { flex: 1, fontSize: typography.sizes.text },
  loading: { padding: spacing.lg, gap: spacing.md },
  body: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  oldDrafts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
  },
  oldDraftsText: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  titleInput: {
    minHeight: MIN_TOUCH_TARGET,
    fontSize: typography.sizes.text,
    fontWeight: typography.weights.bold,
    paddingVertical: spacing.sm,
  },
  fieldNote: { fontSize: typography.sizes.text },
  picturesHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, marginBottom: -spacing.xs },
  pictureCount: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  picturesHint: { flex: 1 },
  plusLine: { flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.xs },
  plusText: { flexShrink: 1 },
  plusLink: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
  plusLinkText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  moveRow: { gap: spacing.sm },
  moveButton: { flex: 1 },
  kinds: { gap: spacing.xs },
  groupLabel: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: { minHeight: MIN_TOUCH_TARGET, paddingHorizontal: spacing.md, borderRadius: radii.pill, justifyContent: 'center' },
  chipText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radii.md },
  switchTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  hint: { fontSize: typography.sizes.text },
  sourceInput: { minHeight: MIN_TOUCH_TARGET, borderRadius: radii.md, paddingHorizontal: spacing.md, fontSize: typography.sizes.text, marginTop: spacing.xs },
  // The rule runs edge to edge; what sits on it keeps the column's edges, as the top bar does.
  toolbarWrap: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.xs, paddingBottom: spacing.sm, gap: 2 },
  copyHint: { fontSize: typography.sizes.text, paddingHorizontal: spacing.md },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md },
  tool: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  count: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'] },
  bodyCount: { letterSpacing: 0.3 },
  scrim: { flex: 1, justifyContent: 'flex-end' },
  sheet: { margin: spacing.md, padding: spacing.lg, borderRadius: radii.lg, gap: spacing.sm, maxWidth: 520, width: '100%', alignSelf: 'center' },
  sheetTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  draftRow: { minHeight: MIN_TOUCH_TARGET, padding: spacing.md, borderRadius: radii.md, gap: 2 },
  // The ScrollView keeps the gutter, so the form scrolls edge to edge while the keyboard is up.
  altScroller: { paddingHorizontal: 0 },
  altBody: { paddingHorizontal: layout.gutter, paddingBottom: spacing.sm, gap: spacing.sm },
  altPreview: { width: '100%', height: 160, borderRadius: radii.md },
  altInput: { minHeight: 96, maxHeight: 180, borderRadius: radii.md, padding: spacing.md, fontSize: typography.sizes.text },
});
