import { memo, useMemo, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { GestureDetector, type TapGesture } from 'react-native-gesture-handler';
import Moving, { useAnimatedProps, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { ArabicScript, Text } from '../theme/Text';
import Svg, { Path, SvgXml } from 'react-native-svg';
import {
  DEFAULT_PAPER,
  DEFAULT_WRITING_FONT,
  NOTE_TEXT,
  PAPER_EDGE,
  PAPER_H,
  PAPER_PRINT,
  PAPER_W,
  isRtlText,
  letterEdgeSvg,
  letterPaperSvg,
  paintColor,
  paperColors,
  paperInsets,
  paperLay,
  strokeEnd,
  strokeLayers,
  strokePasses,
  strokeStart,
  type Ink,
  type LetterDecor,
  type LetterPaper,
  type Paint,
  type PaperColors,
  type PaperEdge,
  type PaperFeel,
  type PaperNote,
  type PaperStroke,
  type PaperStyle,
  type PaperTone,
  type StrokePass,
} from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import type { Translate } from '../api/errors';
import { reachSlop, type HitSlop } from '../a11y/a11y';
import { useTheme } from '../theme/ThemeProvider';
import type { Held } from '../theme/useHolding';
import { fontScaleCap, layout, radii, typography } from '../theme/tokens';
import { Icon } from '../theme/Icon';
import { DRAWING_DEEPEST, NOTE_WIDTH, pagesFor, type Pen } from './paperKit';
import type { LiveLine } from './usePen';
import { usePageWidth } from '../theme/pageWidth';
import { FONT_NAME, faceStyle, fontOf, useWritingFaces } from '../writing/faces';
import { SheetShade } from '../writing/SheetShade';
import { TypedInk } from '../writing/TypedInk';
import { PaperLayers } from './PaperLayers';
import { StickerLayer } from './StickerArt';
import { paperStickers } from './stickerKit';

/**
 * A sheet of letter paper, as read and as written on (LetterComposer.tsx): the paper from the shared picture
 * (art/letter-paper.ts) with a real sheet's grain over it, the drawing, the writing on its rules in the face
 * its writer chose, the notes and the stickers. The website draws the same page.
 *
 * The page is laid out in its own units (shared PAPER_W wide) and scaled to the screen, so writing wraps exactly
 * where it did for its writer on any phone. Paper keeps its colours in dark mode. The writing and notes are real
 * text, so Kurdish scripts shape properly and screen readers read them; the picture is decorative, and the sheet
 * describes itself in words.
 */

export const HIDDEN = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

/** Each paper's line style and colour by name, for screen readers. */
export const STYLE_NAME: Readonly<Record<PaperStyle, TranslationKey>> = {
  plain: 'letters.paper.style.plain',
  lined: 'letters.paper.style.lined',
  margin: 'letters.paper.style.margin',
  grid: 'letters.paper.style.grid',
  dotted: 'letters.paper.style.dotted',
  kilim: 'letters.paper.style.kilim',
  mountains: 'letters.paper.style.mountains',
  pomegranate: 'letters.paper.style.pomegranate',
  tulips: 'letters.paper.style.tulips',
};
export const TONE_NAME: Readonly<Record<PaperTone, TranslationKey>> = {
  cream: 'letters.paper.tone.cream',
  white: 'letters.paper.tone.white',
  rose: 'letters.paper.tone.rose',
  sky: 'letters.paper.tone.sky',
  sage: 'letters.paper.tone.sage',
  lavender: 'letters.paper.tone.lavender',
  azure: 'letters.paper.tone.azure',
  kraft: 'letters.paper.tone.kraft',
  clay: 'letters.paper.tone.clay',
  pomegranate: 'letters.paper.tone.pomegranate',
  forest: 'letters.paper.tone.forest',
  sea: 'letters.paper.tone.sea',
  night: 'letters.paper.tone.night',
};
/** What a paper is made of and how it ends; without either it is smooth and straight. */
export const FEEL_NAME: Readonly<Record<PaperFeel | 'smooth', TranslationKey>> = {
  smooth: 'letters.paper.feel.smooth',
  rough: 'letters.paper.feel.rough',
  fibre: 'letters.paper.feel.fibre',
  linen: 'letters.paper.feel.linen',
  petals: 'letters.paper.feel.petals',
  flecks: 'letters.paper.feel.flecks',
  clouds: 'letters.paper.feel.clouds',
  aged: 'letters.paper.feel.aged',
  chalk: 'letters.paper.feel.chalk',
};
export const EDGE_NAME: Readonly<Record<PaperEdge | 'straight', TranslationKey>> = {
  straight: 'letters.paper.edge.straight',
  torn: 'letters.paper.edge.torn',
  holes: 'letters.paper.edge.holes',
  stamp: 'letters.paper.edge.stamp',
  taped: 'letters.paper.edge.taped',
};
export const PAINT_NAME: Readonly<Record<Paint, TranslationKey>> = {
  navy: 'letters.paint.navy',
  charcoal: 'letters.paint.charcoal',
  sepia: 'letters.paint.sepia',
  forest: 'letters.paint.forest',
  crimson: 'letters.paint.crimson',
  plum: 'letters.paint.plum',
  teal: 'letters.paint.teal',
  gold: 'letters.paint.gold',
  sun: 'letters.paint.sun',
  leaf: 'letters.paint.leaf',
  rosehip: 'letters.paint.rosehip',
  sea: 'letters.paint.sea',
  sand: 'letters.paint.sand',
  white: 'letters.paint.white',
};
export const inkName = (ink: Ink): TranslationKey => PAINT_NAME[ink];

/** A paper in words: its colour and lines, then what it is made of and how it ends where either is not plain. */
export function paperName(t: Translate, { tone, style, feel, edge }: LetterPaper): string {
  const parts = [t('letters.paper.describe', { tone: t(TONE_NAME[tone]), style: t(STYLE_NAME[style]) })];
  if (feel) parts.push(`${t(FEEL_NAME[feel])}.`);
  if (edge) parts.push(`${t(EDGE_NAME[edge])}.`);
  return parts.join(' ');
}

/** The sheet described in words: its paper, its face unless the app's own, and whether something is drawn or stuck on it. */
export function describePaper(t: Translate, decor: { paper: LetterPaper; strokes: readonly PaperStroke[]; notes: readonly PaperNote[] }): string {
  const { paper, strokes, notes } = decor;
  const parts = [paperName(t, paper)];
  const font = fontOf(paper);
  if (font !== DEFAULT_WRITING_FONT) parts.push(t('letters.paper.describeFace', { face: t(FONT_NAME[font]) }));
  if (strokes.length > 0) parts.push(t('letters.paper.hasDrawing'));
  if (notes.length === 1) parts.push(t('letters.paper.hasNote'));
  else if (notes.length > 1) parts.push(t('letters.paper.hasNotes', { count: notes.length }));
  return parts.join(' ');
}

/** A sheet's width before layout reports it: the screen width inside its gutters, or a phone's where there is no screen (tests). */
export function useSheetWidth(bleed = 0): [number, (w: number) => void] {
  const screen = usePageWidth();
  const [measured, setMeasured] = useState(0);
  const guess = (screen > 0 ? screen - layout.gutter * 2 : 340) + bleed * 2;
  return [measured > 0 ? measured : guess, setMeasured];
}

/** A sheet's colours: its own whatever the theme, except the hairline round it. */
export function useSheetColors(paper: LetterPaper): PaperColors {
  const { scheme } = useTheme();
  return useMemo(() => paperColors(paper, scheme), [paper, scheme]);
}

/**
 * The writing's type at `scale` points per page unit, in its paper's face and size, lines one rule apart. `text`
 * chooses the face's half for its script (writing/faces.ts). Set it inside `ArabicScript` false, so the sheet keeps
 * its measure whatever the reader's language.
 */
export function writingType(scale: number, paper: LetterPaper, text = ''): TextStyle {
  const { text: size, rule } = paperLay(paper);
  return faceStyle(fontOf(paper), text, size * scale, rule * scale);
}

/** The writing's frame: from its first line down, inset as the paper's style asks. */
export function writingFrame(paper: LetterPaper, scale: number): ViewStyle {
  const inset = paperInsets(paper);
  return { paddingTop: paperLay(paper).top * scale, paddingLeft: inset.left * scale, paddingRight: inset.right * scale };
}

/** A letter's direction comes from its own script; an empty one follows the screen. */
export function writingDirection(body: string, screenRtl: boolean): TextStyle {
  const rtl = body.trim().length > 0 ? isRtlText(body) : screenRtl;
  return { writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' };
}

/**
 * The paper with its rules, margin, squares or dots and a real sheet's grain, plus the drawing when it is
 * only being looked at, drawn as the composer draws it (`StrokeLines`).
 */
export const PaperPicture = memo(function PaperPicture({
  paper,
  strokes,
  length,
  width,
  bent,
}: {
  paper: LetterPaper;
  strokes?: readonly PaperStroke[];
  /** In page units: the picture goes no further than a drawing may, and the sheet's colour fills the rest. */
  length: number;
  width: number;
  /** The sheet stands in the typewriter, and bends away round it at both ends. */
  bent?: boolean;
}): React.JSX.Element | null {
  const { t } = useI18n();
  const drawn = Math.min(length, DRAWING_DEEPEST);
  // Titled in the reader's language (it would default to English), though screen readers read the sheet around it.
  const title = describePaper(t, { paper, strokes: NONE, notes: NONE_NOTES });
  const goesOn = length > drawn;
  const xml = useMemo(() => (width > 0 ? letterPaperSvg({ paper, length: drawn, goesOn, width, title, edged: !paper.feel }) : ''), [paper, drawn, goesOn, width, title]);
  // Where the paper is painted, its ends are drawn over the painting.
  const ends = useMemo(() => (width > 0 && paper.feel ? letterEdgeSvg({ paper, length: drawn, goesOn, width }) : null), [paper, drawn, goesOn, width]);
  const colors = useMemo(() => paperColors(paper), [paper]);
  if (!xml) return null;
  const tall = (drawn * width) / PAPER_W;
  const cut = paper.edge ? PAPER_EDGE[paper.edge] : null;
  const [head, foot] = cut ? [((cut.head - PAST) * width) / PAPER_W, goesOn ? 0 : ((cut.foot - PAST) * width) / PAPER_W] : [0, 0];
  return (
    <>
      <View {...HIDDEN} pointerEvents="none" style={[styles.picture, { height: tall }]}>
        <SvgXml xml={xml} width={width} height={tall} />
        <PaperLayers paper={paper} width={width} top={head} height={tall - head - foot} />
        {ends ? <SvgXml xml={ends} width={width} height={tall} style={StyleSheet.absoluteFill} /> : null}
      </View>
      <SheetShade colors={colors} length={length} width={width} bent={bent} flecked={fontOf(paper) === 'typewriter' && !paper.feel && paperInsets(paper).right - FLECK_ROOM} />
      {strokes && strokes.length > 0 ? <StrokeLines strokes={strokes} tone={paper.tone} length={length} width={width} /> : null}
    </>
  );
});

/** One stroke, every pass of its paint as the shared rules lay it down (`strokeLayers`): a pencil's grain, a crayon's wax. */
const StrokeShape = memo(function StrokeShape({ stroke, tone }: { stroke: Pick<PaperStroke, 'tool' | 'color' | 'width' | 'points'>; tone: PaperTone }) {
  const color = paintColor(stroke.color, tone);
  return (
    <>
      {strokeLayers(stroke).map((layer, i) =>
        layer.d ? (
          <Path
            key={i}
            d={layer.d}
            stroke={color}
            strokeWidth={layer.width}
            strokeOpacity={layer.opacity}
            strokeLinecap={layer.cap}
            strokeLinejoin="round"
            strokeDasharray={layer.dash ? `${layer.dash[0]} ${layer.dash[1]}` : undefined}
            fill="none"
          />
        ) : null,
      )}
    </>
  );
});

/** How strongly lines under the eraser still show while it is on them, before they fade away. */
export const RUBBED = 0.3;

/**
 * The drawing as native lines over the paper, so adding a line draws only that line. Lines the eraser is on (`rubbed`, by
 * place) are set apart at `fade`, which falls to nothing as they go.
 */
export function StrokeLines({
  strokes,
  tone,
  length,
  width,
  rubbed,
  fade,
}: {
  strokes: readonly PaperStroke[];
  tone: PaperTone;
  length: number;
  width: number;
  rubbed?: ReadonlySet<number>;
  fade?: Animated.Value;
}): React.JSX.Element {
  const drawn = Math.min(length, DRAWING_DEEPEST);
  const height = (drawn * width) / PAPER_W;
  const out = rubbed && rubbed.size > 0 ? rubbed : null;
  return (
    <View {...HIDDEN} pointerEvents="none" style={[styles.picture, { height }]}>
      <Svg width={width} height={height} viewBox={`0 0 ${PAPER_W} ${drawn}`} testID="letter-paper-strokes">
        {strokes.map((s, i) => (out?.has(i) ? null : <StrokeShape key={i} stroke={s} tone={tone} />))}
      </Svg>
      {out ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade ?? RUBBED }]}>
          <Svg width={width} height={height} viewBox={`0 0 ${PAPER_W} ${drawn}`} testID="letter-paper-rubbed">
            {strokes.map((s, i) => (out.has(i) ? <StrokeShape key={i} stroke={s} tone={tone} /> : null))}
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

const LivePath = Moving.createAnimatedComponent(Path);
/** Lines ready for the pen: the one under the finger, and those begun before the app has drawn the one before. */
const LIVE_LINES = 3;

/**
 * The lines a finger is drawing (usePen.ts), over the drawing and apart from it, so nothing but them is drawn again as they
 * grow. They are numbered on from `first`, the next the drawing will have: a line leaves here as it is drawn there.
 */
export function LiveLines({
  lines,
  first,
  pen,
  tone,
  length,
  width,
}: {
  lines: SharedValue<LiveLine[]>;
  first: number;
  pen: Pen;
  tone: PaperTone;
  length: number;
  width: number;
}): React.JSX.Element {
  const drawn = Math.min(length, DRAWING_DEEPEST);
  const height = (drawn * width) / PAPER_W;
  const color = paintColor(pen.color, tone);
  return (
    <View {...HIDDEN} pointerEvents="none" style={[styles.picture, { height }]}>
      <Svg width={width} height={height} viewBox={`0 0 ${PAPER_W} ${drawn}`} testID="letter-paper-live">
        {Array.from({ length: LIVE_LINES }, (_, i) => first + i).map((n) =>
          strokePasses(pen).map((pass, i) => <LivePass key={`${n}-${i}`} lines={lines} n={n} pass={pass} at={i} color={color} />),
        )}
      </Svg>
    </View>
  );
}

/** One pass of a live line's paint, lengthened by the phone's own thread. */
function LivePass({ lines, n, pass, at, color }: { lines: SharedValue<LiveLine[]>; n: number; pass: StrokePass; at: number; color: string }): React.JSX.Element {
  const { dx, dy } = pass;
  const path = useAnimatedProps(() => {
    const line = lines.get().find((one) => one.n === n);
    return { d: line ? strokeStart(line.points, dx, dy) + (line.curves[at] ?? '') + strokeEnd(line.points, dx, dy) : '' };
  });
  return (
    <LivePath
      animatedProps={path}
      stroke={color}
      strokeWidth={pass.width}
      strokeOpacity={pass.opacity}
      strokeLinecap={pass.cap}
      strokeLinejoin="round"
      strokeDasharray={pass.dash ? `${pass.dash[0]} ${pass.dash[1]}` : undefined}
      fill="none"
    />
  );
}

/** The height of the box a note is centred in, in page units: taller than any note. */
const NOTE_BOX = 520;

/**
 * A note on the paper, in its colour and size, centred where it was put and turned as placed. Only the note itself
 * takes touches, so the paper round it stays touchable. One a finger can move (`held`) is laid out round the sheet's corner
 * and moved from there.
 */
export function NoteMark({
  note,
  tone,
  scale,
  selected = false,
  held,
  label,
  actions,
  onAction,
  testID,
}: {
  note: PaperNote;
  tone: PaperTone;
  scale: number;
  /** The note being edited, ringed so it is clear which one the tools act on. */
  selected?: boolean;
  held?: { thing: Held; touch: TapGesture; reach: HitSlop };
  label: string;
  actions?: { name: string; label: string }[];
  onAction?: (name: string) => void;
  testID?: string;
}): React.JSX.Element {
  const colors = paperColors({ ...DEFAULT_PAPER, tone });
  const size = NOTE_TEXT[note.size] * scale;
  const at = held ? { x: 0, y: 0 } : note;
  const box = [
    styles.noteBox,
    { left: (at.x - NOTE_WIDTH / 2) * scale, top: (at.y - NOTE_BOX / 2) * scale, width: NOTE_WIDTH * scale, height: NOTE_BOX * scale },
  ];
  const mark = (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityActions={actions}
      onAccessibilityAction={onAction ? (e) => onAction(e.nativeEvent.actionName) : undefined}
      hitSlop={held?.reach}
      testID={testID}
      style={[
        styles.note,
        { transform: [{ rotate: `${note.turn}deg` }], paddingHorizontal: 10 * scale, paddingVertical: 4 * scale },
        selected ? { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.muted } : styles.noteQuiet,
      ]}
    >
      <Text
        allowFontScaling={false}
        style={[styles.noteText, writingDirection(note.text, false), { fontSize: size, lineHeight: size * 1.25, color: paintColor(note.color, tone), textAlign: 'center' }]}
      >
        {note.text || ' '}
      </Text>
    </View>
  );
  if (!held) {
    return (
      <View pointerEvents="box-none" style={box}>
        {mark}
      </View>
    );
  }
  return (
    <HeldBox thing={held.thing} scale={scale} style={box}>
      <GestureDetector gesture={held.touch}>{mark}</GestureDetector>
    </HeldBox>
  );
}

/** A note's box, where the finger has it. */
function HeldBox({ thing: { x, y }, scale, style, children }: { thing: Held; scale: number; style: StyleProp<ViewStyle>; children: ReactNode }): React.JSX.Element {
  const stands = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() * scale }, { translateY: y.get() * scale }] }));
  return (
    <Moving.View pointerEvents="box-none" style={[style, stands]}>
      {children}
    </Moving.View>
  );
}

