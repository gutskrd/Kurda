import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { raysUntil, type RojSign } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Rays, ringOf, type Ring } from './RojFace';
import { dropDay, useDayOf, useRojOpen } from './store';

/**
 * Somebody's face away from the row on Home, beside what they wrote or on their profile. While they have a day the
 * reader may open, the sun's rays stand round it and a tap opens the day; otherwise it does what the face always did.
 */

/**
 * The day as it is known here, which counts what was seen since the page was read, unless the page tells of a newer one:
 * then `newer`, and the day is read again to be opened.
 */
function useRing(userId: string, sign: RojSign | undefined): { ring: Ring | null; newer: boolean } {
  const open = useRojOpen();
  const day = useDayOf(userId);
  if (!open) return { ring: null, newer: false };
  const last = day?.items.at(-1);
  if (day && (!last || !sign || Date.parse(sign.until) <= Date.parse(last.expiresAt))) return { ring: ringOf(day.items), newer: false };
  const rays = sign ? raysUntil(sign.until) : 0;
  return { ring: sign && rays > 0 ? { rays, fresh: sign.fresh } : null, newer: day !== undefined };
}

export function DayFace({
  userId,
  name,
  sign,
  size,
  room,
  onPress,
  children,
}: {
  userId: string;
  name: string;
  /** What the server said of their day, with the page the face is on. */
  sign?: RojSign;
  /** The face's side, and how far the rays reach past it; they take no room of their own. */
  size: number;
  room: number;
  /** What a tap does while there is no day: opens the person, or nothing where the page is theirs already. */
  onPress?: () => void;
  children: ReactNode;
}): React.JSX.Element {
  const { t } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const { ring, newer } = useRing(userId, sign);
  const act = ring
    ? () => {
        if (newer) dropDay(userId);
        navigation.navigate('Roj', { userId, only: true });
      }
    : onPress;
  const face = (
    <>
      {ring ? (
        <View style={[styles.rays, { left: -room, top: -room }]} pointerEvents="none">
          <Rays side={size + room * 2} face={size} ring={ring} />
        </View>
      ) : null}
      {children}
    </>
  );
  if (!act) return <>{face}</>;
  return (
    <Pressable
      onPress={act}
      accessibilityRole="button"
      accessibilityLabel={ring ? t(ring.fresh ? 'roj.new' : 'roj.seen', { name: t('roj.card.theirs', { name }) }) : name}
      reachSize={{ width: size, height: size }}
      testID={ring ? `day-face-${userId}` : undefined}
      style={({ pressed }) => pressed && heldDim}
    >
      {face}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rays: { position: 'absolute' },
});
