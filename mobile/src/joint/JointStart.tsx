import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { JOINT_OPEN_MAX, JOINT_PEOPLE_MAX, type JointCard, type JointFriend } from '@kurda/shared';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { describePostError } from '../composer/errors';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useLastPaper } from '../composer/lastPaper';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useBarRoom } from '../navigation/tabBarLayout';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { FriendPicker, togglePick } from '../play/FriendPicker';
import { HeldNotice, useAccountHeld } from '../reports/HeldNotice';
import { useDirection } from '../reports/direction';
import { shownName } from '../social/format';
import { ClayButton, GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { friendsToAsk, listBoards, startBoard } from './api';
import { BoardFaces } from './BoardFaces';
import { CANNOT, asFriend } from './PeopleSheet';

/** Making a post with friends: those already begun and those this person is asked to, then choosing who for a new one. */

export function JointStart({ onOpen, onExit }: { /** Opens a board; `on` where this person is on it already. */ onOpen: (boardId: string, on: boolean) => void; onExit: () => void }): React.JSX.Element {
  const { client, user } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const held = useAccountHeld();
  const foot = useBarRoom(spacing.md);
  const paper = useLastPaper();
  const [read, setRead] = useState<{ boards: JointCard[]; canStart: boolean; friends: JointFriend[] } | null>(null);
  const [failed, setFailed] = useState<ApiError | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    const [boards, friends] = await Promise.all([listBoards(client), friendsToAsk(client)]);
    if (!boards.ok) return setFailed(boards.error);
    if (!friends.ok) return setFailed(friends.error);
    setFailed(null);
    setRead({ ...boards.data, friends: friends.data.people });
  }, [client]);
  useFocusEffect(
    useCallback(() => {
      if (!held) void load();
    }, [held, load]),
  );

  const start = async (): Promise<void> => {
    setBusy(true);
    setProblem(null);
    const res = await startBoard(client, picked, paper ?? undefined);
    setBusy(false);
    if (res.ok) return onOpen(res.data.id, true);
    setProblem(res.error.code === 'JOINT_CANT_ASK' ? t('joint.friend.notAll') : describePostError(res.error, t));
  };

  const why = new Map((read?.friends ?? []).flatMap(({ id, no }) => (no ? [[id, t(CANNOT[no])] as const] : [])));
  const boards = read?.boards ?? [];
  const going = (board: JointCard): React.JSX.Element => <Going key={board.id} board={board} me={user?.id ?? ''} onOpen={() => onOpen(board.id, !board.asked)} />;
  const heading = (text: string): React.JSX.Element => (
    <Text style={[styles.heading, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
      {text}
    </Text>
  );
  return (
    <GradientBackground>
      <ScreenHeader title={t('joint.title')} leading="close" onBack={onExit} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" testID="joint-start">
        {held ? (
          <HeldNotice />
        ) : (
          <AsyncBoundary loading={!read && !failed} error={read ? null : failed} onRetry={() => void load()}>
            <Text style={[styles.text, dir.text, { color: colors.textSecondary }]}>{t('joint.start.note')}</Text>
            {boards.filter((board) => board.asked).map(going)}
            {boards.some((board) => !board.asked) ? heading(t('joint.start.open')) : null}
            {boards.filter((board) => !board.asked).map(going)}
            {read && !read.canStart ? (
              <Text style={[styles.text, dir.text, { color: colors.textSecondary }]} testID="joint-start-full">
                {t('joint.start.full', { max: formatNumber(JOINT_OPEN_MAX, locale) })}
              </Text>
            ) : (
              <>
                {heading(t('joint.start.who'))}
                <FriendPicker
                  friends={read?.friends.map(asFriend) ?? null}
                  recentIds={[]}
                  picked={picked}
                  onToggle={(id) => {
                    setProblem(null);
                    setPicked((list) => togglePick(list, id, false, JOINT_PEOPLE_MAX - 1));
                  }}
                  limit={JOINT_PEOPLE_MAX - 1}
                  cannot={(friend) => why.get(friend.userId) ?? null}
                />
              </>
            )}
          </AsyncBoundary>
        )}
      </ScrollView>
      {held || !read?.canStart ? null : (
        <View style={[styles.foot, { paddingBottom: foot.bottom }]}>
          {problem ? (
            <Text style={[styles.text, dir.text, { color: colors.danger }]} accessibilityLiveRegion="polite" testID="joint-start-problem">
              {problem}
            </Text>
          ) : null}
          <ClayButton
            label={t('practice.hub.start')}
            tone="primary"
            size="large"
            busy={busy}
            disabled={picked.length === 0}
            whyDisabled={t('press.why.friendFirst')}
            onPress={() => void start()}
            testID="joint-start-go"
          />
        </View>
      )}
    </GradientBackground>
  );
}

/** One that is not finished, or that this person is asked to. */
function Going({ board, me, onOpen }: { board: JointCard; me: string; onOpen: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const others = board.people.filter((person) => person.id !== me);
  const starter = board.people.find((person) => person.id === board.starter);
  const names = others.map(shownName).join(', ');
  const title = board.asked ? t('joint.ask.title', { name: starter ? shownName(starter) : '' }) : names;
  return (
    <PressableScale onPress={onOpen} accessibilityRole="button" accessibilityLabel={title} style={[styles.going, { flexDirection: dir.row, backgroundColor: colors.glassFill }]} testID={`joint-open-${board.id}`}>
      <BoardFaces people={others} size={FACE} ground={colors.surface} />
      <Text style={[styles.names, dir.text, { color: colors.textPrimary }]} numberOfLines={3}>
        {title}
      </Text>
      <Icon name={dir.rtl ? 'chevron-left' : 'chevron-right'} size={20} color={colors.textSecondary} />
    </PressableScale>
  );
}
const FACE = 48;

const styles = StyleSheet.create({
  body: { paddingHorizontal: layout.gutter, paddingBottom: spacing.lg, gap: spacing.ms },
  heading: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, marginTop: spacing.sm },
  text: { fontSize: typography.sizes.text, lineHeight: 23 },
  going: { alignItems: 'center', gap: spacing.ms, padding: spacing.ms, borderRadius: radii.lg },
  names: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 22 },
  foot: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: spacing.sm },
});
