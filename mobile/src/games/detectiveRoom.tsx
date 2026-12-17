import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { characterSvg, detectiveStrangerSvg, detectiveSuspectSvg, isDetectiveSuspectIcon, type DetectiveBoardView } from '@kurda/shared';
import { Text } from '../theme/Text';
import { LIGHT, type Palette } from '../theme/palette';
import { PaletteScope, useTheme } from '../theme/ThemeProvider';
import { fitted, radii, typography } from '../theme/tokens';

/**
 * The detective's room on the phone, as the website's games/detective.css stages it: a cork board in a wooden frame,
 * mugshots on a lineup wall, pins, tape and paper. Paper keeps its daylight colours in both schemes, as if lit by a
 * desk lamp at night, so everything the app draws on it takes the day's palette; the cork and the frame darken with
 * the room.
 */

type Suspect = DetectiveBoardView['suspects'][number];

/** Ink, pins and stamps, ruled lines and the lineup wall's marks: the same by day and by night. */
export const INK = {
  ink: '#2a241e',
  ink2: '#4a3f35',
  ink3: '#66584b',
  red: '#b3302a',
  green: '#2f6b3d',
  grey: '#515d68',
  edge: 'rgba(42,36,30,0.34)',
  rule: 'rgba(42,36,30,0.16)',
  margin: 'rgba(190,60,52,0.55)',
  wallLine: 'rgba(40,52,60,0.3)',
  wallLineSoft: 'rgba(40,52,60,0.12)',
  tape: 'rgba(240,230,200,0.85)',
  plate: '#2b2622',
  plateInk: '#f1e8d4',
  screw: '#9c958a',
} as const;

export interface Room {
  cork: string;
  /** The cork's dark and light flecks, as a colour and how much of it shows. */
  fleck: readonly [string, number];
  glint: readonly [string, number];
  onCork: string;
  wood: string;
  woodDark: string;
  paper: string;
  paperWhite: string;
  manila: string;
  kraft: string;
  wall: string;
  hole: string;
  shadow: string;
  shadowOpacity: number;
}

const NIGHT: Room = {
  cork: '#7b5638',
  fleck: ['#1e1006', 0.5],
  glint: ['#ffdcaa', 0.14],
  onCork: '#f3ead8',
  wood: '#3d2717',
  woodDark: '#24160b',
  paper: '#ece3cf',
  paperWhite: '#f6f0e2',
  manila: '#cdb17a',
  kraft: '#d9c39a',
  wall: '#cfd4d3',
  hole: 'rgba(10,14,16,0.75)',
  shadow: '#000000',
  shadowOpacity: 0.38,
};

const DAY: Room = {
  cork: '#c4966a',
  fleck: ['#603a1a', 0.4],
  glint: ['#fff0d2', 0.35],
  onCork: '#2a1d12',
  wood: '#6e4527',
  woodDark: '#4c2e18',
  paper: '#fffbf2',
  paperWhite: '#ffffff',
  manila: '#e8cf98',
  kraft: '#e7d3ab',
  wall: '#dde2e1',
  hole: 'rgba(23,36,43,0.45)',
  shadow: '#3c240e',
  shadowOpacity: 0.2,
};

/** The day's palette with the paper's own ink and white, so a button or a verdict on paper reads in either scheme. */
function onPaper(room: Room): Palette {
  return {
    ...LIGHT,
    primary: INK.ink,
    textPrimary: INK.ink,
    textSecondary: INK.ink3,
    chosenInk: INK.ink,
    chosenEdge: INK.ink,
    pickedFill: INK.ink,
    background: room.paperWhite,
    surface: room.paperWhite,
    surfaceRaised: room.paperWhite,
    panel: room.paperWhite,
    selectedFill: room.paperWhite,
    neutralFill: room.paperWhite,
    neutralLip: '#d6ccb6',
    btnEdge: 'rgba(42,36,30,0.22)',
    separator: 'rgba(42,36,30,0.12)',
    controlTrack: 'rgba(42,36,30,0.06)',
    chosenFill: 'rgba(42,36,30,0.06)',
    locked: '#e3ddd0',
  };
}

const PAPER = { dark: { light: onPaper(NIGHT), dark: onPaper(NIGHT) }, light: { light: onPaper(DAY), dark: onPaper(DAY) } } as const;

