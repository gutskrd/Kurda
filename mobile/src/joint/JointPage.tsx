import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  DEFAULT_PAPER, DEFAULT_REPLY_RULE, JOINT_PAGES_MAX, PAPER_H, PAPER_W, PHOTO_SIZE, letterProblem, peeksFrom, thingsOn,
  type AnySticker, type DecorProblem, type JointChange, type JointPicture, type JointRefusal, type JointWhat, type PaperNote, type PostTag, type ReplyRule,
} from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { generateRequestId } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { describePostError, POST_DECOR_PROBLEM } from '../composer/errors';
import type { PickedPicture } from '../composer/picked';
import { PostCamera } from '../composer/PostCamera';
import { RecordingBar } from '../composer/PostVoice';
import { loadReplyRule, saveReplyRule } from '../composer/ReplyRule';
import { uploadPicture } from '../composer/upload';
import { pickFromLibrary } from '../composer/useComposerPictures';
import { DrawTray } from '../draw/DrawTray';
import type { SheetHandle } from '../draw/DrawSheet';
import { useTools } from '../draw/useTools';
import { haptic } from '../feedback/haptics';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { allowsPictureCheck, pictureCheckAllowed } from '../legal/pictureCheck';
import { NoteTray, type NoteField } from '../letters/NoteTray';
import { useSheetColors } from '../letters/PaperSheet';
import { PaperChoices } from '../letters/PaperChoices';
import { Glyph, ToolBar, type PaperTool } from '../letters/PaperTools';
import { StickerSheet } from '../letters/StickerTray';
import { placeSticker } from '../letters/stickerKit';
import { useHardwareBack } from '../navigation/hardwareBack';
import { useBarRoom, useKeyboardShown } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { shownName } from '../social/format';
import { BottomSheet } from '../theme/BottomSheet';
import { Icon } from '../theme/Icon';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { PressableScale } from '../theme/MotionParts';
import { showNotice } from '../theme/notice';
import { SheetSlot } from '../theme/SheetSlot';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { changePaper, postBoard, sayReady } from './api';
import { mayTake, nextRedone, nextUndone, noRoomFor } from './desk';
import { HeadButton } from './HeadButton';
import { HereFaces } from './HereFaces';
import { JointSheet, type PhotoComing } from './JointSheet';
import { isLoose, tallOf, type LooseThing } from './Loose';
import { PageStrip } from './PageStrip';
import { PeopleSheet } from './PeopleSheet';
import { PostPanel, ReadyPanel } from './Panels';
import { besideOf, boxOfThing, clearPlace } from './places';
import { FaceThrower } from './Thrown';
import { MyVoiceRow, useMyVoice } from './MyVoice';
import { usePages } from './together';
import { useBoard } from './useBoard';

/**
 * A post several people make at the same time, on this phone: the page everybody works on, the friends who are here over
 * it, the pages with who is on which under it, and the tools. With no tool in hand a finger takes this person's own things
 * and moves the sheet; Draw opens the drawing page's own tray (draw/DrawTray.tsx). Each of them may also say something on
 * it (MyVoice.tsx).
 */

/** How long something is said over the sheet, in milliseconds. */
const SAID_MS = 5000;
/** How long after the last key a note's words go to the others. */
const WORDS_MS = 600;
/** How long after the phone took a finger off the sheet its way back still belongs to that finger. */
const SWIPES = 3000;
/** A screen shorter than this shows one row of paints. */
const SHORT = 780;
/** New photos and notes lie a little askew, each its own way. */
const LEANS = [-4, 3, -2, 5, -5, 2] as const;

export interface JointPageProps {
  boardId: string;
  onExit: () => void;
  onPosted: (postId: string) => void;
  /** It is over, or this person is no longer on it. */
  onGone: () => void;
}

