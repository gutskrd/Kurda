import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { JointCard } from '@kurda/shared';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useCelebrationHold } from '../badges/celebrationGate';
import { describePostError } from '../composer/errors';
import { useI18n } from '../i18n/I18nContext';
import { useHardwareBack } from '../navigation/hardwareBack';
import { useBarRoom } from '../navigation/tabBarLayout';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { HeldNotice, useAccountHeld } from '../reports/HeldNotice';
import { useDirection } from '../reports/direction';
import { shownName } from '../social/format';
import { EmptyState } from '../theme/EmptyState';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { ReachReset } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { TileButton } from '../theme/Tile';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { joinBoard, listBoards, takeOff } from './api';
import { JointBoardPage } from './Board';
import { BoardFaces } from './BoardFaces';

/** A post being made together, opened from the list, or from being asked: then it is asked first whether to come along. */

export function JointScreen({
  boardId,
  on = false,
  onExit,
  onPosted,
}: {
  boardId: string;
  /** This person is known to be on it already. */
  on?: boolean;
  onExit: () => void;
  onPosted: (postId: string) => void;
}): React.JSX.Element {
  // A badge waits until this is done: its page would cover what is being made.
  useCelebrationHold(true);
  const { client } = useAuth();
  const held = useAccountHeld();
  const { t } = useI18n();
  const [asked, setAsked] = useState<JointCard | null>(null);
  const [known, setKnown] = useState(on);
  const [gone, setGone] = useState(false);
  const [failed, setFailed] = useState<ApiError | null>(null);
  const find = useCallback(async (): Promise<void> => {
    setFailed(null);
    const res = await listBoards(client);
    if (!res.ok) return setFailed(res.error);
    setAsked(res.data.boards.find((board) => board.id === boardId && board.asked) ?? null);
    setKnown(true);
  }, [client, boardId]);
  useEffect(() => {
    if (!on && !held) void find();
  }, [on, held, find]);

  if (known && !asked && !gone && !held) {
    return (
      <ReachReset>
        <JointBoardPage boardId={boardId} onExit={onExit} onPosted={onPosted} onGone={() => setGone(true)} />
      </ReachReset>
    );
  }
  return (
    <Shell onExit={onExit}>
      {held ? (
        <HeldNotice />
      ) : gone ? (
        <EmptyState scene="gone" title={t('joint.gone')} action={{ label: t('common.close'), onPress: onExit }} testID="joint-gone" />
      ) : asked ? (
        <Asked card={asked} onJoined={() => setAsked(null)} onExit={onExit} onGone={() => setGone(true)} />
      ) : (
        <AsyncBoundary loading={!failed} error={failed} onRetry={() => void find()}>
          {null}
        </AsyncBoundary>
      )}
    </Shell>
  );
}

function Shell({ onExit, children }: { onExit: () => void; children: React.ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const foot = useBarRoom(spacing.md);
  useHardwareBack(onExit);
  return (
    <View style={[styles.page, { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: foot.bottom }]}>
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <PressableScale onPress={onExit} accessibilityRole="button" accessibilityLabel={t('common.close')} style={styles.close} testID="joint-close">
          <Icon name="close" size={24} color={colors.textPrimary} />
        </PressableScale>
      </View>
      {children}
    </View>
  );
}

/** Being asked: who by, with whom, and yes or no. */
function Asked({ card, onJoined, onExit, onGone }: { card: JointCard; onJoined: () => void; onExit: () => void; onGone: () => void }): React.JSX.Element {
  const { client, user } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const others = card.people.filter((person) => person.id !== user?.id).sort((a, b) => Number(b.id === card.starter) - Number(a.id === card.starter));
  const starter = card.people.find((person) => person.id === card.starter);
  const answer = async (yes: boolean): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const res = yes ? await joinBoard(client, card.id) : await takeOff(client, card.id, user?.id ?? '');
    setBusy(false);
    if (res.ok) return yes ? onJoined() : onExit();
    if (res.error.code === 'JOINT_NOT_FOUND') return onGone();
    setProblem(describePostError(res.error, t));
  };
  return (
    <>
      <View style={styles.asked} testID="joint-asked">
        <BoardFaces people={others} size={132} ground={colors.background} />
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('joint.ask.title', { name: starter ? shownName(starter) : '' })}
        </Text>
        {others.length > 1 ? <Text style={[styles.names, { color: colors.textSecondary }]}>{others.map(shownName).join(', ')}</Text> : null}
        <Text style={[styles.names, { color: colors.textSecondary }]}>{t('joint.start.note')}</Text>
        {problem ? (
          <Text style={[styles.names, { color: colors.danger }]} accessibilityLiveRegion="polite">
            {problem}
          </Text>
        ) : null}
      </View>
      <View style={styles.foot}>
        <TileButton label={t('together.join')} busy={busy} onPress={() => void answer(true)} testID="joint-join" />
        <ClayButton label={t('joint.ask.no')} variant="outline" size="large" disabled={busy} onPress={() => void answer(false)} testID="joint-no" />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  head: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  close: { width: MIN_TOUCH_TARGET + 4, height: MIN_TOUCH_TARGET + 4, alignItems: 'center', justifyContent: 'center', borderRadius: radii.md },
  asked: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingHorizontal: layout.gutter },
  title: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center' },
  names: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center' },
  foot: { paddingHorizontal: layout.gutter, gap: spacing.sm },
});