const RoomContext = createContext<Room>(NIGHT);

/** The room's materials, set by the scheme the room was opened in. */
export function useRoom(): Room {
  return useContext(RoomContext);
}

/** Opens the room: its materials for the app's scheme, and the paper's palette for everything drawn inside it. */
export function DetectiveRoom({ children }: { children: ReactNode }): React.JSX.Element {
  const { scheme } = useTheme();
  return (
    <RoomContext.Provider value={scheme === 'dark' ? NIGHT : DAY}>
      <PaletteScope palettes={PAPER[scheme]} scheme="light">
        {children}
      </PaletteScope>
    </RoomContext.Provider>
  );
}

/** A box's width once it is laid out, rounded so a sub-pixel change does not draw it again. */
export function useWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [width, setWidth] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.width);
    setWidth((was) => (was === next ? was : next));
  }, []);
  return [width, onLayout];
}

/** A paper's shadow on the cork: soft by day, deeper at night. */
export function usePaperShadow(): ViewStyle {
  const room = useRoom();
  return { shadowColor: room.shadow, shadowOpacity: room.shadowOpacity, shadowRadius: 7, shadowOffset: { width: 0, height: 4 }, elevation: 4 };
}

/** A red pushpin at the top of what it holds. */
export function Pin(): React.JSX.Element {
  return (
    <View style={styles.pin} aria-hidden>
      <View style={styles.pinShine} />
    </View>
  );
}

/** A strip of tape across the top, for what is stuck up rather than pinned. */
export function Tape(): React.JSX.Element {
  return <View style={styles.tape} aria-hidden />;
}

function corkXml(room: Room): string {
  const [fleck, fo] = room.fleck;
  const [glint, go] = room.glint;
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><defs>' +
    `<pattern id="a" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="2.1" cy="2.8" r="1" fill="${fleck}" fill-opacity="${fo}"/></pattern>` +
    `<pattern id="b" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="6.3" cy="6.3" r="1" fill="${glint}" fill-opacity="${go}"/></pattern>` +
    `<pattern id="c" x="3" y="5" width="13" height="11" patternUnits="userSpaceOnUse"><circle cx="6.5" cy="3.3" r="1.4" fill="${fleck}" fill-opacity="${fo}"/></pattern>` +
    '</defs><rect width="100%" height="100%" fill="url(#a)"/><rect width="100%" height="100%" fill="url(#b)"/><rect width="100%" height="100%" fill="url(#c)"/></svg>'
  );
}

/** The cork board in its wooden frame. */
export function CorkBoard({ children, label }: { children: ReactNode; label: string }): React.JSX.Element {
  const room = useRoom();
  const xml = useMemo(() => corkXml(room), [room]);
  return (
    <View style={[styles.frame, { backgroundColor: room.wood, borderColor: room.woodDark }]} accessibilityLabel={label}>
      <View style={[styles.cork, { backgroundColor: room.cork }]}>
        <View style={StyleSheet.absoluteFill} aria-hidden pointerEvents="none">
          <SvgXml xml={xml} width="100%" height="100%" />
        </View>
        {children}
      </View>
    </View>
  );
}

/** The board's name on a dark plate screwed to the cork. */
export function Plate({ label }: { label: string }): React.JSX.Element {
  return (
    <View style={styles.plate}>
      <View style={styles.screw} />
      <Text style={styles.plateText} accessibilityRole="header">
        {label}
      </Text>
      <View style={styles.screw} />
    </View>
  );
}

/** A part of the board labelled on a strip of masking tape. */
export function TapeLabel({ label, start }: { label: string; start: 'flex-start' | 'flex-end' }): React.JSX.Element {
  return (
    <View style={[styles.label, { alignSelf: start }]}>
      <Text style={styles.labelText} accessibilityRole="header">
        {label}
      </Text>
    </View>
  );
}

/** A spiral notebook's holes along a page's top, as many whole ones as fit. */
export function SpiralHoles(): React.JSX.Element {
  const room = useRoom();
  const [width, onLayout] = useWidth();
  const count = Math.max(0, Math.floor(width / 20));
  return (
    <View style={styles.holes} onLayout={onLayout} aria-hidden pointerEvents="none">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.hole, { backgroundColor: room.hole }]} />
      ))}
    </View>
  );
}

