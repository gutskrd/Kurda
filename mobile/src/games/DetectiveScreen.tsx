import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import {
  learnGame,
  meaningShown,
  type DetectiveBoardView,
  type DetectiveCorrection,
  type DetectiveHint,
  type DetectiveItemView,
  type EvidenceKind,
  type GameDialect,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { describeError } from '../api/errors';
import { useAudio } from '../lesson/useAudio';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { TONES } from '../coursemap/path';
import { useCourseDialect } from '../learn/courseDialect';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useDirection } from '../reports/direction';
import { haptic } from '../feedback/haptics';
import { Icon, type IconName } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { BottomSheet } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { TileButton } from '../theme/Tile';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { SoloGameShell, type SoloRound } from './SoloGameShell';
import { ShowAnswer, SoloPage } from './SoloPage';
import { useAvailability, useStanding } from './learnGames';
import {
  AirmailEdge,
  CorkBoard,
  DetectiveRoom,
  INK,
  MarginLine,
  NOTEBOOK_LINE,
  PaperSheet,
  Pin,
  Plate,
  Portrait,
  RuledLines,
  SpiralHoles,
  Stamp,
  Tape,
  TapeLabel,
  usePaperShadow,
  useRoom,
  useWidth,
} from './detectiveRoom';
import { useReader } from './reader';
import { useOfflineLine } from '../net/saysOffline';

/**
 * Detective on the phone, staged in the detective's room (detectiveRoom.tsx): the case in a manila folder and the
 * question in hand first, then the cork board (the suspects' mugshots, which the player stamps with their own marks,
 * and the evidence pinned or taped up, each in Kurdish only until its meaning is found), then the hints and the lined
 * notebook of deductions.
 *
 * A card's meaning is found by the deduction it proves, or bought with a hint; hints cost nothing but are few, and the
 * screen says how many are left. A wrong first try marks the cards to read again, and the verdict sits under the
 * question (`feedbackInRound`). Last, the suspects become the buttons for the accusation. Nothing on the board moves.
 * The website's games/Detective.tsx stages the same case.
 */

type Round = SoloRound<DetectiveItemView, DetectiveHint, DetectiveCorrection, DetectiveBoardView>;
type Board = DetectiveBoardView;
type Suspect = Board['suspects'][number];

const GAME = learnGame('detective');

const KIND_KEY: Record<EvidenceKind, TranslationKey> = {
  message: 'games.detective.kind.message',
  statement: 'games.detective.kind.statement',
  overheard: 'games.detective.kind.overheard',
  note: 'games.detective.kind.note',
};

const KIND_ICON: Record<EvidenceKind, IconName> = { message: 'mail', statement: 'statement', overheard: 'ear', note: 'note' };

/** The ink a mark is stamped in, and the glyph on its button. */
const NOTE_INK: Record<SuspectNote, string> = { innocent: INK.green, suspicious: INK.red, unsure: INK.grey };
const NOTE_ICON: Record<SuspectNote, IconName> = { innocent: 'check', suspicious: 'eye', unsure: 'question' };

/** A third column and more come only while every card stays this wide; two always share a board this narrow card allows. */
const MIN_CARD = 132;
const NARROW_CARD = 108;
/** A suspect alone in a row keeps a photo of this size rather than one as wide as the board. */
const MAX_PHOTO = 180;
const COL_GAP = 14;

