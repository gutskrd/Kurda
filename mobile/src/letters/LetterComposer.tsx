import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import {
  DEFAULT_PAPER,
  LETTER_MAX,
  NOTES_MAX,
  NOTE_MAX,
  STICKERS_MAX,
  checkLetterDecor,
  drawnOn,
  isTypedText,
  letterProblem,
  letterSize,
  letterToSend,
  typedText,
  type DecorProblem,
  type LetterDecor,
  type LetterPaper,
  type LetterProblem,
} from '@kurda/shared';
import { useFontScale } from '../a11y/useFontScale';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useTheme } from '../theme/ThemeProvider';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { fontScaleCap, spacing, typography } from '../theme/tokens';
import { haptic } from '../feedback/haptics';
import { EMPTY_DRAWING, drawingFrom, type Drawing } from '../draw/drawKit';
import { unsized } from './paperKit';
import { PaperDesk, decorOf, placedFrom, type Placed } from './PaperDesk';
import { stuckFrom, type Stuck } from './stickerKit';
import { formatNumber, outOf } from '../i18n/format';
import { faceFamily, fontOf } from '../writing/faces';
import type { PaperHost } from './usePaperScroll';
import { DECOR_PROBLEM } from './errors';
import { draftOf, keepDraft } from './drafts';
import { useAuth } from '../auth/AuthContext';
import { HeldNotice, useAccountHeld } from '../reports/HeldNotice';
import { allowsPictureCheck, pictureCheckAllowed } from '../legal/pictureCheck';

/**
 * Writing a letter on its own sheet of paper, as on the website: the paper desk (PaperDesk.tsx) with the letter's name
 * and a typewriter's counter above it, and Send under it. On a first letter to a stranger Draw is locked and says why:
 * drawings travel only between pen pals.
 *
 * Problems the server would refuse (links, phone numbers, length) show under the sheet while writing, so nothing is
 * refused after sending; emptiness is only reported on send. The page keeps what is being typed above the keyboard
 * (`host`).
 */

/** A letter as it is sent: its words, and its paper with what is drawn and stuck on it. */
export interface ComposedLetter {
  body: string;
  decor: LetterDecor;
}

/** What to tell the writer about a letter that cannot go as it is. */
const PROBLEM: Record<LetterProblem, TranslationKey> = {
  short: 'letters.problem.short',
  long: 'letters.problem.long',
  link: 'letters.problem.link',
  contact: 'letters.problem.contact',
};

/**
 * The paper last written on, for the next sheet: set from the letters home (shared LettersHome `paper`) and again on
 * each send, so a correspondence opened later starts on it too.
 */
let lastPaper: LetterPaper | null = null;
const watching = new Set<() => void>();
export function rememberPaper(paper: LetterPaper | null | undefined): void {
  if (!paper || paper === lastPaper) return;
  lastPaper = paper;
  for (const heard of [...watching]) heard();
}
function watchPaper(heard: () => void): () => void {
  watching.add(heard);
  return () => watching.delete(heard);
}
export function useRememberedPaper(): LetterPaper | null {
  return useSyncExternalStore(watchPaper, () => lastPaper);
}

interface LetterComposerProps {
  label: string;
  /** The send button's label, when it is not your own bird that carries the letter. */
  sendLabel?: string;
  busy: boolean;
  onSend: (letter: ComposedLetter) => void;
  /** The server's refusal, if any. */
  error?: string | null;
  /** Opened by asking to write, so the pen goes straight to the paper. */
  autoFocus?: boolean;
  /** Whether this letter may carry a drawing; not on a first letter to a stranger. */
  canDraw: boolean;
  /** The paper it opens on. */
  paper?: LetterPaper | null;
  /** The page the sheet lies on, held still while drawing and scrolled to keep the writing in sight. */
  host?: PaperHost;
  /** The draft key for where this letter is written from (letters/drafts.ts); the screen drops it once sent. */
  draft?: string;
  testID?: string;
  /** Lays the parts out in the caller's own way, for a page of its own; without it they stand one under another. */
  children?: (parts: LetterParts) => React.ReactNode;
}

/** What a letter is written with: the paper and its tools, the counter, what is wrong with it if anything, and sending it. */
export interface LetterParts {
  desk: React.ReactNode;
  count: React.ReactNode;
  said: React.ReactNode;
  send: () => void;
}

export function LetterComposer(props: LetterComposerProps): React.JSX.Element {
  const held = useAccountHeld();
  // A held account reads its letters as usual; the paper waits until a person has checked the account.
  return held ? <HeldNotice /> : <LetterPaperComposer {...props} />;
}