const AIRMAIL =
  '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="6"><defs><pattern id="m" width="22" height="6" patternUnits="userSpaceOnUse">' +
  `<path d="M6 0h7l-6 6H0z" fill="${INK.red}"/><path d="M17 0h7l-6 6h-7z" fill="#345f8c"/><path d="M-5 0h7l-6 6h-7z" fill="#345f8c"/>` +
  '</pattern></defs><rect width="100%" height="6" fill="url(#m)"/></svg>';

/** A letter's airmail edge, red and blue. */
export function AirmailEdge(): React.JSX.Element {
  return (
    <View style={styles.airmail} aria-hidden pointerEvents="none">
      <SvgXml xml={AIRMAIL} width="100%" height={6} />
    </View>
  );
}

/** The notebook's line height, which its writing keeps so every line sits on a rule. */
export const NOTEBOOK_LINE = 28;

const RULED =
  '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><defs>' +
  `<pattern id="r" width="8" height="${NOTEBOOK_LINE}" patternUnits="userSpaceOnUse"><rect y="${NOTEBOOK_LINE - 1}" width="8" height="1" fill="#466ea0" fill-opacity="0.3"/></pattern>` +
  '</defs><rect width="100%" height="100%" fill="url(#r)"/></svg>';

/** Ruled lines behind a page's writing, starting at `top`. */
export function RuledLines({ top, bottom }: { top: number; bottom: number }): React.JSX.Element {
  return (
    <View style={[styles.ruled, { top, bottom }]} aria-hidden pointerEvents="none">
      <SvgXml xml={RULED} width="100%" height="100%" />
    </View>
  );
}

/** A red margin line down a page, on the reading side. */
export function MarginLine({ side, at }: { side: 'left' | 'right'; at: number }): React.JSX.Element {
  return <View style={[styles.margin, { [side]: at }]} aria-hidden pointerEvents="none" />;
}

/** A lineup wall's height marks behind whoever stands in front of it. */
function WallLines(): React.JSX.Element {
  return (
    <>
      {[12.5, 25, 37.5, 50, 62.5, 75, 87.5].map((at) => (
        <View
          key={at}
          style={[at % 25 === 0 ? styles.wallLine : styles.wallLineSoft, { top: `${at}%` }]}
          aria-hidden
          pointerEvents="none"
        />
      ))}
    </>
  );
}

/**
 * A suspect's mugshot against the lineup wall: the character who plays them, the animal or thing they are, or a
 * stranger in a coat of their own holding a card with their initial. An icon this build cannot draw is a stranger.
 * The wall is light in both schemes, so the animals are drawn for daylight.
 */
