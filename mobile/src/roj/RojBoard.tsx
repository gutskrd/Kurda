import { memo, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';
import { dayWordKurdish, type RojText } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useCourseDialect } from '../learn/courseDialect';
import { StickerArt, stickerName } from '../letters/StickerArt';
import { springTo } from '../theme/animate';
import { Icon } from '../theme/Icon';
import { ON_MEDIA } from '../theme/MediaGlass';
import { Text } from '../theme/Text';
import { radii, spacing, typography } from '../theme/tokens';
import { STEPS, drawOrder, fitSpot, moved, spotOf, steppedSpot, stepsFor, type Spot, type Step, type Thing } from './make';
import { RojWordCard, RojWords, around } from './RojPicture';

/**
 * What lies over a Roj being made, under the fingers: one drags a thing, two pinch it bigger or smaller and twist it,
 * a tap on words opens them again, and a bin comes up while anything is held, to drop it in. A screen reader names each
 * thing and moves, sizes, turns or removes it a step at a time.
 */

/** A touch that moved less than this and was this short is a tap. */
const TAP_REACH = 8;
const TAP_MS = 350;
/** The bin, and how near a finger comes before it takes what is held. */
const BIN = 60;
const BIN_REACH = 62;
/** What is over the bin shrinks to this, so it is seen that letting go removes it. */
const BINNED = 0.45;

const STEP_LABEL: Readonly<Record<Step, TranslationKey>> = {
  up: 'letters.paper.move.up',
  down: 'letters.paper.move.down',
  left: 'letters.paper.move.left',
  right: 'letters.paper.move.right',
  bigger: 'letters.sticker.bigger',
  smaller: 'letters.sticker.smaller',
  turnLeft: 'letters.sticker.turnLeft',
  turnRight: 'letters.sticker.turnRight',
};

