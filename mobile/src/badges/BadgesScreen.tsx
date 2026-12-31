import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { FlatList } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { PressableScale } from '../theme/MotionParts';
import { dateText, SHOWCASE_SIZE, badgeColour, hasBadgeArt, nearestBadges, type BadgeView, type BadgesResponse } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useIntents } from '../api/optimistic';
import { useKept } from '../api/kept';
import type { ApiError } from '../api/types';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useLargeText } from '../a11y/useFontScale';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { usePullRefresh } from '../net/usePullRefresh';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { ClayButton, GlassCard, GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { useDirection } from '../reports/direction';
import { display, sectionLabel } from '../theme/fonts';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber, sideBySide } from '../i18n/format';
import { Note, Sheet } from '../stories/ui';
import { BadgeMedal } from '../ranks/art';
import { useFreshBadges } from './BadgeCelebrationHost';
import { NewChip } from './NewChip';
import { getBadges, setShowcase } from '../ranks/api';
import { Meter } from '../ranks/Meter';
import { badgeTint } from '../ranks/tint';
import {
  FAMILY_KEY,
  badgeLabel,
  badgeMeaning,
  badgeName,
  badgeTextKey,
  byFamily,
  nextFraction,
  progressText,
  rarityText,
  tierKeyAt,
  tierLabel,
  tierName,
  unitWord,
} from './format';
import { pressedDim } from '../theme/motion';
import { usePageWidth } from '../theme/pageWidth';
import { SheetSlot } from '../theme/SheetSlot';

/** What stands on the page from its top to its foot. */
type Part = 'showcase' | 'nearest' | ReturnType<typeof byFamily>[number] | 'legacy';
/** As many as fill a tall phone. The medals below are drawn once those stand, so the page opens at once. */
const FIRST_PARTS = 3;
const Between = (): React.JSX.Element => <View style={styles.between} />;

/**
 * Badges: every badge by family, the tier reached, progress to the next ("7 / 30 days"), secrets as "???" until
 * found (with a hint once one is), how rare each tier is once enough people use the app, and the three chosen for
 * the profile. Unearned badges are drawn quietly with what they take, and the page opens on what has been earned,
 * then the few nearest their next tier.
 */