/** The board as it stands: the round's, plus what hints showed and deductions found since. */
function useBoard(round: Round): { board: Board | null; spend: (evidence?: string) => Promise<void>; spending: boolean; error: string | null } {
  const { client } = useAuth();
  const { t } = useI18n();
  const [board, setBoard] = useState<Board | null>(round.board);
  const [spending, setSpending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useOfflineLine(error);
  const { result, sessionId } = round;

  useEffect(() => {
    const c = result?.done ? result.correction : null;
    if (!c) return;
    setBoard((b) => {
      if (!b) return b;
      const found = new Map(c.evidence.map((e) => [e.id, e.meanings]));
      const notebook = c.entry && !b.notebook.some((n) => n.step === c.entry!.step) ? [...b.notebook, c.entry] : b.notebook;
      return { ...b, notebook, evidence: b.evidence.map((e) => (found.has(e.id) ? { ...e, meanings: found.get(e.id)! } : e)) };
    });
  }, [result]);

  const spend = useCallback(
    async (evidence?: string) => {
      setSpending(true);
      setError(null);
      const res = await client.post<{ board: Board }>(`/games/solo/sessions/${sessionId}/hints`, evidence ? { evidence } : {});
      setSpending(false);
      if (res.ok) setBoard(res.data.board);
      else setError(describeError(res.error, t));
    },
    [client, sessionId, t],
  );
  return { board, spend, spending, error };
}

/** One card on the board, pinned up (or a note taped), with its recording when it is talk overheard. */
function EvidenceCard({
  card,
  from,
  look,
  canSpend,
  onTranslate,
  dialect,
  tilt,
}: {
  card: Board['evidence'][number];
  from: string | null;
  look: boolean;
  canSpend: boolean;
  onTranslate: () => void;
  dialect: GameDialect;
  tilt: number;
}): React.JSX.Element {
  const { colors } = useTheme();
  const room = useRoom();
  const { t } = useI18n();
  const reader = useReader();
  const dir = useDirection();
  const player = useAudio(card.audio?.src);
  const rtl = dialect === 'ckb';
  const mirror = dir.row === 'row-reverse';
  const overheard = card.kind === 'overheard';
  return (
    <PaperSheet
      style={[
        styles.card,
        { backgroundColor: card.kind === 'note' ? room.kraft : room.paper, transform: [{ rotate: `${tilt}deg` }] },
        overheard && (mirror ? styles.cardSpiralEnd : styles.cardSpiralStart),
        look ? [styles.cardLook, { borderColor: INK.red }] : null,
      ]}
      testID={`evidence-${card.id}`}
    >
      {card.kind === 'note' ? <Tape /> : <Pin />}
      {card.kind === 'message' ? <AirmailEdge /> : null}
      {overheard ? (
        <>
          <SpiralHoles />
          <MarginLine side={mirror ? 'right' : 'left'} at={18} />
        </>
      ) : null}
      <View style={[styles.cardKind, { flexDirection: dir.row }]}>
        <Icon name={KIND_ICON[card.kind]} size={16} color={INK.ink2} grows />
        <Text style={[styles.cardKindText, { color: INK.ink2 }]}>
          {t(KIND_KEY[card.kind])}
          {from ? <Text style={[styles.cardFrom, { color: INK.ink3 }]}>{` · ${t('games.detective.from', { name: from })}`}</Text> : null}
        </Text>
      </View>
      {card.kind === 'statement' ? (
        <View style={styles.doubleRule} aria-hidden>
          <View style={styles.ruleLine} />
          <View style={styles.ruleLine} />
        </View>
      ) : null}
      <Text
        style={[styles.cardKu, { color: INK.ink, writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' }]}
        accessibilityLanguage={rtl ? 'ckb' : 'ku'}
      >
        {card.ku}
      </Text>
      {card.audio && player.supported ? (
        <PressableScale
          onPress={() => player.play(1)}
          accessibilityRole="button"
          accessibilityLabel={t('games.detective.listen')}
          style={[styles.listen, { flexDirection: dir.row, backgroundColor: room.paperWhite, borderColor: player.playing ? colors.gold : INK.edge }]}
        >
          <Icon name="speaker" size={18} color={INK.ink} grows />
          <Text style={[styles.listenText, { color: INK.ink }]}>{t('games.detective.listen')}</Text>
        </PressableScale>
      ) : null}
      {card.meanings ? (
        <Text style={[dir.text, styles.cardMeaning, { color: INK.ink2, borderTopColor: INK.rule }]}>{meaningShown(card.meanings, reader) ?? card.meanings.en}</Text>
      ) : (
        <View style={[styles.unknown, { flexDirection: dir.row, borderTopColor: INK.rule }]}>
          <Text style={[styles.unknownText, { color: INK.ink3 }]}>{t('games.detective.unknown')}</Text>
          <PressableScale
            onPress={onTranslate}
            disabled={!canSpend}
            accessibilityRole="button"
            accessibilityLabel={t('games.detective.translate')}
            accessibilityState={{ disabled: !canSpend }}
            style={[styles.translate, { flexDirection: dir.row, borderColor: INK.edge, opacity: canSpend ? 1 : 0.5 }]}
          >
            <Icon name="lightbulb" size={16} color={INK.ink} grows />
            <Text style={{ color: INK.ink, fontSize: typography.sizes.text }}>{t('games.detective.translate')}</Text>
          </PressableScale>
        </View>
      )}
    </PaperSheet>
  );
}

function Choice({ label, state, onPress, disabled, children }: { label: string; state: 'idle' | 'picked' | 'right' | 'wrong' | 'dim'; onPress: () => void; disabled: boolean; children?: React.ReactNode }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const room = useRoom();
  const dir = useDirection();
  const tone = TONES[scheme][GAME.tone];
  const border = state === 'right' ? colors.success : state === 'wrong' ? colors.danger : state === 'picked' ? tone.fill : INK.edge;
  const fill = state === 'right' ? colors.successFill : state === 'wrong' ? colors.dangerFill : room.paperWhite;
  return (
    <PressableScale
      onPress={() => {
        haptic('tap');
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: state === 'picked', disabled }}
      style={[styles.option, { borderColor: border, backgroundColor: fill, opacity: state === 'dim' ? 0.6 : 1 }, state === 'picked' && styles.optionPicked]}
    >
      {children ?? <Text style={[dir.text, styles.optionText, { color: INK.ink }]}>{label}</Text>}
    </PressableScale>
  );
}

/** A paper card with a red rule across its head: the index card a question is written on. */
function IndexCard({ children, testID }: { children: React.ReactNode; testID?: string }): React.JSX.Element {
  return (
    <PaperSheet style={styles.indexCard} testID={testID}>
      <View style={styles.redRule} aria-hidden />
      {children}
    </PaperSheet>
  );
}

/** The question at the foot, whatever card is being read; its answers are behind the button, so they never cover the case unasked. */
function QuestionFoot({ round, board, onAnswer }: { round: Round; board: Board; onAnswer: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const reader = useReader();
  const dir = useDirection();
  const { item, result } = round;
  const accuse = item.kind === 'accuse';
  return (
    <View style={styles.ask} testID="detective-ask">
      {result?.hint ? <Text style={[dir.text, styles.muted, { color: INK.ink3 }]}>{t('games.detective.look')}</Text> : null}
      <View style={styles.asked}>
        <Text style={[dir.text, styles.count, { color: INK.red }]}>{accuse ? t('games.detective.accuse') : t('games.detective.step', { n: item.index + 1, total: board.steps })}</Text>
        <Text style={[dir.text, styles.question, { color: INK.ink }]}>{accuse ? t('games.detective.accuseHelp') : (meaningShown(item.prompt, reader) ?? item.prompt.en)}</Text>
      </View>
      <ShowAnswer busy={round.busy} />
      <TileButton label={t(accuse ? 'games.detective.accuseButton' : 'games.detective.answer')} onPress={onAnswer} />
    </View>
  );
}

/** The answers, or the suspects at the end: one is picked, then sent. The pick is kept while the case is read again. */
function AnswerSheet({ round, board, visible, onClose }: { round: Round; board: Board; visible: boolean; onClose: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const reader = useReader();
  const dir = useDirection();
  const { item, result, busy, submit } = round;
  const [picked, setPicked] = useState<number | null>(null);
  const [lineup, onLineup] = useWidth();
  useEffect(() => setPicked(null), [item.index]);
  useEffect(() => {
    if (result && !result.correct && !result.done) setPicked(null);
  }, [result]);
  const accuse = item.kind === 'accuse';
  const state = (i: number) => (picked === i ? 'picked' : 'idle');
  // Two mugshots a row, each its button's width less the button's own padding and edge.
  const photo = lineup ? Math.floor((lineup - spacing.sm) / 2) - 2 * spacing.sm - 3 : 112;
  const send = async (): Promise<void> => {
    if (picked === null) return;
    await submit({ choice: picked });
    // What came of it is said at the page's foot, and marked on the cards.
    onClose();
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={accuse ? t('games.detective.accuse') : t('games.detective.step', { n: item.index + 1, total: board.steps })}>
      <View style={styles.answers}>
        {accuse ? (
          <View style={[styles.accused, { flexDirection: dir.row }]} accessibilityLabel={t('games.detective.suspects')} testID="detective-accused" onLayout={onLineup}>
            {item.suspects.map((id, i) => {
              const s = board.suspects.find((x) => x.id === id);
              if (!s) return null;
              return (
                <View key={id} style={styles.accusedSlot}>
                  <Choice label={s.name} state={state(i)} onPress={() => setPicked(i)} disabled={busy}>
                    <View style={styles.accuseFace}>
                      <Portrait suspect={s} size={photo} />
                      <Text style={[styles.accuseName, { color: INK.ink }]}>{s.name}</Text>
                    </View>
                  </Choice>
                </View>
              );
            })}
          </View>
        ) : (
          <>
            <Text style={[dir.text, styles.question, { color: INK.ink }]}>{meaningShown(item.prompt, reader) ?? item.prompt.en}</Text>
            <View style={styles.options} accessibilityLabel={t('games.detective.options')} testID="detective-options">
              {item.options.map((o, i) => (
                <Choice key={i} label={meaningShown(o, reader) ?? o.en} state={state(i)} onPress={() => setPicked(i)} disabled={busy} />
              ))}
            </View>
          </>
        )}
        <TileButton label={t(accuse ? 'games.detective.accuseButton' : 'games.solo.check')} onPress={() => void send()} busy={busy} disabled={busy || picked === null} />
      </View>
    </BottomSheet>
  );
}

/** How the case went, on top of the file once the accusation is over. */
function Solution({ correction, board }: { correction: DetectiveCorrection; board: Board }): React.JSX.Element {
  const { t } = useI18n();
  const reader = useReader();
  const dir = useDirection();
  const culprit = board.suspects.find((s) => s.id === correction.culprit);
  const text = [dir.text, { color: INK.ink }];
  return (
    <IndexCard testID="detective-solution">
      <Text style={[...text, styles.solutionTitle]} accessibilityRole="header">
        {t('games.detective.solution')}
      </Text>
      {culprit ? (
        <View style={[styles.titleRow, { flexDirection: dir.row }]}>
          <Portrait suspect={culprit} size={64} />
          <Text style={[...text, styles.solutionTitle, styles.shrink]}>{t('games.detective.culprit', { name: culprit.name })}</Text>
        </View>
      ) : null}
      {correction.solution ? <Text style={[...text, styles.body]}>{meaningShown(correction.solution, reader) ?? correction.solution.en}</Text> : null}
      {(correction.walk ?? []).map((w) => (
        <View key={w.step} style={styles.note}>
          <Text style={[dir.text, styles.muted, { color: INK.ink3 }]}>{meaningShown(w.prompt, reader) ?? w.prompt.en}</Text>
          <Text style={[...text, styles.noteAnswer]}>{meaningShown(w.answer, reader) ?? w.answer.en}</Text>
        </View>
      ))}
    </IndexCard>
  );
}

/** The marks a player may leave on a suspect while reading, in the order they are offered. */
const SUSPECT_NOTES = ['innocent', 'suspicious', 'unsure'] as const;
type SuspectNote = (typeof SUSPECT_NOTES)[number];
const NOTE_KEY: Record<SuspectNote, TranslationKey> = {
  innocent: 'games.detective.notes.innocent',
  suspicious: 'games.detective.notes.suspicious',
  unsure: 'games.detective.notes.unsure',
};

/**
 * The player's own marks on one suspect, three in a row the card wide: a notebook, not an answer, so they are never
 * sent and last only while the case is open. Tapping the chosen mark again clears it.
 */
function SuspectNotes({ name, note, onNote }: { name: string; note: SuspectNote | undefined; onNote: (note: SuspectNote | undefined) => void }): React.JSX.Element {
  const { t } = useI18n();
  const room = useRoom();
  const dir = useDirection();
  return (
    <View style={[styles.marks, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('games.detective.notes.label', { name })}>
      {SUSPECT_NOTES.map((n) => {
        const on = note === n;
        return (
          <PressableScale
            key={n}
            onPress={() => {
              haptic('tap');
              onNote(on ? undefined : n);
            }}
            accessibilityRole="radio"
            accessibilityLabel={t(NOTE_KEY[n])}
            accessibilityState={{ checked: on }}
            style={[styles.mark, { backgroundColor: on ? NOTE_INK[n] : room.paper }]}
          >
            <Icon name={NOTE_ICON[n]} size={20} color={on ? '#ffffff' : INK.ink3} />
          </PressableScale>
        );
      })}
    </View>
  );
}

/** A suspect's mugshot pinned to the board, stamped with the player's mark, with the marks to choose at its foot. */
function SuspectCard({
  suspect,
  tilt,
  photo,
  note,
  onNote,
}: {
  suspect: Suspect;
  tilt: number;
  photo: number;
  note: SuspectNote | undefined;
  onNote: (note: SuspectNote | undefined) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const reader = useReader();
  return (
    <PaperSheet style={[styles.suspect, { transform: [{ rotate: `${tilt}deg` }] }]}>
      <Pin />
      <Portrait suspect={suspect} size={photo}>
        {note ? <Stamp label={t(NOTE_KEY[note])} ink={NOTE_INK[note]} photo={photo} /> : null}
      </Portrait>
      <Text style={[styles.suspectName, { color: INK.ink }]}>{suspect.name}</Text>
      <Text style={[styles.suspectAbout, { color: INK.ink3 }]}>{meaningShown(suspect.about, reader) ?? suspect.about.en}</Text>
      <View style={styles.grow} />
      <SuspectNotes name={suspect.name} note={note} onNote={onNote} />
    </PaperSheet>
  );
}

/** The case file: a manila folder with its tab, the case typed on a white label. */
function CaseFile({ title, intro }: { title: string; intro: string }): React.JSX.Element {
  const room = useRoom();
  const dir = useDirection();
  const shadow = usePaperShadow();
  const mirror = dir.row === 'row-reverse';
  return (
    <View style={styles.file}>
      <View style={[styles.fileTab, { backgroundColor: room.manila }, mirror ? styles.fileTabEnd : styles.fileTabStart]} aria-hidden />
      <View style={[styles.fileBody, { backgroundColor: room.manila }, shadow, mirror ? styles.fileBodyEnd : styles.fileBodyStart]}>
        <View style={[styles.fileLabel, { backgroundColor: room.paperWhite, alignSelf: mirror ? 'flex-end' : 'flex-start' }]}>
          <Text style={[dir.text, styles.caseTitle, { color: INK.ink }]} accessibilityRole="header">
            {title}
          </Text>
        </View>
        <Text style={[dir.text, styles.body, { color: INK.ink2 }]}>{intro}</Text>
      </View>
    </View>
  );
}

function CaseRound({ round, dialect }: { round: Round; dialect: GameDialect }): React.JSX.Element | null {
  const { t } = useI18n();
  const reader = useReader();
  const dir = useDirection();
  const room = useRoom();
  const { board, spend, spending, error } = useBoard(round);
  const [notes, setNotes] = useState<Record<string, SuspectNote | undefined>>({});
  const [wall, onWall] = useWidth();
  const [answering, setAnswering] = useState(false);
  if (!board) return null;
  const look = round.result && !round.result.done ? (round.result.hint?.look ?? []) : [];
  const name = (id: string | null) => board.suspects.find((s) => s.id === id)?.name ?? null;
  const text = [dir.text, { color: INK.ink }];
  const muted = [dir.text, styles.muted, { color: INK.ink3 }];
  const canSpend = board.hintsLeft > 0 && !spending;
  const mirror = dir.row === 'row-reverse';
  const start = mirror ? 'flex-end' : 'flex-start';

  // As many columns of suspects as fit at their least width, every card in a row as tall as the tallest.
  const roomy = wall ? Math.floor((wall + COL_GAP) / (MIN_CARD + COL_GAP)) : 2;
  const cols = wall && roomy < 2 ? (wall >= 2 * NARROW_CARD + COL_GAP ? 2 : 1) : roomy;
  const cardWidth = wall ? (wall - COL_GAP * (cols - 1)) / cols : 150;
  const photo = Math.min(MAX_PHOTO, Math.max(48, Math.floor(cardWidth - 16)));
  const rows: Suspect[][] = [];
  for (let i = 0; i < board.suspects.length; i += cols) rows.push(board.suspects.slice(i, i + cols));

  const { item, result } = round;
  const over = result?.done ? result.correction : null;
  const solved = item.kind === 'accuse' ? over : null;
  const right = item.kind === 'accuse' ? null : over?.correctIndex !== undefined ? item.options[over.correctIndex] : undefined;

  return (
    <SoloPage
      // The case stays where it is being read; only its solution is shown from the top.
      keepEnd={false}
      turn={solved ? 1 : 0}
      told={right ? <Text style={[...text, styles.told]}>{meaningShown(right, reader) ?? right.en}</Text> : null}
      foot={<QuestionFoot round={round} board={board} onAnswer={() => setAnswering(true)} />}
    >
      <View style={styles.case}>
        {solved ? <Solution correction={solved} board={board} /> : null}
        <CaseFile title={meaningShown(board.title, reader) ?? board.title.en} intro={meaningShown(board.intro, reader) ?? board.intro.en} />

        <CorkBoard label={t('games.detective.board')}>
          <Plate label={t('games.detective.board')} />
          <TapeLabel label={t('games.detective.suspects')} start={start} />
          <Text style={[dir.text, styles.body, { color: room.onCork }]}>{t('games.detective.notes.hint')}</Text>
          <View style={styles.suspects} onLayout={onWall}>
            {rows.map((row, r) => (
              <View key={r} style={[styles.suspectRow, { flexDirection: dir.row }]}>
                {row.map((s, c) => (
                  <SuspectCard
                    key={s.id}
                    suspect={s}
                    tilt={(((r * cols + c) % 3) - 1) * 1.2}
                    photo={photo}
                    note={notes[s.id]}
                    onNote={(note) => setNotes((was) => ({ ...was, [s.id]: note }))}
                  />
                ))}
                {Array.from({ length: cols - row.length }, (_, k) => (
                  <View key={`empty-${k}`} style={styles.grow} />
                ))}
              </View>
            ))}
          </View>
          <TapeLabel label={t('games.detective.evidence')} start={start} />
          <View style={styles.evidence}>
            {board.evidence.map((e, i) => (
              <EvidenceCard
                key={e.id}
                card={e}
                from={name(e.from)}
                look={look.includes(e.id)}
                canSpend={canSpend}
                onTranslate={() => void spend(e.id)}
                dialect={dialect}
                tilt={((i % 3) - 1) * 0.8}
              />
            ))}
          </View>
        </CorkBoard>

        <PaperSheet style={styles.panel}>
          <View style={[styles.titleRow, { flexDirection: dir.row }]}>
            <Icon name="lightbulb" size={20} color={INK.ink} grows />
            <Text style={[...text, styles.panelTitle]}>{t('games.detective.hintsLeft', { n: board.hintsLeft })}</Text>
          </View>
          <Text style={muted}>{t('games.detective.hintsFew')}</Text>
          {board.hints.map((h, i) => (
            <Text key={i} style={[...text, styles.hint, { backgroundColor: room.kraft }, mirror ? styles.hintEnd : styles.hintStart]}>
              {meaningShown(h, reader) ?? h.en}
            </Text>
          ))}
          {/* A quieter button than Check: green is for a right answer, and a hint is no answer. */}
          <ClayButton label={t('games.detective.hint')} icon="lightbulb" tone="neutral" size="large" onPress={() => void spend()} busy={spending} disabled={!canSpend || !board.moreHints} />
          {error ? <Text style={[dir.text, { color: INK.red }]}>{error}</Text> : null}
        </PaperSheet>

        <PaperSheet style={[styles.notebook, mirror ? styles.notebookEnd : styles.notebookStart]} label={t('games.detective.notebook')} testID="detective-notebook">
          <SpiralHoles />
          <MarginLine side={mirror ? 'right' : 'left'} at={18} />
          <RuledLines top={NOTEBOOK_TOP} bottom={NOTEBOOK_BOTTOM} />
          <View style={[styles.notebookTitle, { flexDirection: dir.row }]}>
            <Icon name="notebook" size={20} color={INK.ink} grows />
            <Text style={[...text, styles.panelTitle, styles.lined]}>{t('games.detective.notebook')}</Text>
          </View>
          {board.notebook.length === 0 ? <Text style={[...muted, styles.lined]}>{t('games.detective.notebookEmpty')}</Text> : null}
          {board.notebook.map((n) => (
            <View key={n.step}>
              <Text style={[...muted, styles.lined]}>{meaningShown(n.prompt, reader) ?? n.prompt.en}</Text>
              <Text style={[...text, styles.noteAnswer, styles.lined]}>{meaningShown(n.answer, reader) ?? n.answer.en}</Text>
            </View>
          ))}
        </PaperSheet>
      </View>
      <AnswerSheet round={round} board={board} visible={answering} onClose={() => setAnswering(false)} />
    </SoloPage>
  );
}

/** The notebook's writing starts under its spiral and ends a little above its foot, so the rules frame it. */
const NOTEBOOK_TOP = 24;
const NOTEBOOK_BOTTOM = 12;

export function DetectiveScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { scheme } = useTheme();
  const dialect = useCourseDialect();
  const { availability, failed, reload } = useAvailability(dialect);
  const standing = useStanding('detective', dialect);

  const game = availability?.games.find((g) => g.id === 'detective');
  const difficulties = availability ? (game?.difficulties ?? []) : null;
  const tone = TONES[scheme][GAME.tone];

  return (
    <SoloGameShell<DetectiveItemView, DetectiveHint, DetectiveCorrection, DetectiveBoardView>
      game="detective"
      dialect={dialect}
      title={t('games.detective.name')}
      blurb={t('games.detective.intro')}
      line={t('games.card.detective')}
      difficulties={difficulties}
      unread={failed && !availability ? reload : undefined}
      standing={standing}
      renderRound={(round) => (
        <DetectiveRoom key={round.sessionId}>
          <CaseRound round={round} dialect={dialect} />
        </DetectiveRoom>
      )}
      explain={(why) => (why === 'step' ? t('games.detective.why.step') : why === 'accuse' ? t('games.detective.why.accuse') : null)}
      onExit={onExit}
      tone={tone.fill}
    />
  );
}

const styles = StyleSheet.create({
  case: { gap: spacing.lg },
  ask: { gap: spacing.ms },
  asked: { gap: spacing.xs },
  told: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  answers: { paddingBottom: spacing.md, gap: spacing.md },
  file: { paddingTop: 14 },
  fileTab: { position: 'absolute', top: 0, width: '38%', height: 16, borderTopLeftRadius: radii.xs, borderTopRightRadius: radii.xs },
  fileTabStart: { left: 0 },
  fileTabEnd: { right: 0 },
  fileBody: { borderRadius: radii.sm, padding: spacing.md, gap: spacing.sm },
  fileBodyStart: { borderTopLeftRadius: radii.none },
  fileBodyEnd: { borderTopRightRadius: radii.none },
  fileLabel: { paddingHorizontal: 10, paddingVertical: 3, maxWidth: '100%' },
  caseTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  body: { fontSize: typography.sizes.text, lineHeight: 22 },
  muted: { fontSize: typography.sizes.text, lineHeight: 21 },
  indexCard: { gap: spacing.sm, padding: spacing.md, paddingTop: spacing.lg + 4 },
  redRule: { position: 'absolute', top: 12, left: 0, right: 0, height: 2, backgroundColor: INK.margin },
  suspects: { gap: 22, paddingTop: 6 },
  suspectRow: { gap: COL_GAP, alignItems: 'stretch' },
  suspect: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6, padding: 8, paddingBottom: 10 },
  // centred like the line under it, so a name that wraps stays under its picture
  suspectName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  suspectAbout: { fontSize: typography.sizes.text, lineHeight: 20, textAlign: 'center' },
  grow: { flexGrow: 1, flexBasis: 0 },
  marks: { alignSelf: 'stretch', gap: 1, borderWidth: 1, borderColor: INK.edge, borderRadius: radii.sm, overflow: 'hidden', backgroundColor: INK.rule },
  mark: { flex: 1, minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  evidence: { gap: 26, paddingTop: 10 },
  card: { padding: spacing.md, paddingTop: spacing.lg, gap: spacing.sm },
  cardSpiralStart: { paddingTop: spacing.lg + 6, paddingLeft: spacing.md + 14 },
  cardSpiralEnd: { paddingTop: spacing.lg + 6, paddingRight: spacing.md + 14 },
  cardLook: { borderWidth: 3 },
  cardKind: { alignItems: 'center', gap: 6 },
  cardKindText: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  cardFrom: { fontWeight: typography.weights.regular },
  doubleRule: { gap: 2, marginTop: -2 },
  ruleLine: { height: 1, backgroundColor: INK.edge },
  cardKu: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 26 },
  listen: { alignSelf: 'flex-start', alignItems: 'center', gap: spacing.xs, minHeight: MIN_TOUCH_TARGET, paddingHorizontal: spacing.md, borderWidth: 1.5, borderBottomWidth: 3, borderRadius: radii.pill },
  listenText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  cardMeaning: { paddingTop: spacing.sm, borderTopWidth: 1, fontSize: typography.sizes.text, lineHeight: 22 },
  unknown: { flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: 1 },
  unknownText: { fontSize: typography.sizes.text },
  translate: { alignItems: 'center', gap: 4, minHeight: MIN_TOUCH_TARGET, paddingHorizontal: spacing.md, borderWidth: 1, borderRadius: radii.pill },
  panel: { padding: spacing.md, gap: spacing.sm },
  panelTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  titleRow: { alignItems: 'center', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  count: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  question: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  options: { gap: spacing.sm },
  option: {
    minHeight: MIN_TOUCH_TARGET + 6,
    borderWidth: 1.5,
    borderBottomWidth: 4,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    justifyContent: 'center',
  },
  optionPicked: { borderWidth: 2, borderBottomWidth: 4 },
  optionText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  accused: { flexWrap: 'wrap', gap: spacing.sm },
  accusedSlot: { width: '48%', flexGrow: 1 },
  accuseFace: { alignItems: 'center', gap: 6, paddingVertical: 2 },
  accuseName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  solutionTitle: { fontWeight: typography.weights.semibold },
  hint: { padding: spacing.sm, fontSize: typography.sizes.text, lineHeight: 22 },
  hintStart: { borderLeftWidth: 3, borderLeftColor: INK.red },
  hintEnd: { borderRightWidth: 3, borderRightColor: INK.red },
  notebook: { paddingTop: NOTEBOOK_TOP, paddingBottom: NOTEBOOK_BOTTOM },
  notebookStart: { paddingLeft: 30, paddingRight: spacing.md },
  notebookEnd: { paddingLeft: spacing.md, paddingRight: 30 },
  notebookTitle: { alignItems: 'center', gap: spacing.sm, height: NOTEBOOK_LINE },
  lined: { fontSize: typography.sizes.text, lineHeight: NOTEBOOK_LINE },
  note: { gap: 2 },
  noteAnswer: { fontWeight: typography.weights.semibold },
});
