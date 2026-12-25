/**
 * The purse over the garden's sky, at the reading edge under the garden's name: the water, the gems and an adult's Zêr, each a chip that rises and counts up as it
 * grows, on a see-through plate that reads by day and by night; and the rewards that fly into it from the hill, a
 * picked thing's gems and a fetch's drops, which its chip counts once they land. Under Reduce Motion nothing flies and
 * a number simply changes.
 */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type LayoutRectangle } from 'react-native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';

/** What flies into the purse. */
export type Reward = 'gem' | 'water';

/** A reward on its way from the hill to the purse: what it is, how many fly, and where they leave from, in points over the picture. */
export interface Flight {
  key: number;
  kind: Reward;
  count: number;
  from: { x: number; y: number };
}

/** How long one reward flies, how far apart they leave, and how long a chip then counts up to its new number. */
const FLY_MS = 700;
const FLY_STAGGER = 90;
const COUNT_MS = 500;
/** How high a flight arcs over the straight way, how far apart they leave side by side, and how big each one is. */
const ARC = 48;
const SPREAD = 10;
const FLIER = 16;
/** Where along a flight its arc is drawn through, from leaving to landing. */
const STEPS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
/** How far below the top of the picture the purse sits. */
const TOP = spacing.sm;
/** How tall the purse is, which a page that fills itself with its garden keeps free for it. */
export const PURSE_TALL = 36;
/** The plate is the page's own colour, a little see-through over the sky: light by day, dark by night. */
const PLATE = { light: 'rgba(247, 249, 250, 0.82)', dark: 'rgba(19, 28, 32, 0.74)' } as const;