export function BadgesScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const dir = useDirection();
  // A child has no profile to show badges on, so the showcase and its choosing are left out.
  const { client, isChild } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const width = usePageWidth();
  const [data, setData] = useKept<BadgesResponse | null>('badges', null);
  const [error, setError] = useState<ApiError | null>(null);
  const [open, setOpen] = useState<BadgeView | null>(null);
  const [picking, setPicking] = useState(false);
  // Earned since the app opened: marked "New" on their tiles.
  const fresh = useFreshBadges();

  const load = useCallback(() => {
    return getBadges(client).then((res) => {
      if (res.ok) {
        setData(res.data);
        setError(null);
      } else setError(res.error);
    });
  }, [client, setData]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  // Pulled down, the badges are read again.
  const pull = usePullRefresh(load);

  // The three on show change at once, from the sheet or the picker; a refusal puts them back and says why.
  const showcasing = useIntents<'showcase', string[], { showcase: string[] }>(
    async (_key, keys) => {
      const res = await setShowcase(client, keys);
      if (res.ok) setData((d) => d && { ...d, showcase: res.data.showcase });
      return res;
    },
    { answered: (answer) => answer.showcase, same: (a, b) => a.length === b.length && a.every((k, i) => k === b[i]) },
  );
  const shown = data && { ...data, showcase: showcasing.shown('showcase', data.showcase) };
  const choose = (keys: string[]): void => {
    if (data) showcasing.want('showcase', keys, data.showcase);
  };

  const columns = width >= 600 ? 5 : width >= 360 ? 3 : 2;
  const tile = Math.floor((Math.min(width, 720) - layout.gutter * 2 - spacing.sm * (columns - 1)) / columns);
  const nearest = data ? nearestBadges(data.badges) : [];
  const parts: Part[] = data
    ? [...(isChild ? [] : ['showcase' as const]), ...(nearest.length > 0 ? ['nearest' as const] : []), ...byFamily(data.badges), ...(data.legacy.length > 0 ? ['legacy' as const] : [])]
    : [];

  const medals = (badges: readonly BadgeView[]): React.JSX.Element => (
    <View style={[styles.grid, { flexDirection: dir.row }]}>
      {badges.map((b) => (
        <BadgeTile key={b.key} badge={b} width={tile} fresh={fresh.has(b.key)} onPress={() => setOpen(b)} />
      ))}
    </View>
  );
  const draw = (part: Part, all: BadgesResponse): React.JSX.Element => {
    if (part === 'showcase') return <Showcase data={shown ?? all} onPick={() => setPicking(true)} onOpen={setOpen} />;
    if (part === 'nearest' || part === 'legacy') {
      return (
        <View style={styles.family}>
          <Text style={[sectionLabel, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
            {t(part === 'nearest' ? 'badges.nearest' : 'badges.legacy')}
          </Text>
          {part === 'nearest'
            ? medals(nearest)
            : all.legacy.map((l) => (
                <View key={l.key} style={[styles.legacy, { flexDirection: dir.row }, { backgroundColor: colors.controlTrack }]}>
                  <Icon name="trophy" size={20} color={colors.gold} grows />
                  <Text style={[styles.legacyText, dir.text, { color: colors.textPrimary }]}>{t('badges.legacy.tournamentWin')}</Text>
                </View>
              ))}
        </View>
      );
    }
    return (
      <View style={styles.family}>
        <View style={[styles.familyHead, { flexDirection: dir.row }]}>
          <Text style={[sectionLabel, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
            {t(FAMILY_KEY[part.family])}
          </Text>
          <Text style={[styles.familyCount, { color: colors.textSecondary }]}>
            {t('badges.familyCount', {
              earned: formatNumber(part.badges.filter((b) => b.tier > 0).length, locale),
              total: formatNumber(part.badges.length, locale),
            })}
          </Text>
        </View>
        {part.family === 'events' ? <MonthlyChallenge month={all.monthlyChallenge} /> : null}
        {medals(part.badges)}
      </View>
    );
  };

  return (
    <GradientBackground>
      <ScreenHeader title={t('badges.title')} onBack={onExit} browse />
      <AsyncBoundary loading={!data && !error} error={!data ? error : null} onRetry={load} skeleton={<BadgesSkeleton columns={columns} tile={tile} />}>
        {() =>
          data ? (
            <FlatList
              data={parts}
              keyExtractor={(part) => (typeof part === 'string' ? part : part.family)}
              renderItem={({ item }) => draw(item, data)}
              ItemSeparatorComponent={Between}
              contentContainerStyle={styles.content}
              showsVerticalScrollIndicator={false}
              refreshControl={pull}
              initialNumToRender={FIRST_PARTS}
              maxToRenderPerBatch={1}
              windowSize={5}
              testID="badges-list"
            />
          ) : null
        }
      </AsyncBoundary>
      <SheetSlot>
        {open && shown ? <BadgeSheet badge={open} showcase={shown.showcase} onClose={() => setOpen(null)} onShowcase={isChild ? undefined : choose} /> : null}
      </SheetSlot>
      {picking && shown && !isChild ? <ShowcasePicker data={shown} onClose={() => setPicking(false)} onSaved={choose} /> : null}
    </GradientBackground>
  );
}

/** A showcase place at its widest, the medal in it, and the round mark of an empty one. */
const SLOT = 96;
const SLOT_MEDAL = 84;
const SLOT_EMPTY = 72;

/** The showcase's places once their row is measured: each a third of it up to `SLOT`, medal and ring sized to fit. */
function useShowcaseSlots(): { slot: number; medal: number; empty: number; onLayout: (e: LayoutChangeEvent) => void } {
  const [row, setRow] = useState(0);
  const slot = row > 0 ? Math.min(SLOT, Math.floor(row / SHOWCASE_SIZE)) : SLOT;
  return {
    slot,
    medal: Math.min(SLOT_MEDAL, slot - spacing.sm),
    empty: Math.min(SLOT_EMPTY, slot - spacing.sm * 2),
    onLayout: (e) => setRow(e.nativeEvent.layout.width),
  };
}

/** The three showcase badges in order, and the way to choose them, sized so three fit any phone. */
function Showcase({ data, onPick, onOpen }: { data: BadgesResponse; onPick: () => void; onOpen: (b: BadgeView) => void }): React.JSX.Element {
  const dir = useDirection();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const { slot, medal, empty, onLayout } = useShowcaseSlots();
  const large = useLargeText();
  const earned = data.badges.filter((b) => b.tier > 0).length;
  const chosen = data.showcase.map((k) => data.badges.find((b) => b.key === k)).filter((b): b is BadgeView => !!b);
  return (
    <GlassCard>
      <View style={[styles.showHead, { flexDirection: dir.row }]}>
        {/* In large letters the words take the row and the button stands under them. */}
        <View style={[styles.flex, large && styles.wholeRow]}>
          <Text style={[sectionLabel, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
            {t('badges.showcase')}
          </Text>
          <Text style={[styles.summary, dir.text, { color: colors.textPrimary }]}>
            {t('badges.earnedCount', { count: formatNumber(earned, locale), total: formatNumber(data.badges.length, locale) })}
          </Text>
        </View>
        <ClayButton label={t('badges.showcaseChoose')} variant="outline" onPress={onPick} disabled={earned === 0} />
      </View>
      <View style={[styles.slots, { flexDirection: dir.row }]} onLayout={onLayout}>
        {Array.from({ length: SHOWCASE_SIZE }, (_, i) => {
          const b = chosen[i];
          if (!b) {
            return (
              <Pressable
                key={i}
                onPress={onPick}
                disabled={earned === 0}
                accessibilityRole="button"
                accessibilityLabel={t('badges.showcaseEmpty')}
                style={({ pressed }) => [styles.slot, { width: slot, opacity: pressed ? pressedDim : 1 }]}
              >
                <View style={[styles.emptySlot, { width: empty, height: empty, backgroundColor: colors.controlTrack }]}>
                  <Icon name="plus" size={20} color={colors.textSecondary} />
                </View>
              </Pressable>
            );
          }
          return (
            <PressableScale key={b.key} onPress={() => onOpen(b)} accessibilityRole="button" accessibilityLabel={badgeLabel(t, b)} style={[styles.slot, { width: slot }]}>
              <BadgeMedal badgeKey={b.key} tier={b.tier} tierCount={b.tierCount} size={medal} label={badgeLabel(t, b)} shine="loop" />
              <Text style={[styles.slotName, { color: colors.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                {badgeName(t, b.key)}
              </Text>
            </PressableScale>
          );
        })}
      </View>
      {earned === 0 ? <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{t('badges.showcaseNone')}</Text> : null}
    </GlassCard>
  );
}

function MonthlyChallenge({ month }: { month: BadgesResponse['monthlyChallenge'] }): React.JSX.Element {
  const dir = useDirection();
  const { colors, scheme } = useTheme();
  const { t, locale } = useI18n();
  const done = month.days >= month.goal;
  return (
    <View style={[styles.month, { backgroundColor: colors.controlTrack }]}>
      <View style={[styles.monthHead, { flexDirection: dir.row }]}>
        <Icon name="calendar" size={16} color={colors.textSecondary} grows />
        <Text style={[styles.monthText, dir.text, { color: colors.textPrimary }]}>
          {t('badges.monthly', { days: formatNumber(Math.min(month.days, month.goal), locale), goal: formatNumber(month.goal, locale) })}
        </Text>
        {/* The month's challenge met is something earned, so it is in the earned gold. */}
        {done ? <Icon name="seal-check" size={16} color={colors.goldText} /> : null}
      </View>
      <Meter fraction={month.goal > 0 ? month.days / month.goal : 0} tint={badgeTint(3, scheme)} height={6} />
    </View>
  );
}

/**
 * The loading placeholder, in the screen's own styles: the showcase as a new learner sees it, with three empty places
 * and the hint, then families of medals in the real columns, more than a tall phone shows.
 */
function BadgesSkeleton({ columns, tile }: { columns: number; tile: number }): React.JSX.Element {
  const dir = useDirection();
  const { t } = useI18n();
  const showcase = useShowcaseSlots();
  const medal = tileMedal(tile);
  const face = Math.round(medal * MEDAL_FACE);
  return (
    <View style={styles.content} accessibilityLabel={t('common.loading')}>
      <GlassCard>
        <View style={[styles.showHead, { flexDirection: dir.row }]}>
          <View style={styles.flex}>
            <SkeletonText size={typography.sizes.text} width={96} />
            <SkeletonText size={typography.sizes.text} lineHeight={SUMMARY_LINE} width="52%" />
          </View>
          <Skeleton width={96} height={MIN_TOUCH_TARGET} radius={radii.pill} />
        </View>
        <View style={[styles.slots, { flexDirection: dir.row }]} onLayout={showcase.onLayout}>
          {Array.from({ length: SHOWCASE_SIZE }, (_, i) => (
            <View key={i} style={[styles.slot, { width: showcase.slot }]}>
              <Skeleton width={showcase.empty} height={showcase.empty} radius={radii.pill} style={styles.emptySlot} />
            </View>
          ))}
        </View>
        <View style={styles.hintLines}>
          <SkeletonText size={typography.sizes.text} lineHeight={styles.hint.lineHeight} width="94%" />
          <SkeletonText size={typography.sizes.text} lineHeight={styles.hint.lineHeight} width="58%" />
        </View>
      </GlassCard>
      {Array.from({ length: FAMILIES_SHOWN }, (_, f) => (
        <View key={f} style={styles.family}>
          <View style={[styles.familyHead, { flexDirection: dir.row }]}>
            <SkeletonText size={typography.sizes.text} width={88} />
            <SkeletonText size={typography.sizes.text} width={40} />
          </View>
          <View style={[styles.grid, { flexDirection: dir.row }]}>
            {Array.from({ length: columns * 2 }, (_, i) => (
              <View key={i} style={[styles.tile, { width: tile }]}>
                <View style={[styles.medalBox, { width: medal, height: medal }]}>
                  <Skeleton width={face} height={face} radius={radii.pill} />
                </View>
                <SkeletonText size={typography.sizes.text} width="70%" align="center" style={styles.tileNameSkeleton} />
                <Skeleton width={styles.tileMeter.width} height={TILE_METER} radius={radii.pill} style={styles.tileMeter} />
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Families in the placeholder: two rows of medals each, three to reach past the foot of a tall phone. */
const FAMILIES_SHOWN = 3;

/** A grid medal's square, as wide as its tile allows. */
const tileMedal = (tile: number): number => Math.min(76, tile - spacing.sm * 2);

/** How much of its square a medal's drawn face fills, so its placeholder is the face rather than the box. */
const MEDAL_FACE = 0.78;

/** The progress line under a grid medal. */
const TILE_METER = 4;

/** The stage a badge stands on in its sheet, and the ellipse of the sheet surface rising under it. */
const STAGE = 196;
const RISE = 150;

/** display(22) sets 1.12. */
const SUMMARY_LINE = Math.round(typography.sizes.text * typography.displayLineHeight);

/** One badge in the grid; `fresh` means earned since the app opened, shown with a "New" chip. */
function BadgeTile({ badge, width, fresh = false, onPress }: { badge: BadgeView; width: number; fresh?: boolean; onPress: () => void }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { t, locale } = useI18n();
  const label = badgeLabel(t, badge);
  const name = badge.hidden ? t('badges.secretName') : badgeName(t, badge.key);
  const tier = badge.hidden ? null : tierName(t, badge.tierKey, badge.tierCount);
  const progress = badge.hidden ? null : progressText(t, badge, (v) => formatNumber(v, locale));
  const size = tileMedal(width);
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[label, progress].filter(Boolean).join('. ')}
      style={[styles.tile, { width }]}
    >
      <View style={{ width: size, height: size }}>
        <BadgeMedal badgeKey={badge.key} tier={badge.tier} tierCount={badge.tierCount} hidden={badge.hidden} size={size} label={label} />
        {fresh && badge.tier > 0 ? <NewChip /> : null}
      </View>
      <TileName name={name} earned={badge.tier > 0} />
      {tier ? <Text style={[styles.tileTier, { color: colors.textSecondary }]}>{tier}</Text> : null}
      {!badge.hidden && badge.next !== null ? (
        <Meter fraction={nextFraction(badge)} tint={badgeTint(badge.tier + 1, scheme)} height={TILE_METER} style={styles.tileMeter} />
      ) : null}
    </PressableScale>
  );
}

/** How strongly a badge's colour tints the stage it stands on. */
const WASH = 0.18;

/**
 * A badge's colour as a wash over the sheet: its art's own (shared `badgeColour`), grey until earned, violet for
 * any undiscovered secret.
 */
function washOf(badge: BadgeView): string | null {
  if (!hasBadgeArt(badge.key)) return null;
  const hex = badgeColour(badge.key, badge.hidden ? 'secret' : badge.tier > 0 ? 'earned' : 'locked');
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${WASH})`;
}

/**
 * One badge up close in a bottom sheet: the badge on a wash of its colour over a curved surface; when it was
 * earned or how far to go; its name, meaning, rule and requirement; then each tier with its date and rarity, and
 * a close button.
 */
function BadgeSheet({
  badge,
  showcase,
  onClose,
  onShowcase,
}: {
  badge: BadgeView;
  showcase: string[];
  onClose: () => void;
  /** Left out where there is no showcase, so the sheet offers none. */
  onShowcase?: (keys: string[]) => void;
}): React.JSX.Element {
  const dir = useDirection();
  const { colors, scheme } = useTheme();
  const { t, locale } = useI18n();
  const shown = showcase.includes(badge.key);
  const full = !shown && showcase.length >= SHOWCASE_SIZE;
  const name = badge.hidden ? t('badges.secretName') : badgeName(t, badge.key);
  const meaning = badge.hidden ? null : badgeMeaning(t, badge.key);
  const wash = washOf(badge);
  // When the shown tier was earned; an unearned badge shows how far there is to go instead.
  const earned = badge.tier > 0 ? dateOf(badge.tierEarnedAt[badge.tier - 1] ?? badge.earnedAt, locale) : '';
  const num = (v: number): string => formatNumber(v, locale);
  const kicker = badge.hidden ? null : earned ? t('badges.earnedOn', { date: earned }) : badge.tier > 0 ? null : progressText(t, badge, num);

  const toggle = (): void => onShowcase?.(shown ? showcase.filter((k) => k !== badge.key) : [...showcase, badge.key]);

  return (
    <Sheet onClose={onClose} footer={<ClayButton label={t('common.done')} tone="primary" size="large" onPress={onClose} />}>
      <View style={styles.sheetHero}>
        <View style={[styles.stage, wash ? { backgroundColor: wash } : null]} testID="badge-stage">
          {/* The sheet's own surface, rising under the badge: the top of a wide ellipse. */}
          <View style={[styles.stageRise, { backgroundColor: colors.background }]} />
          <BadgeMedal
            badgeKey={badge.key}
            tier={badge.tier}
            tierCount={badge.tierCount}
            hidden={badge.hidden}
            size={152}
            label={badgeLabel(t, badge)}
            shine="once"
          />
        </View>
        {kicker ? <Text style={[styles.sheetKicker, { color: colors.textSecondary }]}>{kicker}</Text> : null}
        <Text style={[styles.sheetName, { color: colors.textPrimary }]} accessibilityRole="header">
          {name}
        </Text>
        {meaning ? <Text style={[styles.sheetMeaning, { color: colors.textSecondary }]}>{meaning}</Text> : null}
        <View style={[styles.sheetRule, { backgroundColor: colors.separator }]} />
        {badge.hidden ? (
          <Text style={[styles.sheetHow, { color: colors.textPrimary }]}>
            {badge.hintKey ? t('badges.hint', { hint: t(badgeTextKey(badge.key, 'hint')) }) : t('badges.secretBody')}
          </Text>
        ) : (
          <Text style={[styles.sheetHow, { color: colors.textPrimary }]}>{t(badgeTextKey(badge.key, 'how'))}</Text>
        )}
      </View>

      {!badge.hidden && badge.next !== null ? (
        <View style={styles.sheetProgress}>
          {/* Said once: over the name it is already said for a badge not yet earned. */}
          {badge.tier > 0 ? <Text style={[styles.sheetProgressText, dir.text, { color: colors.textPrimary }]}>{progressText(t, badge, num)}</Text> : null}
          <Meter fraction={nextFraction(badge)} tint={badgeTint(badge.tier + 1, scheme)} height={8} label={progressText(t, badge, num) ?? undefined} />
        </View>
      ) : null}
      {!badge.hidden && badge.next === null && badge.tier > 0 ? (
        <Note icon="seal-check">{badge.tierCount > 1 ? t('badges.complete') : t('badges.earnedOn', { date: dateOf(badge.earnedAt, locale) })}</Note>
      ) : null}

      {!badge.hidden && badge.tierCount > 1 ? (
        <View style={styles.ladder}>
          {badge.thresholds.map((threshold, i) => {
            const n = i + 1;
            const reached = badge.tier >= n;
            const key = tierKeyAt(n);
            const when = badge.tierEarnedAt[i];
            const rare = badge.rarity?.[i];
            return (
              <View key={n} style={[styles.rung, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
                <BadgeMedal badgeKey={badge.key} tier={reached ? n : 0} tierCount={badge.tierCount} size={40} label={`${badgeName(t, badge.key)} · ${tierLabel(t, key)}`} />
                <View style={styles.flex}>
                  <Text style={[styles.rungName, dir.text, { color: colors.textPrimary }]}>{tierLabel(t, key)}</Text>
                  <Text style={[styles.rungFact, dir.text, { color: colors.textSecondary }]}>
                    {sideBySide(
                      [
                        threshold > 0 ? `${num(threshold)} ${unitWord(t, badge.unit, threshold)}` : null,
                        reached && when ? t('badges.earnedOn', { date: dateOf(when, locale) }) : null,
                        rare !== undefined ? rarityText(t, rare, num) : null,
                      ],
                      locale,
                    )}
                  </Text>
                </View>
                {/* A tier won is earned, so it is in the earned gold. */}
                <Icon name={reached ? 'seal-check' : 'lock'} size={18} color={reached ? colors.goldText : colors.textSecondary} />
              </View>
            );
          })}
        </View>
      ) : null}

      {!badge.hidden && badge.tierCount <= 1 && badge.rarity?.[0] !== undefined ? (
        <Text style={[styles.hint, { color: colors.textSecondary }]}>{rarityText(t, badge.rarity[0]!, num)}</Text>
      ) : null}

      {onShowcase && badge.tier > 0 && !badge.hidden ? (
        <View style={styles.showcaseAction}>
          {/* The quieter of the sheet's two buttons: Done, at its foot, is the one that puts it away. */}
          <ClayButton
            label={shown ? t('badges.showcaseRemove') : t('badges.showcaseAdd')}
            icon={shown ? 'check' : 'plus'}
            tone="neutral"
            variant="outline"
            disabled={full}
            onPress={toggle}
          />
          {full ? <Text style={[styles.hint, { color: colors.textSecondary }]}>{t('badges.showcaseFull')}</Text> : null}
        </View>
      ) : null}
    </Sheet>
  );
}

/** A badge's name under its medal, three to a row: whole, on two lines where it has two words. */
function TileName({ name, earned }: { name: string; earned: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Text
      style={[styles.tileName, { color: earned ? colors.textPrimary : colors.textSecondary }]}
      numberOfLines={/\s/.test(name) ? 2 : 1}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
      maxFontSizeMultiplier={fontScaleCap.fixedBox}
    >
      {name}
    </Text>
  );
}

/** Choosing the profile's three, in order: tap to add, tap again to take out. */
function ShowcasePicker({ data, onClose, onSaved }: { data: BadgesResponse; onClose: () => void; onSaved: (keys: string[]) => void }): React.JSX.Element {
  const { t } = useI18n();
  const [keys, setKeys] = useState<string[]>(data.showcase);

  // Shown on the page at once; the page puts it back and says why if the server refuses.
  const save = (): void => {
    onSaved(keys);
    onClose();
  };

  return (
    <Sheet title={t('badges.showcaseTitle')} onClose={onClose} footer={<ClayButton label={t('badges.showcaseSave')} tone="primary" size="large" onPress={save} />}>
      <ShowcaseChoices badges={data.badges} keys={keys} onChange={setKeys} />
    </Sheet>
  );
}

/**
 * The earned badges to choose the profile's three from, in the order tapped; a fourth waits until one is taken out.
 * In the picker sheet here and in a profile's collection.
 */
export function ShowcaseChoices({ badges, keys, onChange }: { badges: readonly BadgeView[]; keys: readonly string[]; onChange: (keys: string[]) => void }): React.JSX.Element {
  const dir = useDirection();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const earned = badges.filter((b) => b.tier > 0 && !b.hidden);
  const full = keys.length >= SHOWCASE_SIZE;

  const toggle = (key: string): void => onChange(keys.includes(key) ? keys.filter((x) => x !== key) : full ? [...keys] : [...keys, key]);

  return (
    <>
      <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{t('badges.showcaseHint', { count: formatNumber(SHOWCASE_SIZE, locale) })}</Text>
      <View style={[styles.pickGrid, { flexDirection: dir.row }]}>
        {earned.map((b) => {
          const at = keys.indexOf(b.key);
          const on = at !== -1;
          return (
            <Pressable
              key={b.key}
              onPress={() => toggle(b.key)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: !on && full }}
              accessibilityLabel={badgeLabel(t, b)}
              style={({ pressed }) => [
                styles.pick,
                // A chosen badge is ringed in the ink like every selected choice, with its place number in the ink beside it.
                { backgroundColor: colors.controlTrack, borderColor: on ? colors.primary : 'transparent', opacity: pressed ? pressedDim : !on && full ? 0.5 : 1 },
              ]}
            >
              <BadgeMedal badgeKey={b.key} tier={b.tier} tierCount={b.tierCount} size={56} label={badgeLabel(t, b)} />
              <TileName name={badgeName(t, b.key)} earned />
              {on ? (
                <View style={[styles.order, dir.rtl ? styles.orderRtl : null, { backgroundColor: colors.primary }]}>
                  <Text style={[styles.orderText, { color: colors.textOnPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                    {formatNumber(at + 1, locale)}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

function dateOf(iso: string | null | undefined, locale: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : dateText(d, locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.gutter, paddingVertical: spacing.lg, paddingBottom: spacing.xxl, width: '100%', maxWidth: 720, alignSelf: 'center' },
  between: { height: spacing.lg },
  flex: { flex: 1, gap: 2 },
  wholeRow: { flexBasis: '100%' },
  showHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md },
  summary: { ...display(typography.sizes.text) },
  slots: { flexDirection: 'row', justifyContent: 'space-around', marginTop: spacing.md },
  slot: { alignItems: 'center', gap: spacing.xs, minHeight: MIN_TOUCH_TARGET },
  emptySlot: { borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', margin: 6 },
  slotName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  hint: { fontSize: typography.sizes.text, lineHeight: 23, marginTop: spacing.sm },
  hintLines: { marginTop: spacing.sm },
  family: { gap: spacing.sm },
  familyHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  familyCount: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { alignItems: 'center', gap: 2, paddingVertical: spacing.sm },
  tileName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center', marginTop: spacing.xs },
  tileTier: { fontSize: typography.sizes.text },
  tileMeter: { width: '62%', alignSelf: 'center', marginTop: 4 },
  tileNameSkeleton: { alignSelf: 'stretch', marginTop: spacing.xs },
  medalBox: { alignItems: 'center', justifyContent: 'center' },
  month: { borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  monthHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  monthText: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  legacy: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radii.md, padding: spacing.md },
  legacyText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  sheetHero: { alignItems: 'center', gap: spacing.xs + 2 },
  // The wash the badge stands on: as wide as the sheet's column, its lower edge under the surface's curve.
  stage: { alignSelf: 'stretch', height: STAGE, alignItems: 'center', justifyContent: 'flex-end', borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, overflow: 'hidden', marginBottom: spacing.xs },
  stageRise: { position: 'absolute', left: '-14%', right: '-14%', bottom: -RISE * 0.58, height: RISE, borderRadius: radii.pill },
  // Small capitals, as on a medal's label: when it was earned.
  sheetKicker: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  sheetName: { ...display(typography.sizes.title), textAlign: 'center' },
  sheetMeaning: { fontSize: typography.sizes.text, textAlign: 'center' },
  sheetRule: { width: 132, height: StyleSheet.hairlineWidth * 2, marginVertical: spacing.sm },
  sheetHow: { fontSize: typography.sizes.text, textAlign: 'center', lineHeight: 23 },
  sheetProgress: { gap: spacing.sm },
  sheetProgressText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  ladder: { gap: spacing.sm },
  rung: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radii.md, padding: spacing.sm },
  rungName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  rungFact: { fontSize: typography.sizes.text },
  showcaseAction: { gap: spacing.xs },
  pickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pick: { width: '31%', alignItems: 'center', borderRadius: radii.md, borderWidth: 1.5, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, minHeight: MIN_TOUCH_TARGET },
  order: { position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  // The place's number in the corner the row starts from, on the right in Soranî and Arabic.
  orderRtl: { right: undefined, left: 6 },
  orderText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
