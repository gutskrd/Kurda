import { memo, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Moving, { useAnimatedStyle } from 'react-native-reanimated';
import { dayWordKurdish, type RojText } from '@kurda/shared';
import { reachSlop } from '../a11y/a11y';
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
import { useHeld, useHolding, type Holding } from '../theme/useHolding';
import { STEPS, drawOrder, limitsOf, moved, spotOf, steppedSpot, stepsFor, textWidth, type Step, type Thing } from './make';
import { RojWordCard, RojWords, around } from './RojPicture';

/**
 * What lies over a Roj being made, under the fingers: one drags a thing, two pinch it bigger or smaller and twist it,
 * a tap on words opens them again, and a bin comes up while anything is held, to drop it in. A screen reader names each
 * thing and moves, sizes, turns or removes it a step at a time.
 */

/** A touch that moved less than this is a tap. */
const TAP_REACH = 8;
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
  /** How large the frame is on the screen, and points to one of its units. */
  stage: { width: number; height: number; scale: number };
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
  const [held, setHeld] = useState<{ over: boolean } | null>(null);
  const change = (key: number, to: (thing: Thing) => Thing): void => {
    const thing = things.find((one) => one.key === key);
    if (thing) onChange(to(thing));
  };
  const holding = useHolding(
    {
      scale: stage.scale,
      tapReach: TAP_REACH,
      bin: { x: stage.width / 2, y: stage.height - BIN / 2 - spacing.md, reach: BIN_REACH },
    },
    {
      onMove: (key) => {
        onTouch(key);
        setHeld({ over: false });
        onHolding(true);
      },
      onOver: (over) => {
        if (over) haptic('select');
        setHeld({ over });
      },
      onStraight: () => haptic('select'),
      onLetGo: () => {
        setHeld(null);
        onHolding(false);
      },
      onPut: (key, spot) => change(key, (thing) => moved(thing, spot)),
      onBin: (key) => {
        haptic('tap');
        onRemove(key);
      },
    },
  );

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none" testID="roj-board">
      <GestureDetector gesture={holding.fingers}>
        <Moving.View style={StyleSheet.absoluteFill} animatedProps={holding.net}>
          {drawOrder(things).map((thing) => (
            <Movable
              key={thing.key}
              thing={thing}
              scale={stage.scale}
              holding={holding}
              onChange={onChange}
              onRemove={() => onRemove(thing.key)}
              onTap={() => {
                onTouch(thing.key);
                if (thing.kind === 'text') onEdit(thing.key, thing.at);
              }}
            />
          ))}
        </Moving.View>
      </GestureDetector>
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

function Movable({
  thing,
  scale,
  holding,
  onChange,
  onRemove,
  onTap,
}: {
  thing: Thing;
  scale: number;
  holding: Holding;
  onChange: (thing: Thing) => void;
  onRemove: () => void;
  onTap: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const dialect = useCourseDialect();
  const pop = useRef(new Animated.Value(1)).current;
  const own = spotOf(thing);
  const limits = useMemo(() => limitsOf(thing.kind), [thing.kind]);
  // Its height, and at least as wide: a small word is no harder to take than a sticker.
  const tall = thing.kind === 'word' ? null : own.size * scale + 2 * spacing.sm;
  const reach = useMemo(() => reachSlop(tall, tall), [tall]);
  const { thing: seen, touch, from } = useHeld(holding, {
    key: thing.key,
    pose: own,
    limits,
    tapReach: TAP_REACH,
    reach,
    onTap: () => {
      onTap();
      if (reduce) return;
      pop.setValue(0.94);
      springTo(pop, 1, 'bouncy').start();
    },
  });
  const { x, y, size, turn, over } = seen;
  const stands = useAnimatedStyle(() => ({
    opacity: over.get() ? 0.7 : 1,
    transform: [{ translateX: x.get() * scale }, { translateY: y.get() * scale }, { rotate: `${turn.get()}deg` }, { scale: (size.get() / from) * (over.get() ? BINNED : 1) }],
  }));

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

  // Laid out round the frame's corner and moved from there. A pinch stretches what is drawn; let go, it is drawn again
  // at its new size, and the view inside takes the stretch back in the same moment.
  const { left, top, width, height } = around({ x: 0, y: 0 }, scale, thing.kind === 'text' ? textWidth(thing.at) : undefined);
  return (
    <Moving.View style={[styles.around, { left, top, width, height }, stands]} pointerEvents="box-none">
      <View style={{ transform: [{ scale: from / own.size }] }} pointerEvents="box-none">
        <GestureDetector gesture={touch}>
          <Animated.View
            accessible
            accessibilityRole={thing.kind === 'text' ? 'button' : 'image'}
            accessibilityLabel={label}
            accessibilityActions={actions}
            onAccessibilityAction={(e) => act(e.nativeEvent.actionName)}
            hitSlop={reach}
            testID={`roj-thing-${thing.key}`}
            style={[styles.thing, { transform: [{ scale: pop }] }]}
          >
            <Drawn thing={thing} scale={scale} />
          </Animated.View>
        </GestureDetector>
      </View>
    </Moving.View>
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
