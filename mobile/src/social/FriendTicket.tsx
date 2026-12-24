import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { Ticket, TicketBurst, TicketStamp, ticketTone, TEAR_MS } from '../play/Ticket';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { timing } from '../theme/animate';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { duration } from '../theme/motion';
import { heldRow } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

/**
 * A friend request as a ticket: the same paper and stub as an invite to play (play/Ticket.tsx), its stub in the accent's tint.
 * Received, Accept tears its stub off with a small burst and stamps it "Friends"; Decline folds it away. Sent, the Add
 * button hands a small ticket over (TicketSlip) and says "Requested"; taking it back slips it home. Under Reduce Motion
 * only the stamp and words change.
 */

export type RequestAnswer = 'accepted' | 'declined';

/** How long an accepted request stays, stamped, before it leaves the list; and how long a declined one takes to fold away. */
export const ACCEPTED_HOLD_MS = 1300;
export const DECLINE_FOLD_MS = duration.base + 60;

export interface RequestPerson {
  userId: string;
  username: string;
  displayName?: string | null;
  /** Their picture as the server resolves it (an uploaded photo, else the avatar they chose). */
  avatarUrl?: string | null;
}

export function FriendRequestTicket({
  person,
  answer,
  onOpen,
  onAccept,
  onDecline,
  acceptLabel,
  declineLabel,
  onSayHi,
}: {
  person: RequestPerson;
  /** Answered on this phone a moment ago: stamped or folding, until the list lets it go. */
  answer: RequestAnswer | null;
  onOpen: () => void;
  onAccept: () => void;
  onDecline: () => void;
  acceptLabel: string;
  declineLabel: string;
  /** Once accepted, the way to the new friend's conversation beside the stamp, where the list keeps the ticket. */
  onSayHi?: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const accepted = answer === 'accepted';

  // Folded down and away, like a ticket put back in a pocket, and opened again if the answer did not get through.
  const fold = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (answer !== 'declined') {
      fold.setValue(0);
      return;
    }
    if (reduce) return;
    const run = timing(fold, 1, DECLINE_FOLD_MS, { easing: Easing.in(Easing.quad) });
    run.start();
    return () => run.stop();
  }, [answer, reduce, fold]);
  // The burst goes off as the stub comes away.
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (!accepted) return;
    const id = setTimeout(() => setBurst((n) => n + 1), TEAR_MS / 2);
    return () => clearTimeout(id);
  }, [accepted]);

  const folding = {
    opacity: fold.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0.6, 0] }),
    transform: [
      { perspective: 700 },
      { translateY: fold.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) },
      { rotateX: fold.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '70deg'] }) },
    ],
  };
  const tone = ticketTone(colors);
  const who = (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={person.displayName ? `${person.username}, ${person.displayName}` : person.username}
      // Held, the row fills as a list row does; it opens their profile.
      style={({ pressed }) => [styles.who, { flexDirection: dir.row }, pressed && heldRow(colors.controlTrack)]}
    >
      <Avatar name={person.displayName || person.username} size={56} photoUrl={person.avatarUrl ?? undefined} />
      <View style={styles.names}>
        <Text style={[styles.name, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
          {person.displayName || person.username}
        </Text>
        <Text style={[styles.wants, dir.text, { color: colors.textSecondary }]} numberOfLines={2}>
          {t('rail.wantsToBeFriends')}
        </Text>
      </View>
    </Pressable>
  );
  const stamp = (
    <View style={styles.stampSpot}>
      <TicketStamp label={t('friends.title')} tone="success" land />
      <TicketBurst fired={burst} colour={colors.success} reach={52} />
    </View>
  );

  return (
    <Animated.View style={folding}>
      <Ticket
        torn={accepted}
        stub={<Icon name="user-plus" size={24} color={tone.ink} />}
        bodyStyle={styles.body}
      >
        {who}
        {accepted && onSayHi ? (
          <View style={[styles.done, { flexDirection: dir.row }]}>
            {stamp}
            <ClayButton label={t('friends.sayHi')} icon="chat" tone="primary" size="compact" onPress={onSayHi} testID="friend-say-hi" />
          </View>
        ) : accepted ? (
          stamp
        ) : (
          <View style={[styles.actions, { flexDirection: dir.row }]}>
            <ClayButton label={t('friends.accept')} accessibilityLabel={acceptLabel} icon="check" tone="primary" onPress={onAccept} disabled={answer !== null} style={styles.action} />
            <ClayButton label={t('friends.decline')} accessibilityLabel={declineLabel} icon="close" onPress={onDecline} disabled={answer !== null} style={styles.action} />
          </View>
        )}
      </Ticket>
    </Animated.View>
  );
}

/** How long a slip takes to leave the button, or to come home to it. */
const SLIP_MS = 560;

/**
 * A button that hands a small ticket over: when `sent` turns true the ticket pops out and slips away towards the side a
 * line ends on; when it turns false (the request taken back) it slips home. Nothing on the first render, or under
 * Reduce Motion, where the button's words are the answer.
 */
export function TicketSlip({ sent, children }: { sent: boolean; children: ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const dir = useDirection();
  const last = useRef(sent);
  const p = useRef(new Animated.Value(0)).current;
  const [going, setGoing] = useState<'away' | 'home' | null>(null);
  useEffect(() => {
    if (sent === last.current) return;
    last.current = sent;
    if (reduce) return;
    setGoing(sent ? 'away' : 'home');
    p.setValue(0);
    const run = timing(p, 1, SLIP_MS, { easing: sent ? Easing.in(Easing.quad) : Easing.out(Easing.quad) });
    run.start(({ finished }) => {
      if (finished) setGoing(null);
    });
    return () => run.stop();
  }, [sent, reduce, p]);
  const side = dir.row === 'row-reverse' ? -1 : 1;
  // The same path both ways: out of the button and off, or in from off and into it.
  const along = going === 'home' ? p.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) : p;
  const tone = ticketTone(colors);
  return (
    <View>
      {children}
      {going ? (
        <View pointerEvents="none" style={styles.slipSpot} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
          <Animated.View
            style={[
              styles.slip,
              {
                backgroundColor: colors.surface,
                borderColor: tone.edge,
                opacity: along.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0] }),
                transform: [
                  { translateX: along.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0, 84 * side] }) },
                  { translateY: along.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, -6, -54] }) },
                  { rotate: along.interpolate({ inputRange: [0, 0.25, 1], outputRange: ['0deg', `${-4 * side}deg`, `${16 * side}deg`] }) },
                  { scale: along.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.5, 1, 0.85] }) },
                ],
              },
            ]}
          >
            <View style={[styles.slipStub, { backgroundColor: tone.face }, side < 0 ? styles.slipStubRight : styles.slipStubLeft]}>
              <Icon name="ticket" size={14} color={tone.ink} />
            </View>
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.ms },
  who: { flex: 1, alignItems: 'center', gap: spacing.ms },
  names: { flex: 1, gap: 2 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  wants: { fontSize: typography.sizes.text },
  actions: { gap: spacing.sm },
  action: { flex: 1 },
  done: { alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  stampSpot: { alignItems: 'center', justifyContent: 'center', minHeight: 44, alignSelf: 'flex-start', paddingHorizontal: spacing.xs },
  slipSpot: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  // A ticket in small: the paper edged in the stub's colour, the stub on the side a line starts from.
  slip: { width: 64, height: 30, borderRadius: radii.xs, borderWidth: 2, overflow: 'hidden' },
  slipStub: { position: 'absolute', top: 0, bottom: 0, width: 22, alignItems: 'center', justifyContent: 'center' },
  slipStubLeft: { left: 0 },
  slipStubRight: { right: 0 },
});