/** Laid down and flown over, never touched or read. */
const UNSEEN = { pointerEvents: 'none' as const, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

/**
 * The purse at the top of the picture and the layer the rewards fly over. `held` keeps a chip at the number it showed
 * while what was earned is still in the air; `water`, `gems` and `zer` are what is held now, which a screen reader
 * hears at once.
 */
export function GardenPurse({
  water,
  gems,
  zer,
  held,
  number,
  flights,
  onLanded,
  onWide,
  top = TOP,
}: {
  water: number;
  gems: number;
  /** null for somebody who may not spend Zêr, who sees none */
  zer: number | null;
  held: Record<Reward, number | null>;
  number: (n: number) => string;
  flights: readonly Flight[];
  onLanded: (flight: Flight) => void;
  /** hears how wide the purse is drawn, for what stands beside it */
  onWide?: (width: number) => void;
  /** how far down its page it stands, in points */
  top?: number;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [plate, setPlate] = useState<LayoutRectangle | null>(null);
  const [chips, setChips] = useState<Partial<Record<Reward, LayoutRectangle>>>({});
  const place = (kind: Reward) => (box: LayoutRectangle) => setChips((was) => ({ ...was, [kind]: box }));
  /** The middle of a chip, in points over the picture, where what flies to it lands. */
  const aim = (kind: Reward): { x: number; y: number } | null => {
    const chip = chips[kind];
    if (!plate || !chip) return null;
    return { x: plate.x + chip.x + chip.width / 2, y: top + plate.y + chip.y + chip.height / 2 };
  };
  return (
    <>
      <View pointerEvents="box-none" style={[styles.strip, { top, alignItems: dir.rtl ? 'flex-end' : 'flex-start' }]}>
        <View
          style={[styles.plate, { flexDirection: dir.row, backgroundColor: PLATE[colors.scheme] }]}
          onLayout={(e) => {
            setPlate(e.nativeEvent.layout);
            onWide?.(e.nativeEvent.layout.width);
          }}
          accessibilityRole="summary"
          accessibilityLabel={t('garden.purse')}
          testID="garden-purse"
        >
          <Chip icon="water" value={held.water ?? water} number={number} label={t('garden.water', { count: number(water) })} onPlace={place('water')} />
          <Chip icon="gem" value={held.gem ?? gems} number={number} label={t('garden.gems', { count: number(gems) })} onPlace={place('gem')} />
          {zer !== null ? <Chip icon="coin" value={zer} number={number} label={t('garden.zer', { count: number(zer) })} /> : null}
        </View>
      </View>
      {flights.length > 0 ? (
        <View {...UNSEEN} style={[StyleSheet.absoluteFill, styles.flights]}>
          {flights.map((f) => (
            <Fly key={f.key} flight={f} to={aim(f.kind)} onDone={() => onLanded(f)} />
          ))}
        </View>
      ) : null}
    </>
  );
}

/**
 * One amount in the purse: its picture and number on screen, so all three fit one row on a phone, and its full words
 * for a screen reader. When the amount goes up it gives a small bounce and counts up to it.
 */
function Chip({
  icon,
  value,
  number,
  label,
  onPlace,
}: {
  icon: 'water' | 'gem' | 'coin';
  value: number;
  number: (n: number) => string;
  label: string;
  onPlace?: (box: LayoutRectangle) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const bounce = useRef(new Animated.Value(1)).current;
  const [shown, setShown] = useState(value);
  // The number drawn this moment, which a count that is cut short starts again from.
  const now = useRef(value);
  const last = useRef(value);
  useEffect(() => {
    const was = last.current;
    last.current = value;
    if (value <= was || reduce) {
      now.current = value;
      setShown(value);
      return;
    }
    bounce.setValue(1.1);
    Animated.spring(bounce, { toValue: 1, speed: 16, bounciness: 12, useNativeDriver: true }).start();
    const count = new Animated.Value(now.current);
    const id = count.addListener(({ value: v }) => {
      now.current = v;
      setShown(Math.round(v));
    });
    const run = Animated.timing(count, { toValue: value, duration: COUNT_MS, easing: Easing.out(Easing.quad), useNativeDriver: false });
    run.start(({ finished }) => {
      if (!finished) return;
      now.current = value;
      setShown(value);
    });
    return () => {
      run.stop();
      count.removeListener(id);
    };
  }, [value, reduce, bounce]);
  // A rise is drawn from the number before it as it counts up; a fall, or any change under Reduce Motion, at once.
  const drawn = !reduce && shown < value ? shown : value;
  return (
    <Animated.View
      style={[styles.chip, { flexDirection: dir.row, transform: [{ scale: bounce }] }]}
      onLayout={onPlace ? (e) => onPlace(e.nativeEvent.layout) : undefined}
      accessible
      accessibilityLabel={label}
    >
      <Icon name={icon} size={18} />
      <Text style={[styles.chipText, { color: colors.textPrimary }]}>{number(drawn)}</Text>
    </Animated.View>
  );
}

/** A few rewards flying one after another on a short arc from the hill to their chip, then gone; nothing where the chip is not yet laid out. */
function Fly({ flight, to, onDone }: { flight: Flight; to: { x: number; y: number } | null; onDone: () => void }): React.JSX.Element | null {
  // Aimed once, when it leaves, so a chip growing a digit meanwhile does not send it somewhere new.
  const [aim] = useState(to);
  const fliers = useRef(Array.from({ length: flight.count }, () => new Animated.Value(0))).current;
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    let over = false;
    const land = (): void => {
      if (over) return;
      over = true;
      done.current();
    };
    if (!aim) {
      land();
      return;
    }
    const all = Animated.stagger(
      FLY_STAGGER,
      fliers.map((f) => Animated.timing(f, { toValue: 1, duration: FLY_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true })),
    );
    all.start(land);
    return () => all.stop();
  }, [aim, fliers]);
  if (!aim) return null;
  return (
    <>
      {fliers.map((f, i) => {
        // Each leaves a little to the side of the last, and all arc over the straight way to the chip.
        const sx = flight.from.x + (i - (fliers.length - 1) / 2) * SPREAD;
        const sy = flight.from.y;
        const cx = (sx + aim.x) / 2;
        const cy = Math.min(sy, aim.y) - ARC;
        const along = (a: number, c: number, b: number) => STEPS.map((s) => (1 - s) * (1 - s) * a + 2 * (1 - s) * s * c + s * s * b);
        return (
          <Animated.View
            key={i}
            style={[
              styles.flier,
              {
                opacity: f.interpolate({ inputRange: [0, 0.12, 0.85, 1], outputRange: [0, 1, 1, 0.4] }),
                transform: [
                  { translateX: f.interpolate({ inputRange: STEPS, outputRange: along(sx, cx, aim.x) }) },
                  { translateY: f.interpolate({ inputRange: STEPS, outputRange: along(sy, cy, aim.y) }) },
                  { scale: f.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.6, 1.15, 0.75] }) },
                ],
              },
            ]}
            testID={`garden-flier-${flight.kind}`}
          >
            <Icon name={flight.kind} size={FLIER} />
          </Animated.View>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  // Over the picture's sky, above the hill and what flies over it, without taking a touch meant for the garden.
  strip: { position: 'absolute', left: 0, right: 0, paddingHorizontal: layout.gutter, zIndex: 1 },
  plate: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs / 2, paddingHorizontal: spacing.xs, borderRadius: radii.pill },
  chip: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs / 2, paddingHorizontal: spacing.sm, borderRadius: radii.pill },
  chipText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  flights: { zIndex: 2 },
  flier: { position: 'absolute', left: -FLIER / 2, top: -FLIER / 2 },
});