export function JointBoardPage({ boardId, onExit, onPosted, onGone }: JointPageProps): React.JSX.Element {
  const { client, user } = useAuth();
  const me = user?.id ?? '';
  const { t, rtl, locale } = useI18n();
  const { colors, scheme } = useTheme();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const foot = useBarRoom(spacing.sm);
  const keyboard = useKeyboardShown();
  const sheet = useRef<SheetHandle>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);

  const [said, setSaid] = useState<string | null>(null);
  const tell = useCallback((text: string): void => {
    setSaid(text);
    AccessibilityInfo.announceForAccessibility?.(text);
  }, []);
  useEffect(() => {
    if (!said) return undefined;
    const read = setTimeout(() => setSaid(null), SAID_MS);
    return () => clearTimeout(read);
  }, [said]);
  const refusal = useCallback(
    (why: JointRefusal | 'post-full'): string => {
      if (why === 'post-full') return t('joint.full');
      if (why === 'note-contact' || why === 'note-link' || why === 'note-long') return t(POST_DECOR_PROBLEM[why]);
      if (why === 'too-many-pages') return t('composer.pages.full', { max: formatNumber(JOINT_PAGES_MAX, locale) });
      return t(['too-big', 'too-many-strokes', 'too-many-points', 'too-many-notes', 'too-many-stickers', 'too-many-photos'].includes(why) ? 'joint.pageFull' : 'joint.refused');
    },
    [t, locale],
  );

  // ── the board

  const [chosen, setChosen] = useState<string | null>(null);
  const [onPage, setOnPage] = useState<string | null>(null);
  const { state, session, here, say } = useBoard(boardId, me, onPage, {
    onRefused: (why) => {
      haptic('wrong');
      tell(refusal(why[0]!));
    },
    onStopped: (error) => tell(describePostError(error, t)),
  });
  const { board, people, starter, over, postId, cutOff } = state;
  // Said once; then the small clock beside the faces stands for it, and the page stays free.
  useEffect(() => {
    if (cutOff) tell(t('joint.cutOff'));
    else setSaid((now) => (now === t('joint.cutOff') ? null : now));
  }, [cutOff, tell, t]);
  const pages = board?.pages ?? [];
  const page = pages.find((one) => one.id === chosen)?.id ?? pages[0]?.id ?? null;
  useEffect(() => setOnPage(page), [page]);
  const mine = starter === me;
  const others = useMemo(() => people.filter((person) => person.id !== me), [people, me]);
  const ready = people.find((person) => person.id === me)?.ready === true;
  const nameOf = (id: string): string => {
    const person = people.find((one) => one.id === id);
    return person ? shownName(person) : '';
  };

  useEffect(() => {
    if (over === 'posted' && postId) {
      showNotice(t('joint.posted'));
      onPosted(postId);
    }
    else if (over) onGone();
  }, [over, postId, onPosted, onGone, t]);

  // A friend who comes is seen in the row of faces, felt as one light tap, and said for who cannot see it.
  const where = usePages(here);
  const seen = useRef<ReadonlySet<string>>(new Set());
  const greet = useEffectEvent(() => {
    const came = [...where.keys()].filter((id) => !seen.current.has(id));
    seen.current = new Set(where.keys());
    if (came.length === 0) return;
    haptic('select');
    for (const id of came) AccessibilityInfo.announceForAccessibility?.(t('joint.people.came', { name: nameOf(id) }));
  });
  // Only who is here counts, not how they are called.
  useEffect(() => greet(), [where]);

  // ── what the hand is at

  const tools = useTools(board?.paper.ink ?? 'charcoal');
  const [drawing, setDrawing] = useState(false);
  const [posting, setPosting] = useState(false);
  /** The six faces stand where the pages are, to throw one to everybody. */
  const [throwing, setThrowing] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [writing, setWriting] = useState<{ id: string; note: PaperNote } | null>(null);
  const [sheetUp, setSheetUp] = useState<'stickers' | 'paper' | 'people' | null>(null);
  const [camera, setCamera] = useState(false);
  const field = useRef<NoteField>(null);
  const still = ready || posting;

  const turnTo = (to: string): void => {
    if (to === page) return;
    finishNote();
    setPicked(null);
    setChosen(to);
    sheet.current?.whole();
  };
  /** Something new on the page, unless it is too full for it. */
  const lay = (what: JointWhat, id: string = generateRequestId()): boolean => {
    if (!board || !page) return false;
    const why = noRoomFor(board, page, what);
    if (why) {
      haptic('wrong');
      tell(refusal(why));
      return false;
    }
    session.act([{ put: { id, page, ...what } }]);
    return true;
  };

  /** Where something this large goes: in sight, clear of what lies there and of the others' hands. */
  const placeFor = (room: { w: number; h: number }): { x: number; y: number } => {
    const lies = board && page ? thingsOn(board, page).filter(isLoose).map(boxOfThing) : [];
    const hands = others.flatMap(({ id }) => {
      const hand = here.hand(id);
      return hand?.at && hand.page === page ? [{ x: hand.at[0], y: hand.at[1], w: 200, h: 120 }] : [];
    });
    return clearPlace(sheet.current?.middle() ?? { x: 500, y: 600 }, room, [...lies, ...hands]);
  };

  // ── notes

  const words = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** What the note being written has told the others so far. */
  const told = useRef<{ id: string; note: PaperNote } | null>(null);
  const problem = writing ? noteProblem(writing.note.text) : null;
  const tellNote = (now: { id: string; note: PaperNote }): void => {
    if (words.current) clearTimeout(words.current);
    words.current = null;
    if (!page || now.note.text.trim() === '' || noteProblem(now.note.text)) return;
    const again = told.current?.id === now.id;
    if (again && told.current?.note === now.note) return;
    told.current = now;
    session.act([{ put: { id: now.id, page, kind: 'note', note: now.note } }], again);
  };
  const changeNote = (change: (note: PaperNote) => PaperNote): void => {
    if (!writing) return;
    const now = { ...writing, note: change(writing.note) };
    setWriting(now);
    say({ doing: 'note', at: besideOf(noteAt(now)) });
    if (words.current) clearTimeout(words.current);
    words.current = setTimeout(() => tellNote(now), WORDS_MS);
  };
  /** Puts the pen down. A note left without words, or with some that may not go up, is taken off the page. */
  function finishNote(): void {
    if (!writing) return;
    Keyboard.dismiss();
    if (words.current) clearTimeout(words.current);
    const empty = writing.note.text.trim() === '';
    if (!empty && !problem) tellNote(writing);
    else if (board?.things.has(writing.id) && empty) session.act([{ take: writing.id }]);
    told.current = null;
    setWriting(null);
    setPicked(null);
  }
  useEffect(() => () => void (words.current && clearTimeout(words.current)), []);
  const newNote = (): void => {
    if (!board || !page) return;
    const note: PaperNote = { text: '', ...placeFor({ w: 360, h: 60 }), turn: 0, size: 'm', color: board.paper.ink };
    const why = noRoomFor(board, page, { kind: 'note', note: { ...note, text: '.' } });
    if (why) {
      haptic('wrong');
      return tell(refusal(why));
    }
    const id = generateRequestId();
    told.current = null;
    setWriting({ id, note });
    setPicked(id);
    say({ doing: 'note', at: besideOf(noteAt({ id, note })) });
  };
  const writes = writing !== null;
  const writingId = writing?.id;
  useEffect(() => {
    if (writes) field.current?.focus();
  }, [writes, writingId]);

  // ── photos

  const [coming, setComing] = useState<readonly PhotoComing[]>([]);
  const [own, setOwn] = useState<ReadonlyMap<string, JointPicture>>(new Map());
  const leans = useRef(0);
  const lean = (): number => LEANS[leans.current++ % LEANS.length]!;
  const addPhoto = async (picture: PickedPicture): Promise<void> => {
    if (!board || !page) return;
    const shown: JointPicture = { url: picture.uri, width: picture.width ?? null, height: picture.height ?? null };
    const lies = { x: 500, y: 600, size: PHOTO_SIZE, turn: lean() };
    const tall = tallOf({ kind: 'photo', id: '', page, by: me, n: 0, photo: lies, mediaKey: '', picture: shown });
    const photo = { ...lies, ...placeFor({ w: PHOTO_SIZE, h: PHOTO_SIZE * tall }) };
    const why = noRoomFor(board, page, { kind: 'photo', photo, mediaKey: '' });
    if (why) {
      haptic('wrong');
      return tell(refusal(why));
    }
    const id = generateRequestId();
    setComing((all) => [...all, { id, page, picture: shown, photo }]);
    setPicked(id);
    say({ doing: 'photo', at: besideOf({ kind: 'photo', id, page, by: me, n: 0, photo, mediaKey: '', picture: shown }) });
    const up = await uploadPicture(client, picture, t, () => undefined, undefined, locale);
    if (alive.current) setComing((all) => all.filter((one) => one.id !== id));
    if (!up.ok) {
      if (alive.current) tell(up.error);
      return;
    }
    if (alive.current) setOwn((all) => new Map(all).set(up.mediaKey, { ...shown, width: up.width ?? shown.width, height: up.height ?? shown.height }));
    session.act([{ put: { id, page, kind: 'photo', photo, mediaKey: up.mediaKey } }]);
  };
  const fromLibrary = async (): Promise<void> => {
    setCamera(false);
    if (!pictureCheckAllowed() && !(await allowsPictureCheck(t))) return;
    const [picture] = await pickFromLibrary(1);
    if (picture && alive.current) await addPhoto(picture);
  };

  // ── what is said

  const voice = useMyVoice({ boardId, me, saved: people.find((person) => person.id === me)?.voice ?? null, onSpoken: session.spoken, tell });
  const { mic } = voice;

  // ── the tools

  const pickTool = async (tool: PaperTool): Promise<void> => {
    haptic('tap');
    setPicked(null);
    if (tool === 'draw') {
      if (!pictureCheckAllowed() && !(await allowsPictureCheck(t))) return;
      setDrawing(true);
    } else if (tool === 'text') newNote();
    else if (tool === 'photo') setCamera(true);
    else if (tool === 'voice') {
      // Another take stands in for the one there is.
      if (!voice.going) mic.start();
    }
    else setSheetUp(tool === 'stickers' ? 'stickers' : 'paper');
  };
  const addSticker = (kind: AnySticker): void => {
    const id = generateRequestId();
    const count = board && page ? thingsOn(board, page).filter(isLoose).length : 0;
    const usual = placeSticker(kind, sheet.current?.middle() ?? { x: 500, y: 600 }, { width: PAPER_W, height: PAPER_H }, count);
    // One that peeks in from an edge keeps to it.
    const sticker = peeksFrom(kind) ? usual : { ...usual, ...placeFor({ w: usual.size, h: usual.size }) };
    if (lay({ kind: 'sticker', sticker }, id)) {
      setPicked(id);
      say({ doing: 'sticker', at: besideOf({ kind: 'sticker', id, page: page ?? '', by: me, n: 0, sticker }) });
    }
  };
  const step = (which: 'undo' | 'redo'): void => {
    const desk = session.desk();
    if (!desk) return;
    const changes = which === 'undo' ? nextUndone(desk, me) : nextRedone(desk, me);
    if (changes.length === 0) return;
    haptic('tap');
    setPicked(null);
    // The page it happened on is turned to, so it is seen.
    const on = pageOf(changes, (id) => board?.things.get(id)?.page ?? null);
    if (on && on !== page) setChosen(on);
    if (which === 'undo') session.undo();
    else session.redo();
  };
  const addPage = (): void => {
    if (pages.length >= JOINT_PAGES_MAX) {
      haptic('wrong');
      return tell(refusal('too-many-pages'));
    }
    haptic('tap');
    finishNote();
    const id = generateRequestId();
    session.act([{ addPage: id }]);
    setPicked(null);
    setChosen(id);
    sheet.current?.whole();
  };

  // One of their own, with nothing of a friend on it and no friend there now. Undo brings it back.
  const takes = !still && board !== null && page !== null && mayTake(board, page, me) && ![...where.values()].includes(page);
  const takePage = (): void => {
    if (!page) return;
    haptic('tap');
    finishNote();
    const at = pages.findIndex((one) => one.id === page);
    session.act([{ takePage: page }]);
    setPicked(null);
    setChosen((pages[at - 1] ?? pages[at + 1])?.id ?? null);
    sheet.current?.whole();
  };

  // ── done

  const [rule, setRule] = useState<ReplyRule | null>(null);
  const [tags, setTags] = useState<readonly PostTag[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (mine) void loadReplyRule(me).then((was) => alive.current && setRule((now) => now ?? was));
  }, [mine, me]);
  const becomeReady = async (now: boolean): Promise<void> => {
    if (busy) return;
    setBusy(true);
    haptic(now ? 'strike' : 'tap');
    finishNote();
    setDrawing(false);
    setPicked(null);
    const sent = !now || (await session.settle());
    const res = sent ? await sayReady(client, boardId, now) : null;
    if (!alive.current) return;
    setBusy(false);
    if (res?.ok) session.people(res.data.people);
    else tell(res ? describePostError(res.error, t) : t('joint.cutOff'));
  };
  const laid = useMemo(() => new Set([...(board?.things.values() ?? [])].map((thing) => thing.by)), [board]);
  const waitingFor = others.filter((person) => (laid.has(person.id) || person.voice) && !person.ready);
  const post = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    const go = async (): Promise<string | null> => {
      for (let tries = 0; tries < 3; tries++) {
        if (!(await session.settle())) return t('joint.cutOff');
        const desk = session.desk();
        if (!desk) return null;
        const res = await postBoard(client, boardId, { seq: desk.kept.seq, tags: [...tags], ...(rule ? { replyRule: rule } : {}) });
        if (res.ok) {
          haptic('celebrate');
          session.end('posted', res.data.postId);
          return null;
        }
        if (res.error.code === 'JOINT_NOT_READY') return t('joint.post.waits', { names: waitingFor.map(shownName).join(', ') || others.map(shownName).join(', ') });
        // Something was laid a moment ago: it is read, and tried again with it.
        if (res.error.code !== 'JOINT_CHANGED') return describePostError(res.error, t);
        await session.read();
      }
      return t('error.generic');
    };
    const why = await go();
    if (!alive.current) return;
    setBusy(false);
    if (why) tell(why);
  };

  // ── leaving

  const taken = useRef(-SWIPES);
  /** The phone's own way back: out of what the hand is at, then out of the page, but not for a line begun at the screen's edge. */
  const goBack = (): void => {
    const swiped = drawing && Date.now() - taken.current <= SWIPES;
    taken.current = -SWIPES;
    if (swiped) return;
    if (mic.recording) mic.stop();
    else if (writing) finishNote();
    else if (drawing) setDrawing(false);
    else if (posting) setPosting(false);
    else onExit();
  };
  useHardwareBack(goBack);

  // ── the page

  const empty = board !== null && board.things.size === 0 && coming.length === 0 && !drawing && !writing;
  const sheetColors = useSheetColors(board?.paper ?? DEFAULT_PAPER);
  const [tall, setTall] = useState(0);
  const at = Math.max(0, pages.findIndex((one) => one.id === page));

  const action = (kind: 'undo' | 'redo', on: boolean): React.JSX.Element => (
    <PressableScale
      onPress={() => step(kind)}
      disabled={!on}
      accessibilityRole="button"
      accessibilityState={{ disabled: !on }}
      accessibilityLabel={t(kind === 'undo' ? 'common.undo' : 'letters.paper.redo')}
      testID={`joint-${kind}`}
      style={[styles.action, !on && styles.off]}
    >
      <Glyph kind={rtl === (kind === 'undo') ? 'redo' : 'undo'} color={colors.textPrimary} size={24} />
    </PressableScale>
  );

  const main = drawing ? (
    <HeadButton label={t('common.done')} icon="check" onPress={() => setDrawing(false)} testID="joint-draw-done" />
  ) : writing || still || mic.busy ? null : mine ? (
    <HeadButton
      label={t('composer.publish')}
      icon="send"
      onPress={() => {
        setPicked(null);
        setPosting(true);
      }}
      disabled={!board || voice.going}
      testID="joint-post"
    />
  ) : (
    <HeadButton label={t('joint.ready')} icon="check" onPress={() => void becomeReady(true)} disabled={!board || busy || voice.going} testID="joint-ready" />
  );

  return (
    <View style={[styles.page, { backgroundColor: colors.background, paddingTop: insets.top }]} onLayout={(e) => setTall(e.nativeEvent.layout.height)}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <KeyboardFollow behind={foot.behind}>
        <View style={[styles.head, { flexDirection: dir.row }]}>
          <PressableScale onPress={onExit} accessibilityRole="button" accessibilityLabel={t('common.close')} style={styles.action} testID="joint-close">
            <Icon name="close" size={24} color={colors.textPrimary} />
          </PressableScale>
          {board ? <HereFaces people={others} here={here} onOpen={() => setSheetUp('people')} /> : null}
          {cutOff ? (
            <PressableScale onPress={() => tell(t('joint.cutOff'))} accessibilityRole="button" accessibilityLabel={t('joint.cutOff')} style={styles.action} testID="joint-cut-off">
              <Icon name="clock" size={22} color={colors.textSecondary} />
            </PressableScale>
          ) : null}
          {main}
        </View>

        {board && page ? (
          <JointSheet
            ref={sheet}
            board={board}
            page={page}
            me={me}
            others={others}
            here={here}
            tools={tools}
            drawing={drawing}
            still={still}
            writing={writing}
            coming={coming}
            own={own}
            picked={picked}
            onPick={(thing) => {
              if (thing && thing.id === writing?.id) return;
              finishNote();
              setPicked(thing?.id ?? null);
            }}
            onWrite={(id, note) => {
              if (id === writing?.id) return;
              finishNote();
              told.current = { id, note };
              setPicked(id);
              setWriting({ id, note });
            }}
            onChange={(changes) => session.act(changes)}
            onNote={(note) => changeNote(() => note)}
            onUndo={() => step('undo')}
            onRedo={() => step('redo')}
            onTaken={() => (taken.current = Date.now())}
            say={say}
            label={t('post.pageOf', { n: formatNumber(at + 1, locale), total: formatNumber(pages.length, locale) })}
          >
            {empty && !said ? (
              <View pointerEvents="none" style={styles.empty}>
                <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.emptyText, { color: sheetColors.ink }]} testID="joint-empty">
                  {t('joint.empty')}
                </Text>
              </View>
            ) : null}
            {said ? (
              <View pointerEvents="none" style={styles.said} accessibilityLiveRegion="polite">
                <Text maxFontSizeMultiplier={fontScaleCap.heading} style={[styles.saidText, dir.text, { color: colors.textPrimary, backgroundColor: colors.surfaceRaised }]} testID="joint-said">
                  {said}
                </Text>
              </View>
            ) : null}
          </JointSheet>
        ) : (
          <View style={styles.fill} />
        )}

        <View style={!drawing && { paddingBottom: foot.bottom }}>
          {writing && keyboard ? null : (
            <View style={[styles.row, { flexDirection: dir.row }]}>
              {throwing ? (
                <FaceThrower
                  onFace={(face) => {
                    here.throwFace(me, face);
                    say({ face });
                  }}
                  onClose={() => setThrowing(false)}
                />
              ) : (
                <>
                  {still ? null : action('undo', state.back)}
                  {still ? null : action('redo', state.forth)}
                  {board && page ? <PageStrip pages={pages} page={page} paper={board.paper} others={others} here={here} onPage={turnTo} onAdd={still ? null : addPage} onTake={takes ? takePage : null} /> : null}
                  {/* Nobody to see it, no face to throw. */}
                  {where.size > 0 ? (
                    <PressableScale
                      onPress={() => {
                        haptic('tap');
                        setThrowing(true);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={t('chat.reactions.pick')}
                      style={styles.action}
                      testID="joint-faces"
                    >
                      <Icon name="smiley" size={24} color={colors.textPrimary} />
                    </PressableScale>
                  ) : null}
                </>
              )}
            </View>
          )}
          {!board || !page ? null : drawing ? (
            <DrawTray tools={tools} tone={board.paper.tone} rows={tall > 0 && tall < SHORT ? 1 : 2} below={foot.bottom} testID="joint" />
          ) : writing ? (
            <View style={styles.foot}>
              <NoteTray
                note={writing.note}
                onNote={changeNote}
                onDone={finishNote}
                onDelete={() => {
                  if (board.things.has(writing.id)) session.act([{ take: writing.id }]);
                  setWriting({ ...writing, note: { ...writing.note, text: '' } });
                  told.current = null;
                  setWriting(null);
                  setPicked(null);
                  Keyboard.dismiss();
                }}
                tone={board.paper.tone}
                problem={problem ? t(POST_DECOR_PROBLEM[problem]) : null}
                field={field}
                id={(part) => `joint-${part}`}
              />
            </View>
          ) : posting ? (
            <PostPanel
              waitingFor={waitingFor}
              tags={tags}
              onTags={setTags}
              rule={rule ?? DEFAULT_REPLY_RULE}
              onRule={(next) => {
                setRule(next);
                void saveReplyRule(me, next);
              }}
              busy={busy}
              onPost={() => void post()}
              onBack={() => setPosting(false)}
            />
          ) : ready ? (
            <ReadyPanel starter={nameOf(starter)} busy={busy} onBack={() => void becomeReady(false)} />
          ) : (
            <>
              {mic.recording ? null : <MyVoiceRow mine={voice} />}
              {mic.recording ? (
                <View style={styles.takes}>
                  <RecordingBar desk={mic} />
                </View>
              ) : (
                <View style={styles.foot}>
                  <ToolBar tools={mine ? STARTER_TOOLS : TOOLS} tool={null} onTool={(tool) => void pickTool(tool)} canDraw />
                </View>
              )}
            </>
          )}
        </View>
      </KeyboardFollow>

      <StickerSheet visible={sheetUp === 'stickers'} onClose={() => setSheetUp(null)} onPick={addSticker} testID="joint-stickers" />
      <SheetSlot>
        {sheetUp === 'paper' && board ? (
          <BottomSheet visible title={t('letters.paper.paper')} onClose={() => setSheetUp(null)} testID="joint-paper-sheet">
            <PaperChoices
              paper={board.paper}
              onPaper={(paper) => {
                void changePaper(client, boardId, paper).then((res) => {
                  if (res.ok) session.paper(res.data);
                  else if (alive.current) showNotice(describePostError(res.error, t));
                });
              }}
              arabic={rtl}
              id={(part) => `joint-paper-${part}`}
            />
          </BottomSheet>
        ) : null}
      </SheetSlot>
      <PeopleSheet
        visible={sheetUp === 'people'}
        boardId={boardId}
        people={people}
        pages={pages}
        me={me}
        starter={starter}
        here={here}
        onClose={() => setSheetUp(null)}
        onPeople={session.people}
        onPage={turnTo}
        onGone={() => session.end('gone')}
      />
      {camera ? <PostCamera onPicture={(picture) => void addPhoto(picture)} onDone={() => setCamera(false)} onClose={() => setCamera(false)} onLibrary={() => void fromLibrary()} /> : null}
    </View>
  );
}

