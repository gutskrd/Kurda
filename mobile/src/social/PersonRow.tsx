import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { Avatar } from '../profile/Avatar';
import { atHandle } from '../profile/handle';
import { useDirection } from '../reports/direction';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { usePageWidth } from '../theme/pageWidth';
import { radii, spacing, typography } from '../theme/tokens';
import { meet } from './openPerson';

export interface Person {
  userId: string;
  username: string;
  displayName?: string | null;
  /** Their picture as the server resolves it (an uploaded photo, else the avatar they chose). */
  avatarUrl?: string | null;
  online?: boolean;
}

/** A face large enough to know someone by without reading their name. */
const FACE = 56;
/** On a narrow phone, where the name needs the room more. */
const SNUG_FACE = 48;
/** The page width from which a row has room for the large face, a name and a button with its picture. */
export const ROOMY_ROW = 375;

export function useRowFace(): number {
  return usePageWidth() >= ROOMY_ROW ? FACE : SNUG_FACE;
}

/** From this text size on, the buttons stand under the name, which would have no room beside them. */
const LARGE_TEXT = 1.35;
const DOT = 16;

/**
 * Someone in a list: their face, the name they go by and one line under it, with what can be done with them at the end
 * (`children`). The face and names open their profile. A friend who is around has a green dot and is said to be online;
 * otherwise the line is their handle, unless `line` says something more useful.
 */
export function PersonRow({ person, line, onOpen, children }: { person: Person; line?: string; onOpen: () => void; children?: ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const stacked = useWindowDimensions().fontScale >= LARGE_TEXT;
  const face = useRowFace();
  const name = person.displayName || person.username;
  const under = line ?? (person.online ? t('profile.online') : person.displayName ? atHandle(person.username) : null);
  // The person and the row's buttons side by side, never nested: a screen reader reaches only the outer of two nested buttons.
  return (
    <View style={[styles.row, { backgroundColor: colors.glassFill }, stacked ? styles.stacked : { flexDirection: dir.row }]}>
      <PressableScale
        style={[styles.who, face === SNUG_FACE && styles.snug, !stacked && styles.beside, { flexDirection: dir.row }]}
        onPress={() => {
          meet(person.userId, person);
          onOpen();
        }}
        accessibilityRole="button"
        accessibilityLabel={
          person.displayName
            ? t('friends.openProfileNamed', { username: person.username, name: person.displayName })
            : t('friends.openProfile', { username: person.username })
        }
      >
        <View>
          <Avatar name={name} size={face} photoUrl={person.avatarUrl ?? undefined} />
          {person.online ? (
            <View
              style={[styles.dot, dir.row === 'row-reverse' ? styles.dotLeft : styles.dotRight, { backgroundColor: colors.success, borderColor: colors.surface }]}
              testID="person-online"
            />
          ) : null}
        </View>
        <View style={styles.names}>
          {/* A single word is shortened rather than broken over two lines. */}
          <Text style={[styles.name, dir.free, { color: colors.textPrimary }]} numberOfLines={/\s/.test(name) ? 2 : 1}>
            {name}
          </Text>
          {under ? (
            <Text style={[styles.under, dir.free, { color: colors.textSecondary }]} numberOfLines={/\s/.test(under) ? 3 : 1}>
              {under}
            </Text>
          ) : null}
        </View>
      </PressableScale>
      {children ? <View style={[styles.buttons, { flexDirection: dir.row }, stacked && styles.below]}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: spacing.sm, borderRadius: radii.lg, padding: spacing.ms },
  stacked: { alignItems: 'stretch' },
  who: { alignItems: 'center', gap: spacing.ms },
  snug: { gap: spacing.sm },
  beside: { flex: 1 },
  buttons: { alignItems: 'center', gap: spacing.xs + 2 },
  below: { justifyContent: 'flex-end' },
  names: { flex: 1, gap: 2 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  under: { fontSize: typography.sizes.text },
  dot: { position: 'absolute', bottom: 0, width: DOT, height: DOT, borderRadius: radii.pill, borderWidth: 3 },
  dotRight: { right: 0 },
  dotLeft: { left: 0 },
});