/** How far round a note a finger still takes it: a small one is a line of small writing. */
export function noteReach(size: PaperNote['size'], scale: number): HitSlop {
  const tall = (NOTE_TEXT[size] * 1.25 + 8) * scale;
  return reachSlop(tall, tall);
}

/**
 * A letter as it is read on its own paper: sender and time at the top, then the writing, drawing, notes and stickers. A
 * letter without decor is on the default paper.
 */
export function LetterOnPaper({
  body,
  decor,
  from,
  when,
  pinned = false,
  testID,
}: {
  body: string;
  decor: LetterDecor | null;
  from: string;
  when: string;
  /** The letter is the one on your widget. */
  pinned?: boolean;
  testID?: string;
}): React.JSX.Element {
  const { t, rtl } = useI18n();
  useWritingFaces();
  const paper = decor?.paper ?? DEFAULT_PAPER;
  const strokes = decor?.strokes ?? NONE;
  const notes = decor?.notes ?? NONE_NOTES;
  const stickers = useMemo(() => paperStickers(decor?.stickers), [decor?.stickers]);
  const colors = useSheetColors(paper);
  const [width, setWidth] = useSheetWidth();
  const [written, setWritten] = useState(0);
  const scale = width / PAPER_W;
  const lay = paperLay(paper);
  const length = pagesFor(scale > 0 ? lay.top + written / scale + lay.foot : 0, strokes, notes, stickers) * PAPER_H;
  // Who it is from stands at the head, or under what is printed there.
  const headTop = 34 + (PAPER_PRINT[paper.style]?.head ?? 0) * 0.86 + (paper.edge ? PAPER_EDGE[paper.edge].head : 0);
  const inset = paperInsets(paper);
  const typed = fontOf(paper) === 'typewriter';
  const type = [writingType(scale, paper, body), writingDirection(body, rtl)];
  const head = `${t('letters.fromWhom', { name: from })}, ${when}. ${describePaper(t, { paper, strokes, notes })}${pinned ? ` ${t('letters.pin.mark')}.` : ''}`;
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.sheet, { height: length * scale, backgroundColor: colors.sheet, borderColor: colors.edge }]}
      testID={testID}
    >
      <PaperPicture paper={paper} strokes={strokes} length={length} width={width} />
      <View
        accessible
        accessibilityLabel={head}
        style={[styles.head, { top: headTop * scale, left: inset.left * scale, right: inset.right * scale, flexDirection: rtl ? 'row-reverse' : 'row' }]}
      >
        <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={1} style={[styles.from, { color: colors.ink }]}>
          {from}
        </Text>
        <View style={[styles.headEnd, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          {pinned ? <Icon name="pin" size={12} color={colors.muted} /> : null}
          <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={1} style={[styles.when, { color: colors.muted }]}>
            {when}
          </Text>
        </View>
      </View>
      <View pointerEvents="box-none" style={writingFrame(paper, scale)}>
        <ArabicScript.Provider value={false}>
          <View>
            {/* A typewriter's ink is drawn in codes of its own, so the words to pick out and copy lie clear over it. */}
            {typed ? (
              <Text {...HIDDEN} allowFontScaling={false} style={[styles.under, type]}>
                <TypedInk text={body} ink={colors.ink} />
              </Text>
            ) : null}
            <Text allowFontScaling={false} selectable onLayout={(e) => setWritten(e.nativeEvent.layout.height)} style={[type, { color: typed ? 'transparent' : colors.ink }]}>
              {body}
            </Text>
          </View>
        </ArabicScript.Provider>
      </View>
      {notes.map((note, i) => (
        <NoteMark key={i} note={note} tone={paper.tone} scale={scale} label={t('letters.paper.noteSaid', { text: note.text })} testID={`letter-note-${i}`} />
      ))}
      <StickerLayer stickers={stickers} frame={{ scale, left: 0, top: 0 }} testID={testID ? `${testID}-stickers` : undefined} />
    </View>
  );
}

/** How far past its sheet a painting goes, in page units, so a torn end never wanders off it. */
const PAST = 14;
/** How far a typewriter's larger flecks keep from its letters, in page units. */
const FLECK_ROOM = 20;

const NONE: readonly PaperStroke[] = [];
const NONE_NOTES: readonly PaperNote[] = [];

const styles = StyleSheet.create({
  // Barely rounded corners, and a hairline where the paper meets the screen.
  sheet: { alignSelf: 'stretch', overflow: 'hidden', borderRadius: radii.xs, borderWidth: StyleSheet.hairlineWidth },
  picture: { position: 'absolute', left: 0, right: 0, top: 0 },
  under: { position: 'absolute', left: 0, right: 0, top: 0 },
  head: { position: 'absolute', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  headEnd: { alignItems: 'center', gap: 4, flexShrink: 0 },
  from: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  when: { fontSize: typography.sizes.text },
  noteBox: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  note: { borderRadius: radii.xs, maxWidth: '100%' },
  noteQuiet: { borderWidth: 1.5, borderColor: 'transparent' },
  noteText: { fontWeight: typography.weights.semibold },
});
