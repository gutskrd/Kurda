import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Share, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import * as Clipboard from 'expo-clipboard';
import { useAuth } from '../auth/AuthContext';
import type { ApiError } from '../api/types';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { listFriends, type FriendSummary } from '../play/api';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { SendErrorNotice } from '../reports/SendError';
import { Sheet } from '../stories/ui';
import { ClayButton, ErrorRetry } from '../theme/glass';
import { describeError } from '../api/errors';
import { Icon } from '../theme/Icon';
import { Loading } from '../theme/Loading';
import { PressableScale } from '../theme/MotionParts';
import { SearchField } from '../theme/SearchField';
import { Skeleton } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { postUrl } from './api';
import type { FeedItem } from './types';

/** Past this many friends a search field leads the list, as on the website. */
const SEARCH_FROM = 6;

/** A friend's name as their friends know it, with the username behind it. */
const nameOf = (f: FriendSummary): string => f.displayName?.trim() || f.username;

/** One line of the post to carry with its link. */
function shareText(item: FeedItem): string {
  return item.title?.trim() || item.excerpt?.trim()?.slice(0, 120) || '';
}

/**
 * Passing a post on, as the website's share does: the system share sheet, copying the link, or sending it to friends
 * as chat messages. Each friend sent to is marked Sent in place, so it can go to several before the sheet is closed; a
 * message the server did not take says why and leaves that friend to try again. A guest has no friends to send to and
 * sees only the first two.
 */
