import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { FlatList, StyleSheet, View } from 'react-native';
import { dateText, ROJ_H, ROJ_MEMORY_ITEMS_MAX, ROJ_MEMORY_TITLE_MAX, ROJ_W, type RojItem, type RojKept, type RojMemoryOpen } from '@kurda/shared';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { ScreenHeader } from '../navigation/ScreenHeader';
import type { RootNavigation } from '../navigation/rootStack';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { useDirection } from '../reports/direction';
import { EmptyState } from '../theme/EmptyState';
import { ClayButton, GradientBackground } from '../theme/glass';
import { Loading } from '../theme/Loading';
import { ON_MEDIA } from '../theme/MediaGlass';
import { heldDim } from '../theme/MotionParts';
import { PageFoot } from '../theme/PageFoot';
import { usePageWidth } from '../theme/pageWidth';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { changeMemory, newMemory } from './memories';
import { RojStill } from './RojPicture';
import { MemoryNameSheet } from './RojSheets';

/**
 * Choosing which of your days become a memory: everything you shared in the last 30 days, newest first. They play in
 * the order they are tapped, and the first is the cover. With `memoryId` they join that memory instead, and the days
 * already in it are left out.
 */

const COLUMNS = 3;
const GAP = spacing.xs;

export function MemoryMakeScreen({ memoryId, onExit }: { memoryId?: string; onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const { colors } = useTheme();
  const navigation = useNavigation<RootNavigation>();
  const bottom = useScreenBottomInset(spacing.md);
  const tile = Math.floor((usePageWidth() - layout.gutter * 2 - GAP * (COLUMNS - 1)) / COLUMNS);

  const [days, setDays] = useState<RojItem[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [already, setAlready] = useState<readonly string[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [foot, setFoot] = useState<'more' | 'loading' | 'failed'>('more');
  const [chosen, setChosen] = useState<readonly RojItem[]>([]);
  const [naming, setNaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let live = true;
    void Promise.all([client.get<RojKept>('/roj/kept'), memoryId ? client.get<RojMemoryOpen>(`/roj/memories/${memoryId}`) : null]).then(([kept, memory]) => {
      if (!live) return;
      const wrong = !kept.ok ? kept.error : memory && !memory.ok ? memory.error : null;
      setError(wrong);
      if (wrong || !kept.ok) return;
      setAlready(memory?.ok ? memory.data.items.map((i) => i.id) : []);
      setDays(kept.data.items);
      setNext(kept.data.next);
    });
    return () => {
      live = false;
    };
  }, [client, memoryId, tries]);

  const loadMore = async (again = false): Promise<void> => {
    if (!next || foot === 'loading' || (foot === 'failed' && !again)) return;
    setFoot('loading');
    const res = await client.get<RojKept>(`/roj/kept?before=${encodeURIComponent(next)}`);
    setFoot(res.ok ? 'more' : 'failed');
    if (!res.ok) return;
    setDays((was) => [...(was ?? []), ...res.data.items]);
    setNext(res.data.next);
  };

  const shown = useMemo(() => (days ?? []).filter((d) => !already.includes(d.id)), [days, already]);
  const dayOf = useCallback((item: RojItem) => dateText(item.createdAt, locale, { day: 'numeric', month: 'short' }), [locale]);
  const room = ROJ_MEMORY_ITEMS_MAX - already.length;

  const toggle = (item: RojItem): void => {
    setFailed(null);
    const has = chosen.some((c) => c.id === item.id);
    if (!has && chosen.length >= room) {
      setFailed(t('roj.make.full'));
      return;
    }
    haptic('select');
    setChosen(has ? chosen.filter((c) => c.id !== item.id) : [...chosen, item]);
  };
  const ids = chosen.map((c) => c.id);
  const add = async (): Promise<void> => {
    if (!memoryId) return setNaming(true);
    if (busy) return;
    setBusy(true);
    const res = await changeMemory(client, memoryId, { items: [...already, ...ids] });
    setBusy(false);
    if (!res.ok) return setFailed(describeError(res.error, t));
    haptic('correct');
    onExit();
  };

  return (
    <GradientBackground>
      <ScreenHeader title={t(memoryId ? 'roj.add' : 'memories.new')} onBack={onExit} />
      <AsyncBoundary
        loading={days === null}
        error={days === null ? error : null}
        onRetry={() => {
          setError(null);
          setTries((n) => n + 1);
        }}
        skeleton={<Loading style={styles.waiting} />}
      >
        <FlatList
          data={shown}
          numColumns={COLUMNS}
          keyExtractor={(d) => d.id}
          extraData={chosen}
          columnWrapperStyle={{ flexDirection: dir.row, gap: GAP }}
          contentContainerStyle={[styles.list, { paddingBottom: bottom }]}
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.5}
          ListHeaderComponent={shown.length > 0 ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('memories.choose')}</Text> : null}
          ListEmptyComponent={<EmptyState title={t('memories.noDays')} action={{ label: t('roj.share'), onPress: () => navigation.navigate('RojMake') }} />}
          ListFooterComponent={<PageFoot state={foot} onRetry={() => void loadMore(true)} />}
          renderItem={({ item, index }) => {
            const place = chosen.findIndex((c) => c.id === item.id);
            const before = shown[index - 1];
            const day = dayOf(item);
            return (
              <Pressable
                onPress={() => toggle(item)}
                haptic={false}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: place >= 0 }}
                accessibilityLabel={t(item.kind === 'words' ? 'roj.a11y.words' : item.kind === 'rubiru' ? 'roj.a11y.rubiru' : 'roj.a11y.photo', { name: day })}
                testID={`day-${item.id}`}
                style={({ pressed }) => [styles.tile, { width: tile, height: Math.round((tile * ROJ_H) / ROJ_W) }, pressed && heldDim]}
              >
                <RojStill item={item} width={tile} />
                {/* The date once a day, on its newest picture. */}
                {!before || dayOf(before) !== day ? (
                  <View style={[styles.date, dir.rtl ? styles.right : styles.left]} pointerEvents="none">
                    <Text style={styles.dateText}>{day}</Text>
                  </View>
                ) : null}
                {place >= 0 ? <View style={[StyleSheet.absoluteFill, styles.ring, { borderColor: colors.accent }]} pointerEvents="none" /> : null}
                <View
                  style={[styles.mark, dir.rtl ? styles.left : styles.right, place >= 0 ? { backgroundColor: colors.accent, borderColor: colors.accent } : styles.empty]}
                  pointerEvents="none"
                >
                  {place >= 0 ? <Text style={[styles.number, { color: colors.textOnAccent }]}>{formatNumber(place + 1, locale)}</Text> : null}
                </View>
              </Pressable>
            );
          }}
        />
      </AsyncBoundary>
      {failed ? (
        <Text style={[styles.failed, { color: colors.danger }]} accessibilityLiveRegion="polite">
          {failed}
        </Text>
      ) : null}
      {chosen.length > 0 ? (
        <View style={[styles.foot, { paddingBottom: bottom }]}>
          <ClayButton label={t('memories.keep')} icon="check" tone="primary" size="large" busy={busy} onPress={() => void add()} testID="memory-keep" />
        </View>
      ) : null}
      <MemoryNameSheet
        visible={naming}
        heading={t('memories.name')}
        start={dateText(chosen[0]?.createdAt ?? new Date(), locale, { day: 'numeric', month: 'long' }).slice(0, ROJ_MEMORY_TITLE_MAX)}
        cover={chosen[0]}
        action={t('memories.keep')}
        onClose={() => setNaming(false)}
        save={async (title) => {
          const res = await newMemory(client, title, ids);
          if (!res.ok) return describeError(res.error, t);
          haptic('correct');
          setNaming(false);
          onExit();
          return null;
        }}
      />
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: layout.gutter, gap: GAP },
  line: { fontSize: typography.sizes.text, marginBottom: spacing.sm },
  tile: { borderRadius: radii.md, overflow: 'hidden' },
  left: { left: spacing.xs },
  right: { right: spacing.xs },
  date: { position: 'absolute', bottom: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radii.pill, backgroundColor: ON_MEDIA.veil },
  dateText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium, color: ON_MEDIA.ink },
  ring: { borderWidth: 4, borderRadius: radii.md },
  mark: { position: 'absolute', top: spacing.xs, minWidth: 30, height: 30, borderRadius: radii.pill, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  empty: { borderColor: ON_MEDIA.ink, backgroundColor: ON_MEDIA.veil },
  number: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  failed: { fontSize: typography.sizes.text, textAlign: 'center', paddingHorizontal: layout.gutter, paddingVertical: spacing.xs },
  foot: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm },
});
