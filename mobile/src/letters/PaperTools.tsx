import { memo, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { ArabicScript, Text } from '../theme/Text';
import Svg, { Path } from 'react-native-svg';
import { READY_PAPERS, paintColor, paperColors, paperPrintRoom, samePaper, type Ink, type LetterPaper, type Paint, type PaperTone } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useTheme } from '../theme/ThemeProvider';
import { WordRuler } from '../theme/WordRuler';
import { useDirection } from '../reports/direction';
import { PressableScale } from '../theme/MotionParts';
import { ReachGroup } from '../theme/Pressable';
import { Icon, type IconName } from '../theme/Icon';
import { fitted, fontScaleCap, radii, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { PaperArt } from '../feed/PaperPage';
import { FONT_NAME, faceStyle, fontOf, useWritingFaces } from '../writing/faces';
import { HIDDEN, paperName } from './PaperSheet';

/**
 * The paper's tools (PaperDesk.tsx), kept quiet so the paper stays the focus: a bar of Write, Paper, Stickers,
 * Draw and Text, and under it the chosen tool's controls. Each choice is a small live sample of itself rather than a word,
 * at least a fingertip wide, and named for screen readers.
 */

export type PaperTool = 'write' | 'draw' | 'text' | 'stickers' | 'photo' | 'voice' | 'paper';
const TOOLS: readonly PaperTool[] = ['write', 'paper', 'stickers', 'draw', 'text'];

/**
 * The tools of a paper, under the bar's `label`: a letter's five unless others are named, none of them in use with null. Where drawing is not allowed (a first letter) Draw stays in
 * place, dimmed with a lock, and says why (`drawLocked`) when touched.
 */
export function ToolBar({
  tools = TOOLS,
  tool,
  onTool,
  canDraw,
  label,
  drawLocked = 'letters.paper.drawLocked',
}: {
  tools?: readonly PaperTool[];
  tool: PaperTool | null;
  onTool: (tool: PaperTool) => void;
  canDraw: boolean;
  label?: string;
  drawLocked?: TranslationKey;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const name: Record<PaperTool, string> = {
    write: t('letters.paper.write'),
    draw: t('letters.paper.draw'),
    text: t('letters.paper.text'),
    stickers: t('letters.paper.stickers'),
    photo: t('roj.make.photo'),
    voice: t('voice.name'),
    paper: t('letters.paper.paper'),
  };
  const mirrored = dir.row === 'row-reverse';
  // Larger where each is a way to do something than where one of them is always in use.
  const size = tool ? 17 : 26;
  const [room, setRoom] = useState(0);
  const [widths, setWidths] = useState<readonly number[]>([]);
  const fit = useMemo(() => namesFit(widths, room), [widths, room]);
  return (
    <View
      style={[styles.bar, { backgroundColor: colors.controlTrack, flexDirection: dir.row }]}
      accessibilityRole={tool ? 'tablist' : 'toolbar'}
      accessibilityLabel={label ?? t('letters.paper.tools')}
      onLayout={(e) => setRoom(e.nativeEvent.layout.width)}
    >
      <WordRuler words={tools.map((each) => name[each])} style={styles.barText} maxFontSizeMultiplier={fontScaleCap.fixedBox} onWidths={setWidths} />
      {tools.map((each, i) => {
        const active = each === tool;
        // Each tool takes half the gaps beside it, and the end ones reach the bar's own edge.
        const atLeft = mirrored ? i === tools.length - 1 : i === 0;
        const atRight = mirrored ? i === 0 : i === tools.length - 1;
        const reach = { top: BAR_PAD, bottom: BAR_PAD, left: atLeft ? BAR_PAD : BAR_GAP / 2, right: atRight ? BAR_PAD : BAR_GAP / 2 };
        const locked = each === 'draw' && !canDraw;
        // The active tool is solid ink, like the segmented controls.
        const tint = active ? colors.textOnPrimary : tool ? colors.textSecondary : colors.textPrimary;
        return (
          <PressableScale
            key={each}
            onPress={() => {
              if (!active) haptic('select');
              onTool(each);
            }}
            accessibilityRole={tool ? 'tab' : 'button'}
            accessibilityState={{ ...(tool ? { selected: active } : {}), disabled: locked }}
            accessibilityLabel={name[each]}
            accessibilityHint={locked ? t(drawLocked) : undefined}
            testID={`letter-tool-${each}`}
            hitSlop={reach}
            style={[styles.barItem, active ? { backgroundColor: colors.primary } : null, locked ? styles.locked : null]}
          >
            {each === 'draw' ? (
              locked ? (
                <Icon name="lock" size={size} color={tint} />
              ) : (
                <Glyph kind="draw" color={tint} size={size} />
              )
            ) : each === 'stickers' ? (
              <Glyph kind="sticker" color={tint} size={size} />
            ) : (
              <Icon name={TOOL_ICON[each]} size={size} color={tint} />
            )}
            <Text
              maxFontSizeMultiplier={fontScaleCap.fixedBox}
              numberOfLines={1}
              style={[styles.barText, { color: tint, fontSize: fitted(typography.sizes.text, fit) }]}
            >
              {name[each]}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const TOOL_ICON: Record<Exclude<PaperTool, 'draw' | 'stickers'>, IconName> = { write: 'pencil', text: 'text-t', photo: 'image', voice: 'microphone', paper: 'note' };

/** The tool bar's padding and the gap between its tools, as `styles.bar` draws them. */
const BAR_PAD = 3;
const BAR_GAP = 2;
/** Either side of a tool's name, with half a point to spare. */
const NAME_PAD = 2.5;

/** How far all five names shrink, alike, so that the longest names some languages have still stand whole in the bar. */
export function namesFit(widths: readonly number[], room: number): number {
  if (widths.length === 0 || room <= 0) return 1;
  const across = (fit: number): number => widths.reduce((sum, width) => sum + Math.max(MIN_TOUCH_TARGET, width * fit + 2 * NAME_PAD), 0);
  const free = room - 2 * BAR_PAD - (widths.length - 1) * BAR_GAP;
  let fit = 1;
  while (fit > 0.5 && across(fit) > free) fit -= 0.02;
  return fit;
}

/**
 * Choices sit 2pt apart and their rows at least 4pt apart; each answers taps in its half of the gaps around it, so
 * no gap is dead and none reaches into a neighbour.
 */
const ROW_GAP = 2;
const ROWS_APART = 4;

/** A named group of choices that scrolls sideways when wider than the phone, starting from the right in right-to-left languages. */
export function SwatchRow({ label, shown = false, children, testID }: { label: string; shown?: boolean; children: ReactNode; testID?: string }): React.JSX.Element {
  const dir = useDirection();
  const { colors } = useTheme();
  const mirrored = dir.row === 'row-reverse';
  const scroller = useRef<ScrollView>(null);
  return (
    <View style={styles.rowBlock}>
      {/* A visible label where rows of similar choices sit together; the row is a group by that name either way. */}
      {shown ? (
        <Text {...HIDDEN} style={[styles.rowLabel, dir.text, { color: colors.textSecondary }]}>
          {label}
        </Text>
      ) : null}
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => {
          if (mirrored) scroller.current?.scrollToEnd({ animated: false });
        }}
        contentContainerStyle={[styles.row, { flexDirection: dir.row }]}
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        testID={testID}
      >
        {children}
      </ScrollView>
    </View>
  );
}

/** One choice in a row: a fingertip-wide round, ringed in the ink when chosen. */
export function Choice({
  label,
  checked,
  onPress,
  disabled = false,
  children,
  testID,
}: {
  label: string;
  checked: boolean;
  onPress: () => void;
  disabled?: boolean;
  children: ReactNode;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <ReachGroup gap={ROW_GAP} rowGap={ROWS_APART}>
      <PressableScale
        reach="open"
        onPress={() => {
          if (!checked) haptic('select');
          onPress();
        }}
        disabled={disabled}
        accessibilityRole="radio"
        accessibilityState={{ checked, disabled }}
        accessibilityLabel={label}
        testID={testID}
        style={[styles.choice, { borderColor: checked ? colors.primary : 'transparent' }, disabled ? styles.locked : null]}
      >
        {children}
      </PressableScale>
    </ReachGroup>
  );
}

/** A square tool button for actions rather than choices: undo, redo, clear, delete. */
export function ToolAction({
  label,
  onPress,
  disabled = false,
  children,
  testID,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  children: ReactNode;
  testID?: string;
}): React.JSX.Element {
  return (
    <ReachGroup gap={ROW_GAP} rowGap={ROWS_APART}>
      <PressableScale
        reach="open"
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        accessibilityLabel={label}
        testID={testID}
        style={[styles.action, disabled ? styles.locked : null]}
      >
        {children}
      </PressableScale>
    </ReachGroup>
  );
}

/** A paint dot on a round of the paper it will go on, so white or sand paint shows on a pale screen. */
export function PaintDot({ paint, tone, size = 26 }: { paint: Paint; tone: PaperTone; size?: number }): React.JSX.Element {
  const { colors } = useTheme();
  const sheet = paperColors({ style: 'plain', tone, ink: 'navy' });
  return (
    <View {...HIDDEN} style={[styles.dotRound, { width: size + 6, height: size + 6, backgroundColor: sheet.sheet, borderColor: colors.separator }]}>
      <View style={[styles.dot, { width: size, height: size, backgroundColor: paintColor(paint, tone) }]} />
    </View>
  );
}

/** A paper's colour as a round of it. */
export function ToneDot({ tone }: { tone: PaperTone }): React.JSX.Element {
  const c = paperColors({ style: 'plain', tone, ink: 'navy' });
  return <View {...HIDDEN} style={[styles.toneDot, { backgroundColor: c.sheet, borderColor: c.edge }]} />;
}

/** A miniature sheet with its lines and print; `sample` is written on it in its face and ink. */
export function MiniSheet({ paper, sample }: { paper: LetterPaper; sample?: string }): React.JSX.Element {
  const { edge, ink } = paperColors(paper);
  const { width, height } = sample ? READY : MINI;
  const print = paperPrintRoom(paper, width);
  return (
    <View {...HIDDEN} style={[styles.mini, { width, height, borderColor: edge }]}>
      <PaperArt paper={paper} width={width} height={height} lines={MINI_LINES} />
      {sample ? (
        <View style={[styles.miniWords, { top: print.head, bottom: print.foot }]}>
          <ArabicScript.Provider value={false}>
            <Text allowFontScaling={false} numberOfLines={1} style={[faceStyle(fontOf(paper), sample, typography.sizes.title * SAMPLE_SHARE), { color: ink }]}>
              {sample}
            </Text>
          </ArabicScript.Provider>
        </View>
      ) : null}
    </View>
  );
}

const MINI = { width: 34, height: 44 } as const;
const READY = { width: 50, height: 64 } as const;
const MINI_LINES = { step: 9, from: 14 } as const;
const SAMPLE_SHARE = 0.78;
/** What is written on a sample: Latin letters, or the Arabic-script letter a Soranî reader begins with. */
export const SAMPLE = { latin: 'Aa', arabic: 'ئا' } as const;

/** The ready-made sheets in a row: one tap gives colour, lines, ink and face together. */
export const ReadyPapers = memo(function ReadyPapers({
  paper,
  onPaper,
  arabic,
  testID,
}: {
  paper: LetterPaper;
  onPaper: (paper: LetterPaper) => void;
  /** The writing is in Arabic script. */
  arabic: boolean;
  testID?: string;
}): React.JSX.Element {
  const { t } = useI18n();
  useWritingFaces();
  return (
    <SwatchRow label={t('letters.paper.ready')} testID={testID}>
      {READY_PAPERS.map((ready, i) => (
        <Choice
          key={i}
          label={`${paperName(t, ready)} ${t(FONT_NAME[fontOf(ready)])}`}
          checked={samePaper(ready, paper)}
          onPress={() => onPaper(ready)}
          testID={testID ? `${testID}-${i}` : undefined}
        >
          <MiniSheet paper={ready} sample={arabic ? SAMPLE.arabic : SAMPLE.latin} />
        </Choice>
      ))}
    </SwatchRow>
  );
});

/** An ink as a looped stroke on a round of the sheet: a stroke rather than letters, so it is the same in every script. */
export function InkSample({ ink, tone }: { ink: Ink; tone: PaperTone }): React.JSX.Element {
  const c = paperColors({ style: 'plain', tone, ink });
  return (
    <View {...HIDDEN} style={[styles.inkRound, { backgroundColor: c.sheet, borderColor: c.edge }]}>
      <Svg width={24} height={14} viewBox="0 0 24 14">
        <Path d="M1 10 C 3 2, 6 2, 6 7 S 9 12, 11 6 S 14 2, 15 8 S 19 12, 23 5" stroke={c.ink} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

/**
 * Glyphs the icon set lacks, drawn in its style (fine round-ended lines): Draw's stroke, a sticker with its corner
 * peeling, and undo and redo arrows.
 */
export function Glyph({ kind, color, size = 17 }: { kind: 'draw' | 'sticker' | 'undo' | 'redo'; color: string; size?: number }): React.JSX.Element {
  const d =
    kind === 'draw'
      ? 'M3 17 C 6 8, 10 7, 11 12 S 16 19, 21 6'
      : kind === 'sticker'
        ? 'M8 4H16A4 4 0 0 1 20 8V13L13 20H8A4 4 0 0 1 4 16V8A4 4 0 0 1 8 4Z M13 20V16A3 3 0 0 1 16 13H20'
        : kind === 'undo'
          ? 'M8 5 L4 9 L8 13 M4 9 H14.5 A5.5 5.5 0 0 1 14.5 20 H10'
          : 'M16 5 L20 9 L16 13 M20 9 H9.5 A5.5 5.5 0 0 0 9.5 20 H14';
  return (
    <View {...HIDDEN}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d={d} stroke={color} strokeWidth={1.9} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderRadius: radii.md, padding: BAR_PAD, gap: BAR_GAP },
  // Each tool is as wide as its name needs, and they share what is left over.
  barItem: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: radii.sm, paddingHorizontal: 2, paddingVertical: 4 },
  barText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  locked: { opacity: 0.45 },
  rowBlock: { gap: 2 },
  rowLabel: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  row: { alignItems: 'center', gap: 2, paddingVertical: 2 },
  choice: { minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', padding: 2, borderWidth: 2, borderRadius: radii.md },
  action: { minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', borderRadius: radii.md },
  dotRound: { alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth },
  dot: { borderRadius: radii.pill },
  toneDot: { width: 34, height: 34, borderRadius: radii.pill, borderWidth: 1 },
  mini: { overflow: 'hidden', borderRadius: radii.xs, borderWidth: StyleSheet.hairlineWidth },
  miniWords: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  inkRound: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth },
});