export function Portrait({
  suspect,
  size = 60,
  children,
}: {
  suspect: Pick<Suspect, 'id' | 'name' | 'portrait' | 'icon'>;
  size?: number;
  children?: ReactNode;
}): React.JSX.Element {
  const room = useRoom();
  const { id, name, portrait, icon } = suspect;
  const drawn = Math.round(size * 0.88);
  const kind = portrait ? 'face' : isDetectiveSuspectIcon(icon) ? 'icon' : 'stranger';
  const xml = useMemo(() => {
    if (portrait) return characterSvg(portrait, { crop: 'head', width: size, idPrefix: `dt-${id}`, title: name });
    if (isDetectiveSuspectIcon(icon)) return detectiveSuspectSvg({ icon, dark: false, size: drawn, idPrefix: `dt-${id}` });
    return detectiveStrangerSvg({ seed: id, size, idPrefix: `dt-${id}-s` });
  }, [portrait, icon, id, name, size, drawn]);
  // The card the stranger holds is 50 by 22 on the drawing's 120, from (35, 96).
  const unit = size / 120;
  const fit = size / 140;
  return (
    <View
      style={[styles.photo, { width: size, height: size, backgroundColor: room.wall }]}
      aria-hidden
      testID={kind === 'icon' ? `dt-icon-${icon}` : kind === 'stranger' ? `dt-stranger-${id}` : undefined}
    >
      <WallLines />
      <View style={styles.drawing}>
        <SvgXml xml={xml} width={kind === 'icon' ? drawn : size} height={kind === 'icon' ? drawn : size} />
      </View>
      {kind === 'stranger' ? (
        <View style={[styles.card, { left: 35 * unit, top: 96 * unit, width: 50 * unit, height: 22 * unit }]}>
          <Text style={[styles.initial, { fontSize: fitted(typography.sizes.text, fit) }]}>{[...name][0] ?? ''}</Text>
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** How wide a bold capital is, as a share of its size, taken wide so a word never outgrows the stamp. */
const CAPITAL_WIDTH = 0.86;

/**
 * The player's own mark, stamped across a mugshot in its ink. A small photo takes a smaller stamp, and its longest word
 * always fits the frame: not every phone shrinks text to fit by itself.
 */
export function Stamp({ label, ink, photo }: { label: string; ink: string; photo: number }): React.JSX.Element {
  const step = photo < 100 ? 0.62 : photo < 124 ? 0.72 : photo < 150 ? 0.85 : 1;
  const inside = photo * 0.92 - 2 * (3 + 3);
  const longest = Math.max(1, ...label.split(/\s+/).map((word) => [...word].length));
  const fit = Math.min(step, inside / (longest * CAPITAL_WIDTH * typography.sizes.text));
  return (
    <View style={[styles.stamp, { borderColor: ink }]} aria-hidden pointerEvents="none">
      <Text style={[styles.stampText, { color: ink, fontSize: fitted(typography.sizes.text, fit) }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
        {label}
      </Text>
    </View>
  );
}

/** Paper that sits on the cork or the desk, with its shadow. */
export function PaperSheet({ style, children, testID, label }: { style?: StyleProp<ViewStyle>; children: ReactNode; testID?: string; label?: string }): React.JSX.Element {
  const room = useRoom();
  const shadow = usePaperShadow();
  return (
    <View style={[styles.sheet, { backgroundColor: room.paper }, shadow, style]} testID={testID} accessibilityLabel={label}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  pin: {
    position: 'absolute',
    zIndex: 1,
    top: -8,
    alignSelf: 'center',
    width: 16,
    height: 16,
    borderRadius: radii.pill,
    backgroundColor: INK.red,
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  pinShine: { position: 'absolute', top: 3, left: 4, width: 5, height: 5, borderRadius: radii.pill, backgroundColor: '#f39a8e' },
  tape: {
    position: 'absolute',
    zIndex: 1,
    top: -11,
    alignSelf: 'center',
    width: 68,
    height: 22,
    backgroundColor: INK.tape,
    transform: [{ rotate: '-3deg' }],
  },
  frame: { borderRadius: radii.sm, borderWidth: 1, padding: 8 },
  cork: { borderRadius: radii.xs, overflow: 'hidden', padding: 14, gap: 14 },
  plate: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radii.xs,
    backgroundColor: INK.plate,
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  screw: { width: 5, height: 5, borderRadius: radii.pill, backgroundColor: INK.screw },
  plateText: { color: INK.plateInk, fontSize: typography.sizes.text, fontWeight: typography.weights.bold, letterSpacing: 0.6, flexShrink: 1, textAlign: 'center' },
  label: { paddingHorizontal: 14, paddingVertical: 3, backgroundColor: INK.tape, transform: [{ rotate: '-1.5deg' }] },
  labelText: { color: INK.ink, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  holes: { flexDirection: 'row', justifyContent: 'space-around', position: 'absolute', top: 6, left: 0, right: 0, height: 8 },
  hole: { width: 7, height: 7, borderRadius: radii.pill },
  airmail: { position: 'absolute', top: 0, left: 0, right: 0, height: 6 },
  ruled: { position: 'absolute', left: 0, right: 0 },
  margin: { position: 'absolute', top: 0, bottom: 0, width: 1.5, backgroundColor: INK.margin },
  wallLine: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: INK.wallLine },
  wallLineSoft: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: INK.wallLineSoft },
  photo: { overflow: 'hidden', borderRadius: radii.none },
  drawing: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  card: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  initial: { color: INK.ink, fontWeight: typography.weights.bold, textAlign: 'center' },
  stamp: {
    position: 'absolute',
    left: '4%',
    right: '4%',
    top: '36%',
    paddingHorizontal: 3,
    paddingVertical: 2,
    borderWidth: 3,
    borderRadius: radii.xs,
    opacity: 0.88,
    transform: [{ rotate: '-13deg' }],
  },
  stampText: { fontWeight: typography.weights.bold, letterSpacing: 0.3, textAlign: 'center', textTransform: 'uppercase' },
  sheet: { borderRadius: radii.none },
});
