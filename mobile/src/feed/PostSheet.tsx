import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET, reachRoom } from '../a11y/a11y';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { GroupAvatar } from '../groups/GroupAvatar';
import { useI18n } from '../i18n/I18nContext';
import { useParentalOff } from '../parental/supervision';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { SendErrorNotice } from '../reports/SendError';
import { linkShare } from '../share/linkShare';
import { shownName } from '../social/format';
import { findsPerson } from '../social/toWhom';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { useCopy } from '../theme/CopyButton';
import { ErrorRetry } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { Loading } from '../theme/Loading';
import { PressableScale } from '../theme/MotionParts';
import { SearchField } from '../theme/SearchField';
import { Skeleton } from '../theme/Skeleton';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fitted, fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { postUrl } from './api';
import { useSendPost, type SendTo } from './useSendPost';

/** One thing to do with a post, as a round button with its words under it. */
export interface PostWay {
  key: string;
  icon: IconName;
  label: string;
  /** Said in the colour of what cannot be taken back lightly. */
  danger?: boolean;
  onPress: () => void;
}

/** A post as it is passed on: its path on the website, absent while nobody else may open it, and a line to go with the link. */
export interface PassedOn {
  href?: string;
  title?: string | null;
  excerpt?: string | null;
}

/** Past this many people a search field leads the list. */
const SEARCH_FROM = 6;
/** How many rows are drawn at once; the rest follow without holding up the sheet. */
const FIRST_ROWS = 12;
/** How much of a post goes with its link where it has no title. */
const LINE = 120;

/**
 * A post's own sheet: what can be done with it as a row of round buttons, and under it whom to pass it on to. Held down,
 * a post opens it with its `ways`; Share opens it without any. Somebody sent to is marked Sent in place, so it can go to
 * several before the sheet is closed. Who has nobody to write to here (a guest, or a child whose chats are off) gets the
 * link's two ways in the row instead.
 */
export function PostSheet({ title, ways = NONE, post, onWay, onClose }: { title: string; ways?: readonly PostWay[]; post: PassedOn; onWay?: (way: PostWay) => void; onClose: () => void }): React.JSX.Element {
  const { isGuest } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const chatsOff = useParentalOff('chat');
  const url = post.href ? postUrl({ href: post.href }) : null;
  const line = post.title?.trim() || post.excerpt?.trim().slice(0, LINE) || '';
  const sends = url !== null && !isGuest && !chatsOff;
  const { copied, copy } = useCopy(url ?? '');

  const shareOut = async (): Promise<void> => {
    if (!url) return;
    try {
      const result = await Share.share(linkShare(url, line));
      if (result.action === Share.sharedAction) onClose();
    } catch {
      // The phone's own sheet was put away or refused; nothing was shared.
    }
  };
  const link: PostWay[] = url
    ? [
        { key: 'copy', icon: copied ? 'check' : 'link', label: t(copied ? 'share.copied' : 'share.copy'), onPress: copy },
        { key: 'out', icon: 'share', label: t('share.elsewhere'), onPress: () => void shareOut() },
      ]
    : [];
  const small = sends ? (
    <View style={[styles.links, { flexDirection: dir.row }]}>
      {link.map((way) => (
        <PressableScale key={way.key} onPress={way.onPress} accessibilityRole="button" accessibilityLabel={way.label} testID={`post-way-${way.key}`} style={[styles.small, { backgroundColor: colors.controlTrack }]}>
          <Icon name={way.icon} size={22} color={colors.textPrimary} />
        </PressableScale>
      ))}
    </View>
  ) : undefined;
  const row = sends ? ways : [...ways, ...link];

  return (
    <BottomSheet
      visible
      title={title}
      titleEnd={ways.length === 0 ? small : undefined}
      detents={sends ? HEIGHTS : undefined}
      toEdge
      onClose={onClose}
      contentStyle={styles.sheet}
      testID="post-sheet"
    >
      <SheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        {row.length > 0 ? <Ways ways={row} onWay={(way) => (link.includes(way) || !onWay ? way.onPress() : onWay(way))} /> : null}
        {sends ? (
          <>
            {ways.length > 0 ? (
              <View style={[styles.heading, { flexDirection: dir.row }]}>
                <Text accessibilityRole="header" numberOfLines={2} style={[styles.headingText, dir.text, { color: colors.textPrimary }]}>
                  {t('share.withFriends')}
                </Text>
                {small}
              </View>
            ) : null}
            <People text={line ? `${line}\n${url}` : url} onClose={onClose} />
          </>
        ) : null}
      </SheetScrollView>
    </BottomSheet>
  );
}

const NONE: readonly PostWay[] = [];
const HEIGHTS = [0.62, 1] as const;

/** What the row of round buttons keeps of their reach. */
const ROOM = reachRoom(spacing.sm);

