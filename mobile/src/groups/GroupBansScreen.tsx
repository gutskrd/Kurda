import { useCallback, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { Alert } from '../theme/Alert';
import { FlatList } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import type { GroupBan } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useFocusRead } from '../api/focusRead';
import type { ApiError } from '../api/types';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { Avatar } from '../profile/Avatar';
import { shownName } from '../social/format';
import { useDirection } from '../reports/direction';
import { formatUntil } from '../reports/sendErrors';
import { EmptyState } from '../theme/EmptyState';
import { ClayButton, ErrorRetry, GradientBackground } from '../theme/glass';
import { SkeletonList } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { groupBans, unbanMember } from './api';
import { groupError } from './groupError';
import { heldRow } from '../theme/MotionParts';

/**
 * Who is banned from a group, newest first, for its owner and admins: until when, the reason, who banned them, and
 * whether their requests to come back were stopped. Unban asks first, and does not add them back.
 */
export function GroupBansScreen({ groupId, onExit }: { groupId: string; onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const [bans, setBans] = useState<GroupBan[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  // Read each time the page comes into view, and again for a retry.
  const readAgain = useFocusRead(
    useCallback(
      (live: () => boolean) => {
        setError(null);
        void groupBans(client, groupId).then((res) => {
          if (!live()) return;
          if (res.ok) setBans(res.data.bans);
          else setError(res.error);
        });
      },
      [client, groupId],
    ),
  );

  const unban = async (ban: GroupBan): Promise<void> => {
    haptic('tap');
    setFailed(null);
    // Gone as it is confirmed; the server's no puts the list back as it was.
    const before = bans;
    setBans((list) => (list ?? []).filter((b) => b.userId !== ban.userId));
    const res = await unbanMember(client, groupId, ban.userId);
    if (!res.ok) {
      setBans(before);
      haptic('error');
      setFailed(groupError(res.error, t));
      return;
    }
    AccessibilityInfo.announceForAccessibility?.(t('groups.bans.unbanned', { name: shownName(ban) }));
  };

  const confirmUnban = (ban: GroupBan): void => {
    Alert.alert(t('groups.bans.unbanFrom', { name: shownName(ban) }), t('groups.bans.unbanBody', { name: shownName(ban) }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('groups.bans.unban'), onPress: () => void unban(ban) },
    ]);
  };

  return (
    <GradientBackground>
      <ScreenHeader title={t('groups.bans.title')} onBack={onExit} hairline />
      <FlatList
        data={bans ?? []}
        keyExtractor={(b) => b.userId}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          failed ? (
            <Text style={[styles.failed, { color: colors.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
              {failed}
            </Text>
          ) : null
        }
        ListEmptyComponent={
          bans === null ? (
            error ? (
              <ErrorRetry message={groupError(error, t)} onRetry={readAgain} />
            ) : (
              <SkeletonList count={3} />
            )
          ) : (
            <EmptyState scene="cat" title={t('groups.bans.empty')} body={t('groups.bans.emptyBody')} />
          )
        }
        renderItem={({ item: b }) => {
          const until = b.until ? t('groups.bans.until', { date: formatUntil(b.until, locale) }) : t('groups.ban.forGood');
          return (
            <View style={[styles.card, { backgroundColor: colors.surface }]}>
              <Pressable
                onPress={() => navigation.navigate('UserProfile', { userId: b.userId })}
                accessibilityRole="button"
                accessibilityLabel={`${shownName(b)}, ${until}`}
                // Held, the row fills as a list row does; it opens their profile.
                style={({ pressed }) => [styles.who, { flexDirection: dir.row }, pressed && heldRow(colors.controlTrack)]}
              >
                <Avatar name={shownName(b)} size={44} photoUrl={b.avatarUrl} />
                <View style={styles.names}>
                  <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
                    {shownName(b)}
                  </Text>
                  <Text style={[styles.sub, dir.text, { color: colors.textPrimary }]}>{until}</Text>
                </View>
              </Pressable>
              {b.reason ? <Text style={[styles.sub, dir.free, { color: colors.textPrimary }]}>{t('groups.standing.reason', { reason: b.reason })}</Text> : null}
              <Text style={[styles.sub, dir.text, { color: colors.textSecondary }]}>
                {b.bannedBy ? t('groups.bans.by', { name: b.bannedBy }) : t('groups.bans.byGone')}
                {b.requestsClosed ? ` · ${t('groups.bans.requestsClosed')}` : ''}
              </Text>
              <ClayButton
                label={t('groups.bans.unban')}
                accessibilityLabel={t('groups.bans.unbanFrom', { name: shownName(b) })}
                variant="outline"
                onPress={() => confirmUnban(b)}
              />
            </View>
          );
        }}
      />
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  list: { padding: layout.gutter, gap: layout.rowGap },
  failed: { fontSize: typography.sizes.text, lineHeight: 21, textAlign: 'center', paddingBottom: spacing.sm },
  card: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.sm },
  who: { alignItems: 'center', gap: spacing.ms },
  names: { flex: 1, gap: 2 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  sub: { fontSize: typography.sizes.text, lineHeight: 21 },
});