function LetterPaperComposer({
  label,
  sendLabel,
  busy,
  onSend,
  error,
  autoFocus = false,
  canDraw,
  paper: firstPaper,
  host,
  draft: place,
  testID,
  children,
}: LetterComposerProps): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const id = (part: string): string | undefined => (testID ? `${testID}-${part}` : undefined);

  // A letter left unsent here reopens as it was left.
  const who = useAuth().user?.id ?? null;
  const [left] = useState(() => (place ? draftOf(who, place) : null));
  const [body, setBody] = useState(left?.body ?? '');
  const [tried, setTried] = useState(false);
  const [look, setLook] = useState<LetterPaper>(() => unsized(left?.paper ?? firstPaper ?? DEFAULT_PAPER));
  const setPaper = useCallback((next: LetterPaper): void => setLook(unsized(next)), []);
  // A typewriter writes in its own size, in a letter as in a post; every other face in a letter's. What was drawn on before letters had one stays beside its words.
  const grown = useFontScale({ max: Infinity });
  const [sized] = useState(() => (drawnOn(left) && !isTypedText(left.paper.text) ? left.paper.text : letterSize(grown)));
  const text = look.font === 'typewriter' ? typedText(body) : sized;
  const paper = useMemo<LetterPaper>(() => (text === undefined ? look : { ...look, text }), [look, text]);
  const [drawing, setDrawing] = useState<Drawing>(() => (left && canDraw ? drawingFrom(left.strokes) : EMPTY_DRAWING));
  const [placed, setPlaced] = useState<Placed[]>(() => (left ? placedFrom(left.notes) : []));
  const [stuck, setStuck] = useState<Stuck[]>(() => stuckFrom(left?.stickers));
  const [decorProblem, setDecorProblem] = useState<DecorProblem | null>(null);
  const decor = useMemo(() => decorOf(paper, drawing, placed, stuck), [paper, drawing, placed, stuck]);
  const kept = decor.notes;
  const stickers = decor.stickers;

  // Saved as it is written, so nothing changing around the screen can lose it.
  useEffect(() => {
    if (place) keepDraft(who, place, { body, paper, strokes: canDraw ? [...drawing.strokes] : [], notes: kept, stickers: stickers ?? [] });
  }, [who, place, body, paper, drawing.strokes, kept, stickers, canDraw]);

  // The letter and its notes are checked together, as the server does, so a number split between them is still caught;
  // a note that holds one by itself is named as the one to change.
  const noteHoldsOne = kept.some((n) => ['contact', 'link'].includes(letterProblem(n.text) ?? ''));
  const together = kept.length > 0 && !noteHoldsOne ? letterProblem([body, ...kept.map((n) => n.text)].join(' ')) : null;
  const problem = letterProblem(body) ?? (together === 'contact' || together === 'link' ? together : null);
  const typed = [...body.trim()].length;
  const send = (): void => {
    setTried(true);
    setDecorProblem(null);
    if (problem || busy) return;
    const check = checkLetterDecor(decor, { strokes: canDraw });
    if (!check.ok) {
      haptic('error');
      setDecorProblem(check.problem);
      return;
    }
    const go = (): void => {
      rememberPaper(look);
      onSend({ body, decor: letterToSend(check.value) });
    };
    // A drawing is checked as a picture is, so the first one asks for the same yes.
    if (drawing.strokes.length === 0 || !canDraw || pictureCheckAllowed()) return go();
    void allowsPictureCheck(t).then((yes) => yes && go());
  };
  const bodySaid = problem && (problem !== 'short' || tried) ? t(PROBLEM[problem]) : null;
  const decorSaid = decorProblem ? t(DECOR_PROBLEM[decorProblem], { max: decorProblem === 'too-many-stickers' ? STICKERS_MAX : NOTES_MAX, most: NOTE_MAX }) : null;
  const wrong = bodySaid ?? decorSaid ?? error ?? null;

  const said = wrong ? (
    <Text accessibilityLiveRegion="polite" testID={id('problem')} style={[styles.problem, dir.text, { color: colors.danger }]}>
      {wrong}
    </Text>
  ) : null;
  // A typewriter's counter, quiet in a corner, in the face being written in.
  const count = (
    <Text
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      maxFontSizeMultiplier={fontScaleCap.fixedBox}
      testID={id('count')}
      style={[styles.count, faceFamily(fontOf(paper), '0'), { color: typed > LETTER_MAX ? colors.danger : colors.textSecondary }]}
    >
      {outOf(formatNumber(typed, locale), formatNumber(LETTER_MAX, locale))}
    </Text>
  );
  const desk = (
    <PaperDesk
      label={label}
      hint={t('letters.hint')}
      placeholder={t('letters.placeholder')}
      body={body}
      onBody={setBody}
      paper={paper}
      onPaper={setPaper}
      drawing={drawing}
      onDrawing={setDrawing}
      placed={placed}
      onPlaced={setPlaced}
      stuck={stuck}
      onStuck={setStuck}
      canDraw={canDraw}
      madeStickers={false}
      maxLength={LETTER_MAX + 200}
      autoCorrect={false}
      autoFocus={autoFocus}
      host={host}
      testID={testID}
    />
  );
  if (children) return <>{children({ desk, count, said, send })}</>;

  return (
    <View style={styles.block}>
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <Text style={[styles.label, styles.fill, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
          {label}
        </Text>
        {count}
      </View>
      {desk}
      <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{t('letters.hint')}</Text>
      {said}
      <View style={[styles.actions, { flexDirection: dir.row }]}>
        <ClayButton label={busy ? t('letters.sending') : (sendLabel ?? t('letters.send'))} onPress={send} tone="primary" busy={busy} style={styles.send} testID={id('send')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  head: { alignItems: 'baseline', gap: spacing.sm },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  fill: { flex: 1 },
  hint: { fontSize: typography.sizes.text, lineHeight: 23 },
  count: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'], writingDirection: 'ltr' },
  problem: { fontSize: typography.sizes.text, lineHeight: 23 },
  actions: { alignItems: 'center', gap: spacing.sm },
  send: { flex: 1 },
});