const TOOLS: readonly PaperTool[] = ['draw', 'text', 'stickers', 'photo', 'voice'];
/** Whoever started it also picks the paper, one for all its pages. */
const STARTER_TOOLS: readonly PaperTool[] = [...TOOLS, 'paper'];

function noteProblem(text: string): Extract<DecorProblem, 'note-contact' | 'note-link'> | null {
  const why = letterProblem(text);
  return why === 'contact' ? 'note-contact' : why === 'link' ? 'note-link' : null;
}

const noteAt = ({ id, note }: { id: string; note: PaperNote }): LooseThing => ({ kind: 'note', id, page: '', by: '', n: 0, note });

/** The page a change shows on. */
function pageOf(changes: readonly JointChange[], pageOfThing: (id: string) => string | null): string | null {
  for (const change of changes) {
    if ('put' in change) return change.put.page;
    if ('addPage' in change) return change.addPage;
    if ('take' in change) return pageOfThing(change.take);
  }
  return null;
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  fill: { flex: 1 },
  head: { alignItems: 'center', paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, gap: spacing.xs, minHeight: MIN_TOUCH_TARGET + 4 + 2 * spacing.xs },
  action: { width: MIN_TOUCH_TARGET + 4, height: MIN_TOUCH_TARGET + 4, alignItems: 'center', justifyContent: 'center', borderRadius: radii.md },
  off: { opacity: 0.35 },
  row: { alignItems: 'center', paddingHorizontal: spacing.sm, paddingBottom: spacing.xs },
  foot: { paddingHorizontal: spacing.md },
  // As tall as the tools, so the page does not move as a take begins.
  takes: { minHeight: 62, justifyContent: 'center' },
  empty: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, opacity: 0.6 },
  emptyText: { fontSize: typography.sizes.text, lineHeight: 25, textAlign: 'center', maxWidth: 260 },
  said: { position: 'absolute', left: spacing.md, right: spacing.md, top: spacing.md, alignItems: 'center' },
  saidText: { fontSize: typography.sizes.text, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.md, overflow: 'hidden' },
});