export function SharePostSheet({ item, onClose }: { item: FeedItem; onClose: () => void }): React.JSX.Element {
  const { client, isGuest } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const url = postUrl(item);
  const line = shareText(item);
  const [copied, setCopied] = useState(false);
  const [friends, setFriends] = useState<FriendSummary[] | null>(null);
  const [query, setQuery] = useState('');
  // Who it is on its way to or has reached, by friend.
  const [sending, setSending] = useState<Record<string, 'sending' | 'sent'>>({});
  const [failed, setFailed] = useState<ApiError | null>(null);
  // The friends could not be read: said as that, with Try again, never as having none.
  const [unread, setUnread] = useState<ApiError | null>(null);
  const [round, setRound] = useState(0);
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (isGuest) return;
    let live = true;
    void listFriends(client).then((res) => {
      if (!live) return;
      if (res.ok) setFriends(res.data.friends);
      else setUnread(res.error);
    });
    return () => {
      live = false;
    };
  }, [client, isGuest, round]);

  const shareOut = async (): Promise<void> => {
    try {
      const result = await Share.share({ message: line ? `${line}\n${url}` : url, url });
      if (result.action === Share.sharedAction) onClose();
    } catch {
      // The sheet was dismissed or the platform refused it; nothing was shared.
    }
  };

  const copy = async (): Promise<void> => {
    await Clipboard.setStringAsync(url);
    haptic('tap');
    setCopied(true);
    timers.current.push(setTimeout(() => setCopied(false), 2000));
  };

  const send = async (friend: FriendSummary): Promise<void> => {
    if (sending[friend.userId]) return;
    setFailed(null);
    setSending((now) => ({ ...now, [friend.userId]: 'sending' }));
    haptic('tap');
    const res = await client.post(`/chat/${friend.userId}/messages`, { body: line ? `${line}\n${url}` : url });
    if (!res.ok) {
      setSending(({ [friend.userId]: _, ...rest }) => rest);
      setFailed(res.error);
      haptic('error');
      return;
    }
    setSending((now) => ({ ...now, [friend.userId]: 'sent' }));
    AccessibilityInfo.announceForAccessibility?.(t('share.sentTo', { name: nameOf(friend) }));
  };

  const wanted = query.trim().toLowerCase();
  const shown = (friends ?? []).filter((f) => f.username.toLowerCase().includes(wanted) || nameOf(f).toLowerCase().includes(wanted));
  const searchable = (friends?.length ?? 0) > SEARCH_FROM;

  return (
    <Sheet title={t('share.title')} onClose={onClose}>
      <View style={styles.ways}>
        <ClayButton label={t('share.shareOut')} icon="share" tone="primary" onPress={() => void shareOut()} />
        <ClayButton label={copied ? t('share.copied') : t('share.copy')} icon={copied ? 'check' : 'link'} variant="outline" onPress={() => void copy()} />
      </View>

      {isGuest ? null : (
        <View style={styles.friends}>
          <Text style={[styles.divider, { color: colors.textSecondary }]}>{t('share.orSendHere')}</Text>
          {unread ? (
            <ErrorRetry
              message={describeError(unread, t)}
              onRetry={() => {
                setUnread(null);
                setRound((r) => r + 1);
              }}
            />
          ) : friends === null ? (
            <View accessibilityLabel={t('common.loading')}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={[styles.friend, { flexDirection: dir.row }]}>
                  <Skeleton width={FACE} height={FACE} radius={radii.pill} />
                  <Skeleton width="50%" height={14} radius={radii.xs} />
                </View>
              ))}
            </View>
          ) : friends.length === 0 ? (
            <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t('share.noFriendsYet')}</Text>
          ) : (
            <>
              {searchable ? <SearchField value={query} onChangeText={setQuery} label={t('share.searchFriends')} placeholder={t('share.searchFriends')} /> : null}
              <SendErrorNotice error={failed} onDismiss={() => setFailed(null)} onNavigate={onClose} style={styles.error} />
              {shown.map((f) => {
                const state = sending[f.userId];
                return (
                  <PressableScale
                    key={f.userId}
                    onPress={() => void send(f)}
                    disabled={state !== undefined}
                    accessibilityRole="button"
                    accessibilityLabel={state === 'sent' ? t('share.sentTo', { name: nameOf(f) }) : t('rail.messageWho', { name: nameOf(f) })}
                    accessibilityState={{ disabled: state !== undefined }}
                    style={[styles.friend, { flexDirection: dir.row }]}
                  >
                    <Avatar name={f.username} size={FACE} photoUrl={f.avatarUrl} />
                    <View style={styles.who}>
                      <Text style={[styles.name, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
                        {nameOf(f)}
                      </Text>
                      {nameOf(f) !== f.username ? (
                        <Text style={[styles.handle, dir.free, { color: colors.textSecondary }]} numberOfLines={1}>
                          @{f.username}
                        </Text>
                      ) : null}
                    </View>
                    {state === 'sending' ? (
                      <Loading />
                    ) : state === 'sent' ? (
                      <View style={[styles.sent, { flexDirection: dir.row }]} testID="share-sent">
                        <Icon name="check" size={18} color={colors.success} />
                        <Text style={[styles.sentText, { color: colors.textSecondary }]}>{t('chat.receipt.sent')}</Text>
                      </View>
                    ) : (
                      <Icon name="send" size={18} color={colors.textSecondary} style={dir.flip} />
                    )}
                  </PressableScale>
                );
              })}
            </>
          )}
        </View>
      )}
    </Sheet>
  );
}

const FACE = 36;

const styles = StyleSheet.create({
  ways: { gap: spacing.sm },
  friends: { gap: spacing.xs, marginTop: spacing.md },
  divider: { fontSize: typography.sizes.text, textAlign: 'center', marginBottom: spacing.xs },
  sent: { alignItems: 'center', gap: spacing.xs },
  sentText: { fontSize: typography.sizes.text },
  who: { flex: 1, minWidth: 0 },
  handle: { fontSize: typography.sizes.text },
  note: { fontSize: typography.sizes.text, lineHeight: 21, textAlign: 'center' },
  error: { marginHorizontal: 0 },
  friend: { alignItems: 'center', gap: spacing.md - 4, minHeight: FACE + spacing.md, paddingVertical: spacing.xs },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
