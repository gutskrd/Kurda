import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { describeError } from '../api/errors';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { ErrorRetry, GradientBackground } from '../theme/glass';
import type { ApiError, ApiResult } from '../api/types';
import { useDirection } from '../reports/direction';
import { Avatar } from '../profile/Avatar';
import { useTheme } from '../theme/ThemeProvider';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useI18n } from '../i18n/I18nContext';
import { shownName } from './format';
import { EmptyState } from '../theme/EmptyState';
import { usePullRefresh } from '../net/usePullRefresh';
import { Loading } from '../theme/Loading';
import { heldDim } from '../theme/MotionParts';
import { useOfflineLine } from '../net/saysOffline';

export interface ListedPerson {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

/**
 * A page of settings listing people something was done to (blocked, muted, shown less of), each with the way to undo it.
 * The row goes at once, without a reload that would shuffle the rows below; a refusal puts it back in its place and says
 * why. Names are not tappable: a blocked person's profile is a 404 to you.
 */
export function PeopleToUndo<P extends ListedPerson>({
  title,
  help,
  none,
  noneBody,
  foot,
  undo,
  keyOf,
  about,
  read,
  onUndo,
  onExit,
}: {
  title: string;
  /** Said over the list. */
  help: string;
  none: string;
  noneBody: string;
  /** Said under it. */
  foot?: string;
  /** What each row's button says. */
  undo: string;
  keyOf: (person: P) => string;
  /** The line under a name. */
  about: (person: P) => string;
  read: (offset: number) => Promise<ApiResult<{ people: P[]; total: number }>>;
  /** Undoes it: `take` takes the row away and `send` is told to the server. */
  onUndo: (person: P, take: (send: () => Promise<ApiResult<unknown>>) => void) => void;
  onExit: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();

  const [list, setList] = useState<P[] | null>(null);
  // The list could not be read at all: said, with the way to ask again, rather than that it is empty.
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  useOfflineLine(error);

  const load = useCallback(
    (offset = 0) =>
      read(offset).then((res) => {
        if (!res.ok) {
          // A first page that did not come is not an empty list; a later page that did not come is said over the rows
          // already there.
          if (offset === 0) setLoadError(res.error);
          else setError(describeError(res.error, t));
          return;
        }
        const { people: page } = res.data;
        setError(null);
        setLoadError(null);
        setTotal(res.data.total);
        setList((prev) => (offset === 0 || prev === null ? page : [...prev, ...page]));
      }),
    [read, t],
  );

  useFocusEffect(
    useCallback(() => {
      void load(0);
    }, [load]),
  );
  // Pulled down, the list is read again from its first page.
  const pull = usePullRefresh(() => load(0));

  const take = (person: P, send: () => Promise<ApiResult<unknown>>): void => {
    const key = keyOf(person);
    const at = (list ?? []).findIndex((p) => keyOf(p) === key);
    setError(null);
    setList((prev) => (prev ?? []).filter((p) => keyOf(p) !== key));
    setTotal((n) => Math.max(0, n - 1));
    void send().then((res) => {
      if (res.ok) return;
      setList((prev) => (prev ?? []).some((p) => keyOf(p) === key) ? prev : [...(prev ?? []).slice(0, at), person, ...(prev ?? []).slice(at)]);
      setTotal((n) => n + 1);
      setError(describeError(res.error, t));
    });
  };

  return (
    <GradientBackground>
      <View style={styles.screen}>
        <ScreenHeader title={title} onBack={onExit} />

        {list === null && loadError ? (
          <ErrorRetry message={describeError(loadError, t)} onRetry={() => void load(0)} />
        ) : list === null ? (
          <Loading style={{ marginTop: spacing.xl }} />
        ) : (
          <ScrollView contentContainerStyle={styles.list} refreshControl={pull}>
            <Text style={[styles.help, dir.text, { color: colors.textSecondary }]}>{help}</Text>

            {error ? <Text style={[styles.error, dir.text, { color: colors.danger }]}>{error}</Text> : null}

            {list.length === 0 ? (
              <EmptyState scene="cat" title={none} body={noneBody} />
            ) : (
              <>
                {list.map((person) => (
                  <View key={keyOf(person)} style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
                    <Avatar name={shownName(person)} size={40} photoUrl={person.avatarUrl} />
                    <View style={styles.main}>
                      <Text style={[styles.name, dir.free, { color: colors.textPrimary }]}>{shownName(person)}</Text>
                      <Text style={[styles.meta, dir.text, { color: colors.textSecondary }]}>{about(person)}</Text>
                    </View>
                    <Pressable
                      onPress={() => onUndo(person, (send) => take(person, send))}
                      accessibilityRole="button"
                      // One 18pt line of words, reaching a fingertip, alone at the end of its row.
                      reach="open"
                      reachSize={{ height: 18 }}
                      style={({ pressed }) => pressed && heldDim}
                    >
                      <Text style={[styles.action, { color: colors.primary }]}>{undo}</Text>
                    </Pressable>
                  </View>
                ))}

                {list.length < total ? (
                  <Pressable onPress={() => void load(list.length)} accessibilityRole="button" style={({ pressed }) => [styles.more, pressed && heldDim]}>
                    <Text style={[styles.action, { color: colors.primary }]}>{t('common.showMoreCount', { count: total - list.length })}</Text>
                  </Pressable>
                ) : null}

                {foot ? <Text style={[styles.help, dir.text, { color: colors.textSecondary, marginTop: spacing.lg }]}>{foot}</Text> : null}
              </>
            )}
          </ScrollView>
        )}
      </View>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingHorizontal: layout.gutter, paddingVertical: spacing.lg, gap: spacing.xs },
  help: { fontSize: typography.sizes.text, marginBottom: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  main: { flex: 1 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  meta: { fontSize: typography.sizes.text },
  action: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  more: { alignItems: 'center', paddingVertical: spacing.md },
  error: { fontSize: typography.sizes.text, marginBottom: spacing.sm },
});
