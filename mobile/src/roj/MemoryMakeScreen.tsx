import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { dateText, ROJ_H, ROJ_MEMORY_ITEMS_MAX, ROJ_MEMORY_TITLE_MAX, ROJ_W, type RojItem, type RojKept, type RojMemoryOpen } from '@kurda/shared';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useCelebrationHold } from '../badges/celebrationGate';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { ScreenHeader } from '../navigation/ScreenHeader';
import type { RootNavigation } from '../navigation/rootStack';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { useDirection } from '../reports/direction';
import { EmptyState } from '../theme/EmptyState';
import { FlatList } from '../theme/Scroll';
import { ClayButton, GradientBackground } from '../theme/glass';
import { Loading } from '../theme/Loading';
import { ON_MEDIA } from '../theme/MediaGlass';
import { heldDim } from '../theme/MotionParts';
import { PageFoot } from '../theme/PageFoot';
import { usePageWidth } from '../theme/pageWidth';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { changeMemory, newMemory } from './memories';
import { rojLabel } from './RojCard';
import { RojStill } from './RojPicture';
import { MemoryNameSheet } from './RojSheets';

/**
 * Choosing which of your days become a memory: everything you shared in the last 30 days, newest first. They play in
 * the order they are tapped, and the first is the cover. With `memoryId` that memory's own days are chosen already, the
 * older ones after the last 30 days, and a tap adds one or takes one out.
 */

const COLUMNS = 3;
const GAP = spacing.xs;

export function MemoryMakeScreen({ memoryId, onExit }: { memoryId?: string; onExit: () => void }): React.JSX.Element {
  // A badge waits until this is done: its page would cover what is being made.
  useCelebrationHold(true);
  const { client } = useAuth();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const { colors } = useTheme();
  const navigation = useNavigation<RootNavigation>();
  const bottom = useScreenBottomInset(spacing.md);
  const tile = Math.floor((usePageWidth() - layout.gutter * 2 - GAP * (COLUMNS - 1)) / COLUMNS);

  const [days, setDays] = useState<RojItem[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  /** The memory being changed, as it was opened. */
  const [was, setWas] = useState<RojMemoryOpen | null>(null);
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
      if (memory?.ok) {
        setWas(memory.data);
        setChosen(memory.data.items);
      }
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
    setDays((had) => [...(had ?? []), ...res.data.items]);
    setNext(res.data.next);
  };

  // The memory's older days wait until the last of the 30 days is read, so none of these moves those already looked at.
  const shown = useMemo(() => {
    const recent = days ?? [];
    if (!was || next !== null) return recent;
    const known = new Set(recent.map((d) => d.id));
    return [...recent, ...was.items.filter((d) => !known.has(d.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))];
  }, [days, was, next]);
  // Soranî has no short names for the months, and a whole one is wider than a picture.
  const dayOf = useCallback((item: RojItem) => dateText(item.createdAt, locale, { day: 'numeric', month: locale === 'ckb' ? 'numeric' : 'short' }), [locale]);

  const toggle = (item: RojItem): void => {
    setFailed(null);
    const has = chosen.some((c) => c.id === item.id);
    if (!has && chosen.length >= ROJ_MEMORY_ITEMS_MAX) {
      setFailed(t('roj.make.full'));
      return;
    }
    haptic('select');
    setChosen(has ? chosen.filter((c) => c.id !== item.id) : [...chosen, item]);
  };
  const ids = chosen.map((c) => c.id);
  const changed = !was || ids.join() !== was.items.map((i) => i.id).join();
  const add = async (): Promise<void> => {
    if (!memoryId) return setNaming(true);
    if (busy) return;
    setBusy(true);
    const res = await changeMemory(client, memoryId, { items: ids });
    setBusy(false);
    if (!res.ok) return setFailed(describeError(res.error, t));
    haptic('correct');
    onExit();
  };

  return (
    <GradientBackground>
      <ScreenHeader title={memoryId ? (was?.memory.title ?? '') : t('memories.new')} onBack={onExit} />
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
          ListEmptyComponent={<EmptyState scene="ladybird" title={t('memories.none')} body={t('memories.noDays')} action={{ label: t('roj.share'), onPress: () => navigation.navigate('RojMake') }} />}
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
                accessibilityLabel={rojLabel(t, item, day)}
                testID={`day-${item.id}`}
                style={({ pressed }) => [styles.tile, { width: tile, height: Math.round((tile * ROJ_H) / ROJ_W) }, pressed && heldDim]}
              >
                <RojStill item={item} width={tile} />
                {/* The date once a day, on its newest picture. */}
                {!before || dayOf(before) !== day ? (
                  <View style={[styles.date, dir.rtl ? styles.right : styles.left]} pointerEvents="none">
                    <Text style={styles.dateText} numberOfLines={1}>
                      {day}
                    </Text>
                  </View>
                ) : null}
                {place >= 0 ? <View style={[StyleSheet.absoluteFill, styles.ring, { borderColor: colors.accent }]} pointerEvents="none" /> : null}
                <View
                  style={[styles.mark, dir.rtl ? styles.left : styles.right, place >= 0 ? { backgroundColor: colors.accent, borderColor: colors.accent } : styles.empty]}
                  pointerEvents="none"
                >
                  {place >= 0 ? (
                    <Text style={[styles.number, { color: colors.textOnAccent }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                      {formatNumber(place + 1, locale)}
                    </Text>
                  ) : null}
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
      {chosen.length > 0 && changed ? (
        <View style={[styles.foot, { paddingBottom: bottom }]}>
          <ClayButton label={t(memoryId ? 'composer.save' : 'memories.keep')} icon="check" tone="primary" size="large" busy={busy} onPress={() => void add()} testID="memory-keep" />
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
