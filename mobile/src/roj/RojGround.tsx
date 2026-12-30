import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { ROJ_GROUNDS, ROJ_GROUND_COLOUR, ROJ_GROUND_INK, ROJ_H, ROJ_W, rojGroundSvg, type RojGround, type RojInk } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ON_MEDIA } from '../theme/MediaGlass';
import { pressedDim } from '../theme/motion';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { radii, spacing } from '../theme/tokens';

/** The painted grounds words stand on, the inks that read on them, and the row they are chosen from. */

/** The inks a text can have, and what is legible on a plate of each. */
export const INK: Readonly<Record<RojInk, { ink: string; on: string }>> = {
  white: { ink: '#FFFFFF', on: '#17242B' },
  black: { ink: '#17242B', on: '#FFFFFF' },
  sun: { ink: '#F5B23C', on: '#3A2503' },
  leaf: { ink: '#0E7A3E', on: '#FFFFFF' },
  rose: { ink: '#C8344A', on: '#FFFFFF' },
  sea: { ink: '#1F6E8C', on: '#FFFFFF' },
};

/** The ink a text on `ground` starts in: whichever reads on it. */
export const inkFor = (ground: RojGround): RojInk => (ROJ_GROUND_INK[ground] === 'white' ? 'white' : 'black');

const grounds = new Map<RojGround, string>();
/** A ground as it is painted. */
export function groundXml(ground: RojGround): string {
  let xml = grounds.get(ground);
  if (xml === undefined) {
    xml = rojGroundSvg({ ground, width: ROJ_W, height: ROJ_H });
    grounds.set(ground, xml);
  }
  return xml;
}

const wide = new Map<RojGround, string>();
/** The mirror reaches a little under the painting, so no seam shows between them. */
const LAP = 6;
/** A page's painting with its mirror image on either side, for a frame that shows more than the painting's own width while it grows. */
function wideXml(ground: RojGround): string {
  let xml = wide.get(ground);
  if (xml === undefined) {
    const [, open, paint] = /^(<svg[^>]*>)(.*)<\/svg>$/s.exec(groundXml(ground))!;
    const seen = open!.replace(/viewBox="[^"]*"/, `viewBox="${-WIDER} 0 ${ROJ_W + 2 * WIDER} ${ROJ_H}"`).replace(/ width="[^"]*"/, ` width="${ROJ_W + 2 * WIDER}"`);
    xml = `${seen}<g transform="translate(${LAP} 0) scale(-1 1)">${paint}</g><g transform="translate(${2 * ROJ_W - LAP} 0) scale(-1 1)">${paint}</g>${paint}</svg>`;
    wide.set(ground, xml);
  }
  return xml;
}
/** How much of the mirror is seen on each side, in the frame's units. */
export const WIDER = 172;

/** A page's painting `width` across, and its mirror beyond that on both sides. */
export const WideGroundArt = memo(function WideGroundArt({ ground, width }: { ground: RojGround; width: number }): React.JSX.Element {
  const more = (width * WIDER) / ROJ_W;
  return (
    <View style={{ position: 'absolute', left: -more, top: 0 }} {...decorative()}>
      <SvgXml xml={wideXml(ground)} width={width + 2 * more} height={(width * ROJ_H) / ROJ_W} />
    </View>
  );
});

/** How far a painting runs past its frame on every side, in points: a phone may draw it a dot short of the width it is given. */
const PAST = 0.5;

/** A painting of the frame's shape, over all of a box `width` across that cuts off what runs past it. */
export const FramePainting = memo(function FramePainting({ xml, width }: { xml: string; width: number }): React.JSX.Element {
  return <SvgXml xml={xml} width={width + 2 * PAST} height={(width * ROJ_H) / ROJ_W + 2 * PAST} preserveAspectRatio="xMidYMid slice" style={styles.painting} />;
});

/** A painted ground, filling a box of the frame's shape. */
export const RojGroundArt = memo(function RojGroundArt({ ground, width }: { ground: RojGround; width: number }): React.JSX.Element {
  const height = (width * ROJ_H) / ROJ_W;
  return (
    <View style={[styles.frame, { width, height, backgroundColor: ROJ_GROUND_COLOUR[ground] }]} {...decorative()}>
      <FramePainting xml={groundXml(ground)} width={width} />
    </View>
  );
});

const DOT = 48;
const RIM = 3;

/** The six grounds in a row, each a round piece of itself, as large as `room` across lets them be. */
export function GroundDots({ ground, room, onChange }: { ground: RojGround; room: number; onChange: (ground: RojGround) => void }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const between = room < ROJ_GROUNDS.length * (DOT + spacing.sm) ? spacing.xs : spacing.sm;
  const size = Math.min(DOT, Math.floor((room + between) / ROJ_GROUNDS.length - between));
  return (
    <ReachGroup gap={between}>
      <View style={[styles.row, { flexDirection: dir.row, gap: between }]} accessibilityRole="radiogroup" accessibilityLabel={t('roj.make.ground')}>
        {ROJ_GROUNDS.map((name, i) => (
          <Pressable
            key={name}
            onPress={() => {
              if (name === ground) return;
              haptic('select');
              onChange(name);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: name === ground }}
            accessibilityLabel={`${t('roj.make.ground')} ${t('roj.a11y.place', { n: i + 1, total: ROJ_GROUNDS.length })}`}
            testID={`roj-ground-${name}`}
            style={({ pressed }) => [styles.dot, { width: size, height: size }, name === ground && styles.chosen, pressed && { opacity: pressedDim }]}
          >
            {/* The middle of the painting, where its light is. */}
            <View style={{ position: 'absolute', left: -RIM, top: -((size * ROJ_H) / ROJ_W - size) / 2 - RIM }}>
              <RojGroundArt ground={name} width={size} />
            </View>
          </Pressable>
        ))}
      </View>
    </ReachGroup>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  painting: { position: 'absolute', left: -PAST, top: -PAST },
  row: { justifyContent: 'center' },
  dot: { borderRadius: radii.pill, borderWidth: RIM, borderColor: ON_MEDIA.rim, overflow: 'hidden' },
  chosen: { borderColor: ON_MEDIA.ink },
});
