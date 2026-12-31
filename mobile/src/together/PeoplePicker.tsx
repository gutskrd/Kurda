/**
 * Choosing who to learn with, in a sheet, as on the website (web/src/together/PeoplePicker.tsx): the learner's family
 * first, then their friends. The list is read only while the sheet is open.
 */
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CIRCLE_MAX, CIRCLES_EACH, type TogetherFriend } from '@kurda/shared';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Skeleton } from '../theme/Skeleton';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { EmptyState } from '../theme/EmptyState';
import { AskWhenBack } from '../net/backOnline';

/** A face in a row of the list. */
const FACE = 36;
/** The tick's box at a row's end. */
const BOX = 24;

/**
 * Someone already in as many circles as anyone may be, or already in this circle, is shown but cannot be picked, so the
 * list never hides a familiar face. `room` is how many more people fit; `inCircle` names those already there when asking
 * into an existing circle. A refusal (`failed`) is said here too, since the sheet covers the screen's own line.
 */
export function PeoplePicker({
  open,
  asking,
  room,
  inCircle,
  busy,
  failed,
  onClose,
  onPick,
  onFindFriends,
}: {
  open: boolean;
  /** asking into an existing circle rather than starting one */
  asking: boolean;
  room: number;
  inCircle: ReadonlySet<string>;
  busy: boolean;
  failed: string | null;
  onClose: () => void;
  onPick: (ids: string[]) => void;
  onFindFriends: () => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [people, setPeople] = useState<TogetherFriend[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);

  // Read afresh each time the sheet opens, since friends and their circles change between visits.
  useEffect(() => {
    if (!open) return;
    let live = true;
    setPicked([]);
    setError(null);
    void client.get<{ people: TogetherFriend[] }>('/me/together/people').then((res) => {
      if (!live) return;
      if (res.ok) setPeople(Array.isArray(res.data.people) ? res.data.people : []);
      else setError(res.error);
    });
    return () => {
      live = false;
    };
  }, [client, open, attempt]);

  const toggle = (id: string): void =>
    setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : now.length < room ? [...now, id] : now));
  const list = people ?? [];
  const both: Array<{ key: string; title: TranslationKey; list: TogetherFriend[] }> = [
    { key: 'family', title: 'together.pick.family', list: list.filter((p) => p.family) },
    { key: 'friends', title: 'together.pick.friends', list: list.filter((p) => !p.family) },
  ];
  const groups = both.filter((g) => g.list.length > 0);
  const title = asking ? t('together.pick.askTitle') : t('together.pick.title');

  return (
    <BottomSheet visible={open} onClose={onClose} dismissible={!busy} title={title} icon="people" contentStyle={styles.edge} testID="together-picker">
      <SheetScrollView contentContainerStyle={styles.body}>
        {people === null && !error ? (
          <View style={styles.rows} accessibilityLabel={t('common.loading')} testID="together-picker-loading">
            {[0, 1, 2].map((i) => (
              <View key={i} style={[styles.row, { flexDirection: dir.row }]}>
                <Skeleton width={FACE} height={FACE} radius={radii.pill} />
                <Skeleton width={i === 1 ? '40%' : '55%'} height={14} radius={radii.xs} />
              </View>
            ))}
          </View>
        ) : null}
        {error && people === null ? (
          <View style={styles.rows}>
            <AskWhenBack ask={() => setAttempt((n) => n + 1)} />
            <Text style={[styles.note, dir.text, { color: colors.textSecondary }]} accessibilityRole="alert">
              {describeError(error, t)}
            </Text>
            <ClayButton label={t('common.retry')} variant="outline" onPress={() => setAttempt((n) => n + 1)} />
          </View>
        ) : null}
        {people !== null && list.length === 0 ? (
          <EmptyState
            scene="hare"
            title={t('follow.none.friends')}
            body={t('together.pick.none')}
            action={{ label: t('together.empty.findFriends'), onPress: onFindFriends }}
            part
            testID="together-picker-none"
          />
        ) : null}
        {groups.map((g) => (
          <View key={g.key} style={styles.rows} testID={`together-pick-${g.key}`}>
            <Text style={[styles.group, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
              {t(g.title)}
            </Text>
            {g.list.map((p) => {
              const there = inCircle.has(p.id);
              const chosen = picked.includes(p.id);
              const disabled = there || p.full || (!chosen && picked.length >= room);
              const reason = there ? t('together.pick.inCircle') : p.full ? t('together.pick.full', { max: CIRCLES_EACH }) : null;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => toggle(p.id)}
                  disabled={disabled}
                  accessibilityRole="checkbox"
                  // Aria-* as well as the state object: react-native-web reads only these.
                  accessibilityState={{ checked: chosen, disabled }}
                  aria-checked={chosen}
                  aria-disabled={disabled}
                  accessibilityLabel={reason ? `${p.name}, ${reason}` : p.name}
                  style={({ pressed }) => [
                    styles.row,
                    styles.pick,
                    {
                      flexDirection: dir.row,
                      backgroundColor: chosen ? colors.accentSoft : 'transparent',
                      borderColor: chosen ? colors.accent : 'transparent',
                      opacity: disabled ? 0.55 : pressed ? pressedDim : 1,
                    },
                  ]}
                  testID={`together-pick-${p.id}`}
                >
                  <Avatar name={p.name} size={FACE} photoUrl={p.avatarUrl} />
                  <View style={styles.who}>
                    <Text style={[styles.name, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
                      {p.name}
                    </Text>
                    {reason ? <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{reason}</Text> : null}
                  </View>
                  <View
                    style={[styles.box, { borderColor: chosen ? colors.accent : colors.textSecondary, backgroundColor: chosen ? colors.accent : 'transparent' }]}
                  >
                    {chosen ? <Icon name="check" size={14} color={colors.textOnAccent} weight="bold" /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </SheetScrollView>
      {list.length > 0 ? (
        <View style={styles.foot}>
          <Text style={[styles.note, dir.text, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
            {t('together.pick.count', { count: picked.length, max: Math.min(room, CIRCLE_MAX - 1) })}
          </Text>
          {failed ? (
            <Text style={[styles.note, dir.text, { color: colors.danger }]} accessibilityRole="alert" testID="together-picker-failed">
              {failed}
            </Text>
          ) : null}
          <ClayButton
            label={asking ? t('together.pick.ask') : t('together.pick.go')}
            tone="primary"
            size="large"
            busy={busy}
            disabled={picked.length === 0}
            whyDisabled={t('press.why.friendFirst')}
            onPress={() => onPick(picked)}
            testID="together-picker-go"
          />
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // The list lays out its own gutters and scrolls under the sheet's header, with the count and the button kept below it.
  edge: { paddingHorizontal: 0, gap: 0 },
  body: { paddingHorizontal: layout.gutter, paddingBottom: spacing.md, gap: spacing.md },
  foot: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: spacing.sm },
  rows: { gap: spacing.xs },
  group: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  row: { alignItems: 'center', gap: spacing.ms, minHeight: 52 },
  // The edge shows only while picked, and is transparent otherwise, so a row never moves when ticked.
  pick: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radii.md, borderWidth: 1 },
  who: { flex: 1, gap: 2 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  note: { fontSize: typography.sizes.text },
  box: { width: BOX, height: BOX, borderRadius: radii.xs, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
