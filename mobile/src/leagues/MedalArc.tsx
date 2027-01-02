import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { LEAGUE_TIERS, leagueTierIndex, type LeagueTier } from '@kurda/shared';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useI18n } from '../i18n/I18nContext';
import { LeagueEmblem } from '../ranks/art';
import { useDirection } from '../reports/direction';
import { Endless } from '../theme/Endless';
import { usePageWidth } from '../theme/pageWidth';
import { thereAndBack, type Round } from '../theme/round';
import { leagueLabel } from './format';

/**
 * The arc on a phone 393 points wide: how large the emblem at each step from the middle is, how far out its middle stands
 * and how far down. An emblem's own square has air round it, so these may run past the arc's top.
 */
const STEPS = [
  { size: 156, out: 0, down: 58 },
  { size: 92, out: 121, down: 84 },
  { size: 78, out: 190, down: 118 },
] as const;
const DRAWN_FOR = 393;
const HEIGHT = 122;

/**
 * The way through the leagues as an arc of their emblems: those passed in colour, the reader's own large in the middle,
 * those ahead as outlines with a keyhole, running off the edges of the page. Read by a screen reader from the button it
 * stands in.
 */
export function MedalArc({ tier }: { tier: LeagueTier }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const width = usePageWidth() || DRAWN_FOR;
  const scale = Math.min(1.1, width / DRAWN_FOR);
  const here = leagueTierIndex(tier);
  return (
    <View style={{ height: Math.round(HEIGHT * scale) }} pointerEvents="none">
      {LEAGUE_TIERS.map((key, i) => {
        const step = STEPS[Math.abs(i - here)];
        if (!step) return null;
        const size = Math.round(step.size * scale);
        // Passed leagues lie where reading starts, so the way runs as the words do.
        const side = Math.sign(i - here) * (dir.rtl ? -1 : 1);
        const place = { width: size, height: size, left: Math.round(width / 2 + side * step.out * scale - size / 2), top: Math.round(step.down * scale - size / 2) };
        const emblem = <LeagueEmblem tier={key} size={size} label={leagueLabel(t, key)} locked={i > here} />;
        return (
          <View key={key} style={[styles.place, place]}>
            {i === here ? <Bobbing>{emblem}</Bobbing> : emblem}
          </View>
        );
      })}
    </View>
  );
}

/** How far, and how slowly, the learner's own emblem rides on its water. */
const BOB: Round = { ms: 2600, at: (moment) => ({ y: -3 * thereAndBack(moment) }) };

/**
 * The learner's own emblem, floating: it rises and settles a few points every couple of seconds, the one live thing
 * among them. Still while the page is unfocused, backgrounded or under Reduce Motion (`useMotionAlive`).
 */
export function Bobbing({ children }: { children: ReactNode }): React.JSX.Element {
  const alive = useMotionAlive();
  return (
    <Endless round={BOB} on={alive}>
      {children}
    </Endless>
  );
}

const styles = StyleSheet.create({ place: { position: 'absolute' } });