/** The round buttons, side by side, running off the edge where there are more than fit. */
function Ways({ ways, onWay }: { ways: readonly PostWay[]; onWay: (way: PostWay) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const scroller = useRef<ScrollView>(null);
  const dragged = useRef(false);
  return (
    <ScrollView
      ref={scroller}
      onContentSizeChange={() => {
        if (dir.rtl && !dragged.current) scroller.current?.scrollToEnd({ animated: false });
      }}
      onScrollBeginDrag={() => {
        dragged.current = true;
      }}
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      style={ROOM.scroller}
      contentContainerStyle={[styles.ways, ROOM.content, { flexDirection: dir.row }]}
      testID="post-ways"
    >
      {ways.map((way) => (
        <PressableScale key={way.key} onPress={() => onWay(way)} accessibilityRole="button" accessibilityLabel={way.label} testID={`post-way-${way.key}`} style={styles.way}>
          <View style={[styles.disc, { backgroundColor: colors.controlTrack }]}>
            <Icon name={way.icon} size={26} color={way.danger ? colors.danger : colors.textPrimary} />
          </View>
          <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={2} style={[styles.wayLabel, { color: way.danger ? colors.danger : colors.textPrimary }]}>
            {way.label}
          </Text>
        </PressableScale>
      ))}
    </ScrollView>
  );
}

/** Whom to send it to: friends and groups together, each with its own Send. */
function People({ text, onClose }: { text: string; onClose: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const { people, unread, readAgain, sent, send, failed, dismiss } = useSendPost(text, true);
  const [query, setQuery] = useState('');
  const found = useMemo(() => (people ?? []).filter(findsPerson(query)), [people, query]);
  const shown = useDeferredValue(found, found.slice(0, FIRST_ROWS));
  // Two people of one name are told apart by their handles.
  const twins = useMemo(() => {
    const names = (people ?? []).map(shownName);
    return new Set(names.filter((name, i) => names.indexOf(name) !== i));
  }, [people]);

  const many = (people?.length ?? 0) > SEARCH_FROM;

  if (unread) return <ErrorRetry message={describeError(unread, t)} onRetry={readAgain} />;
  if (people === null) {
    return (
      <View accessibilityLabel={t('common.loading')}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.person, { flexDirection: dir.row }]}>
            <Skeleton width={FACE} height={FACE} radius={radii.pill} />
            <Skeleton width="45%" height={14} radius={radii.xs} />
          </View>
        ))}
      </View>
    );
  }
  if (people.length === 0) return <Text style={[styles.note, { color: colors.textSecondary }]}>{t('share.noFriendsYet')}</Text>;
  return (
    <>
      {many ? (
        <View style={styles.search}>
          <SearchField value={query} onChangeText={setQuery} label={t('share.searchFriends')} placeholder={t('share.searchFriends')} />
        </View>
      ) : null}
      <SendErrorNotice error={failed} onDismiss={dismiss} onNavigate={onClose} />
      {shown.map((to) => (
        <Person key={to.userId} to={to} handle={!to.group && twins.has(shownName(to))} state={sent[to.userId]} onSend={() => send(to)} />
      ))}
    </>
  );
}

function Person({ to, handle, state, onSend }: { to: SendTo; handle: boolean; state?: 'sending' | 'sent'; onSend: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const name = shownName(to);
  return (
    <PressableScale
      onPress={onSend}
      disabled={state !== undefined}
      accessibilityRole="button"
      accessibilityLabel={state === 'sent' ? t('share.sentTo', { name }) : t('rail.messageWho', { name })}
      accessibilityState={{ disabled: state !== undefined, busy: state === 'sending' }}
      testID={`post-send-${to.userId}`}
      style={[styles.person, { flexDirection: dir.row }]}
    >
      {to.group ? <GroupAvatar name={name} size={FACE} photoUrl={to.photoUrl} /> : <Avatar name={to.username} size={FACE} photoUrl={to.photoUrl} />}
      <View style={styles.who}>
        <Text style={[styles.name, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
          {name}
        </Text>
        {handle ? (
          <Text style={[styles.handle, dir.free, { color: colors.textSecondary }]} numberOfLines={1}>
            @{to.username}
          </Text>
        ) : null}
      </View>
      {state === 'sending' ? (
        <View style={styles.send}>
          <Loading />
        </View>
      ) : state === 'sent' ? (
        <View style={[styles.send, { flexDirection: dir.row }]} testID="share-sent">
          <Icon name="check" size={18} color={colors.success} />
          <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={1} style={[styles.sendText, { color: colors.textSecondary }]}>
            {t('chat.receipt.sent')}
          </Text>
        </View>
      ) : (
        <View style={[styles.send, { backgroundColor: colors.accentSoft }]}>
          <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={1} style={[styles.sendText, { color: colors.accentText }]}>
            {t('chat.send')}
          </Text>
        </View>
      )}
    </PressableScale>
  );
}

const FACE = 44;
const DISC = 60;
/** Four and a bit on the narrowest usual phone, so the one cut at the edge says there are more. */
const WAY = 84;
/** The words under one, a share of the text size. */
const WAY_LABEL = 0.78;

const styles = StyleSheet.create({
  // The rows run to the sheet's edges, and take the gutter inside.
  sheet: { paddingHorizontal: 0 },
  body: { paddingBottom: spacing.sm },
  // Grows to the sheet's width, so a short row right to left still starts at the right.
  ways: { flexGrow: 1, paddingHorizontal: layout.gutter - (WAY - DISC) / 2 },
  way: { width: WAY, alignItems: 'center', gap: spacing.sm },
  disc: { width: DISC, height: DISC, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  wayLabel: { fontSize: fitted(typography.sizes.text, WAY_LABEL), lineHeight: 17, textAlign: 'center', paddingHorizontal: spacing.xs },
  heading: { alignItems: 'center', gap: spacing.ms, paddingHorizontal: layout.gutter, paddingTop: spacing.md, paddingBottom: spacing.xs },
  headingText: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  links: { gap: spacing.sm },
  small: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  search: { paddingHorizontal: layout.gutter, paddingBottom: spacing.xs },
  person: { alignItems: 'center', gap: spacing.ms, minHeight: FACE + spacing.md, paddingHorizontal: layout.gutter, paddingVertical: spacing.sm },
  who: { flex: 1, minWidth: 0 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  handle: { fontSize: typography.sizes.text },
  send: { minWidth: 76, height: 36, paddingHorizontal: spacing.md, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  sendText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  note: { fontSize: typography.sizes.text, lineHeight: 22, textAlign: 'center', paddingHorizontal: layout.gutter, paddingVertical: spacing.md },
});