export function RojBoard({
  things,
  stage,
  onChange,
  onTouch,
  onRemove,
  onEdit,
  onHolding,
}: {
  things: readonly Thing[];
  /** Where the frame stands on the screen, and points to one of its units. */
  stage: { left: number; top: number; width: number; height: number; scale: number };
  onChange: (thing: Thing) => void;
  /** One was picked up. */
  onTouch: (key: number) => void;
  onRemove: (key: number) => void;
  /** Words were tapped, to be changed. */
  onEdit: (key: number, text: RojText) => void;
  /** Something is held: the controls over the picture get out of the way. */
  onHolding: (holding: boolean) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const [held, setHeld] = useState<{ key: number; over: boolean } | null>(null);
  const bin = { x: stage.left + stage.width / 2, y: stage.top + stage.height - BIN / 2 - spacing.md };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none" testID="roj-board">
      {drawOrder(things).map((thing) => (
        <Movable
          key={thing.key}
          thing={thing}
          scale={stage.scale}
          bin={bin}
          onHeld={(over) => {
            if (over === null) {
              setHeld(null);
              onHolding(false);
              return;
            }
            setHeld({ key: thing.key, over });
            onHolding(true);
          }}
          onChange={onChange}
          onTouch={() => onTouch(thing.key)}
          onRemove={() => onRemove(thing.key)}
          onTap={() => (thing.kind === 'text' ? onEdit(thing.key, thing.at) : undefined)}
        />
      ))}
      {held ? (
        <View style={[styles.binPlace, { bottom: spacing.md }]} pointerEvents="none" testID="roj-bin">
          <View style={[styles.bin, held.over && styles.binTakes]}>
            <Icon name="trash" size={26} color={ON_MEDIA.ink} />
          </View>
          {held.over ? <Text style={styles.binSaid}>{t('roj.make.trash')}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const span = (e: GestureResponderEvent): { span: number; angle: number } | null => {
  const [a, b] = e.nativeEvent.touches ?? [];
  return a && b ? { span: Math.hypot(b.pageX - a.pageX, b.pageY - a.pageY), angle: Math.atan2(b.pageY - a.pageY, b.pageX - a.pageX) } : null;
};
const fingersOf = (e: GestureResponderEvent): number => Math.max(1, e.nativeEvent.touches?.length ?? 1);

/** An angle's change in degrees, the short way round. */
const turned = (to: number, from: number): number => {
  const d = (((to - from) * 180) / Math.PI) % 360;
  return d > 180 ? d - 360 : d < -180 ? d + 360 : d;
};

function Movable({
  thing,
  scale,
  bin,
  onHeld,
  onChange,
  onTouch,
  onRemove,
  onTap,
}: {
  thing: Thing;
  scale: number;
  bin: { x: number; y: number };
  /** Held and dragged, over the bin or not; null as it is let go. */
  onHeld: (over: boolean | null) => void;
  onChange: (thing: Thing) => void;
  onTouch: () => void;
  onRemove: () => void;
  onTap: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const dialect = useCourseDialect();
  // Where it is while a finger moves it; only this one is drawn again until it is let go.
  const [live, setLive] = useState<Spot | null>(null);
  const [over, setOver] = useState(false);
  const pop = useRef(new Animated.Value(1)).current;

  const now = useRef({ thing, scale, bin, onHeld, onChange, onTouch, onRemove, onTap });
  now.current = { thing, scale, bin, onHeld, onChange, onTouch, onRemove, onTap };
  const held = useRef<{ from: Spot; at: Spot; fingers: number; dx: number; dy: number; span: number; angle: number; since: number; moved: boolean; over: boolean } | null>(null);

  const body = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e, g) => take(e, g, true),
      onPanResponderMove: (e, g) => drag(e, g),
      onPanResponderRelease: () => letGo(true),
      onPanResponderTerminate: () => letGo(false),
    }),
  ).current;

  /** Starts the gesture from where the thing is, afresh whenever a finger comes or goes, so nothing jumps. */
  function take(e: GestureResponderEvent, g: PanResponderGestureState, first: boolean): void {
    const two = span(e);
    const from = first ? spotOf(now.current.thing) : (held.current?.at ?? spotOf(now.current.thing));
    held.current = {
      from,
      at: from,
      fingers: fingersOf(e),
      dx: g.dx,
      dy: g.dy,
      span: two?.span ?? 0,
      angle: two?.angle ?? 0,
      since: first ? Date.now() : (held.current?.since ?? Date.now()),
      moved: first ? false : (held.current?.moved ?? false),
      over: held.current?.over ?? false,
    };
    if (first) now.current.onTouch();
  }

  function drag(e: GestureResponderEvent, g: PanResponderGestureState): void {
    const h = held.current;
    if (!h || h.fingers !== fingersOf(e)) return take(e, g, !h);
    if (!h.moved && Math.hypot(g.dx, g.dy) < TAP_REACH && h.fingers === 1) return;
    const two = h.fingers >= 2 ? span(e) : null;
    const { scale: s, bin: b, thing: at } = now.current;
    const next = fitSpot(at, {
      x: h.from.x + (g.dx - h.dx) / s,
      y: h.from.y + (g.dy - h.dy) / s,
      size: two && h.span > 0 ? (h.from.size * two.span) / h.span : h.from.size,
      turn: two ? h.from.turn + turned(two.angle, h.angle) : h.from.turn,
    });
    if (next.turn !== h.at.turn && next.turn % 90 === 0) haptic('select');
    const first = !h.moved;
    const nowOver = h.fingers === 1 && Math.hypot(g.moveX - b.x, g.moveY - b.y) < BIN_REACH;
    if (first || nowOver !== h.over) {
      if (nowOver) haptic('select');
      now.current.onHeld(nowOver);
      setOver(nowOver);
    }
    held.current = { ...h, at: next, moved: true, over: nowOver };
    setLive(next);
  }

  function letGo(released: boolean): void {
    const h = held.current;
    held.current = null;
    if (!h) return;
    setLive(null);
    setOver(false);
    if (h.moved) now.current.onHeld(null);
    if (!released && !h.moved) return;
    if (h.over) {
      haptic('tap');
      now.current.onRemove();
      return;
    }
    if (h.moved) now.current.onChange(moved(now.current.thing, h.at));
    else if (Date.now() - h.since < TAP_MS) {
      now.current.onTap();
      if (!reduce) {
        pop.setValue(0.94);
        springTo(pop, 1, 'bouncy').start();
      }
    }
  }

  const own = spotOf(thing);
  const at = live ?? own;
  // A pinch stretches what is drawn; let go, it is drawn again at its new size.
  const stretch = (at.size / own.size) * (over ? BINNED : 1);
  const label = thing.kind === 'text' ? thing.at.text : thing.kind === 'sticker' ? stickerName(t, thing.at.kind) : dayWordKurdish(thing.at.id, dialect);
  const actions = [
    ...(thing.kind === 'text' ? [{ name: 'activate' }] : []),
    ...stepsFor(thing).map((step) => ({ name: step, label: t(STEP_LABEL[step]) })),
    { name: 'remove', label: t('letters.sticker.remove') },
  ];
  const act = (action: string): void => {
    if (action === 'activate') onTap();
    else if (action === 'remove') onRemove();
    else if ((STEPS as readonly string[]).includes(action)) onChange(moved(thing, steppedSpot(own, action as Step)));
  };

  return (
    <View style={[styles.around, around(at, scale)]} pointerEvents="box-none">
      <Animated.View
        {...body.panHandlers}
        accessible
        accessibilityRole={thing.kind === 'text' ? 'button' : 'image'}
        accessibilityLabel={label}
        accessibilityActions={actions}
        onAccessibilityAction={(e) => act(e.nativeEvent.actionName)}
        testID={`roj-thing-${thing.key}`}
        style={[styles.thing, { opacity: over ? 0.7 : 1, transform: [{ scale: Animated.multiply(pop, stretch) }] }]}
      >
        <Drawn thing={thing} scale={scale} />
      </Animated.View>
    </View>
  );
}

/** The thing itself, drawn again only as it changes and not as it moves. */
const Drawn = memo(function Drawn({ thing, scale }: { thing: Thing; scale: number }): React.JSX.Element {
  if (thing.kind === 'sticker') return <StickerArt kind={thing.at.kind} size={thing.at.size * scale} />;
  return thing.kind === 'text' ? <RojWords text={thing.at} scale={scale} /> : <RojWordCard word={thing.at} scale={scale} />;
});

const styles = StyleSheet.create({
  around: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  // Room for a fingertip round the smallest thing.
  thing: { padding: spacing.sm },
  binPlace: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: spacing.sm, flexDirection: 'column-reverse' },
  bin: { width: BIN, height: BIN, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: ON_MEDIA.veil, borderWidth: 1.5, borderColor: ON_MEDIA.ink },
  binTakes: { backgroundColor: '#C8344A', transform: [{ scale: 1.16 }] },
  binSaid: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 8 },
});
