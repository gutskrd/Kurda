import { useMemo, useState, type ReactNode } from 'react';
import { Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Text } from '../theme/Text';
import { SvgXml } from 'react-native-svg';
import {
  GIFT_WALL_SHOWCASE,
  GIFT_WALL_TOP_GIVERS,
  GIVER_SEALS,
  giftWallCount,
  giftWallOrder,
  giverSealSvg,
  plusGiftSvg,
  plusSealSvg,
  type CollectionPerson,
  type GiftWallGiving,
  type GiftWallItem,
  type GiftWallPlus,
  type GiverSealLevel,
} from '@kurda/shared';
import { assetUrl } from '../api/env';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatNumber, dateTag } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { PressableScale, heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { Avatar } from './Avatar';

export interface GiftWallProps {
  /** the gifts received, in any order; the wall puts the most precious first */
  items: readonly GiftWallItem[];
  /** how many different people gave them, where the server says */
  receivedFrom?: number | null;
  /** up to three people who gave the most, as the viewer may see them */
  topGivers?: readonly CollectionPerson[] | null;
  /** the person's own giving: their seal and how many they have given to */
  giving?: GiftWallGiving | null;
  /** Hevalo+ given to them, for the ribbon at the top */
  plus?: GiftWallPlus | null;
  /** a person was chosen on the wall, to open their profile */
  onPerson?: (person: CollectionPerson) => void;
}

const GAP = spacing.sm;
const COLUMNS = 4;

/** Each count's words, and its own wording for one. */
const COUNTED = {
  gifts: ['giftWall.gifts', 'giftWall.gifts.one'],
  fromPeople: ['giftWall.fromPeople', 'giftWall.fromPeople.one'],
  givenTo: ['giftWall.givenTo', 'giftWall.givenTo.one'],
} as const satisfies Record<string, readonly [TranslationKey, TranslationKey]>;

/** What each giver's seal means, in the reader's language, under its Kurmancî name. */
const SEAL_MEANING: Readonly<Record<GiverSealLevel, TranslationKey>> = {
  1: 'giverSeal.meaning.1',
  2: 'giverSeal.meaning.2',
  3: 'giverSeal.meaning.3',
  4: 'giverSeal.meaning.4',
  5: 'giverSeal.meaning.5',
  6: 'giverSeal.meaning.6',
};

const nameOf = (p: CollectionPerson): string => p.displayName ?? p.username;

/**
 * The gifts part of a profile's collection, laid out so that being given something reads as an honour, as on the
 * website: a gold ribbon when someone gave them Hevalo+, how many gifts came from how many people, the most precious
 * three standing on a shelf and the rest beneath, who gave any one of them on a tap, the people who gave the most, and
 * their own giver's seal. It shows only what it is given, so a part the server leaves out is simply not there.
 */
export function GiftWall({ items, receivedFrom, topGivers, giving, plus, onPerson }: GiftWallProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const shelf = useMemo(() => giftWallOrder(items), [items]);
  const chosen = shelf.find((g) => g.sku === picked) ?? null;
  const total = giftWallCount(shelf);
  const rest = shelf.slice(GIFT_WALL_SHOWCASE);
  const givers = (topGivers ?? []).slice(0, GIFT_WALL_TOP_GIVERS);
  const counted = (kind: keyof typeof COUNTED, count: number, shown: string): string => (count === 1 ? t(COUNTED[kind][1]) : t(COUNTED[kind][0], { count: shown }));
  const tile = width > 0 ? Math.floor((width - GAP * (COLUMNS - 1)) / COLUMNS) : 76;
  const big = width > 0 ? Math.floor((width - GAP * (GIFT_WALL_SHOWCASE - 1)) / GIFT_WALL_SHOWCASE) : 104;
  const pick = (sku: string): void => setPicked((now) => (now === sku ? null : sku));

  return (
    <View style={styles.wall} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      {plus ? <PlusRibbon plus={plus} onPerson={onPerson} /> : null}

      {shelf.length === 0 ? (
        <Text style={[styles.text, dir.text, { color: colors.textSecondary }]}>{t('collection.noReceived')}</Text>
      ) : (
        <>
          <View style={[styles.tally, { flexDirection: dir.row }]}>
            <Text style={[styles.tallyCount, { color: colors.textPrimary }]} accessibilityLabel={counted('gifts', total, formatNumber(total, locale))}>
              {counted('gifts', total, formatCompact(total, locale))}
            </Text>
            {receivedFrom != null && receivedFrom > 0 ? (
              <Text style={[styles.text, { color: colors.textSecondary }]}>{counted('fromPeople', receivedFrom, formatNumber(receivedFrom, locale))}</Text>
            ) : null}
          </View>
          <View style={[styles.shelf, { flexDirection: dir.row, borderBottomColor: colors.separator }]}>
            {shelf.slice(0, GIFT_WALL_SHOWCASE).map((g) => (
              <GiftTile key={g.sku} gift={g} size={big} big on={g.sku === picked} onPress={() => pick(g.sku)} />
            ))}
          </View>
          {rest.length ? (
            <View style={[styles.grid, { flexDirection: dir.row }]}>
              {rest.map((g) => (
                <GiftTile key={g.sku} gift={g} size={tile} on={g.sku === picked} onPress={() => pick(g.sku)} />
              ))}
            </View>
          ) : null}
          <View accessibilityLiveRegion="polite">
            {chosen ? <GiversOf gift={chosen} onPerson={onPerson} /> : <Text style={[styles.text, dir.text, { color: colors.textSecondary }]}>{t('giftWall.pick')}</Text>}
          </View>
        </>
      )}

      {givers.length > 0 ? (
        <Card title={t('giftWall.topGivers')}>
          <View style={[styles.faces, { flexDirection: dir.row }]}>
            {givers.map((p, i) => (
              <Pressable
                key={p.id}
                onPress={() => onPerson?.(p)}
                accessibilityRole="link"
                accessibilityLabel={nameOf(p)}
                style={({ pressed }) => [styles.face, i > 0 ? (dir.rtl ? styles.faceOverlapRtl : styles.faceOverlap) : null, { borderColor: colors.surface }, pressed && heldDim]}
              >
                <Avatar name="" size={44} photoUrl={p.avatarUrl} />
              </Pressable>
            ))}
          </View>
          <Text style={[styles.text, dir.free, { color: colors.textPrimary }]}>{listOf(givers.map(nameOf), locale)}</Text>
        </Card>
      ) : null}
      {giving ? <SealCard giving={giving} givenTo={counted('givenTo', giving.givenTo, formatNumber(giving.givenTo, locale))} /> : null}
    </View>
  );
}

/** Names as the reader's language lists them ("Rojda, Azad and Berfîn"), or with commas where it cannot say. */
function listOf(names: readonly string[], locale: string): string {
  try {
    return new Intl.ListFormat(locale, { type: 'conjunction' }).format(names);
  } catch {
    return names.join(', ');
  }
}

/** A quiet card with its heading. */
function Card({ title, children }: { title: string; children: ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
      <Text style={[styles.cardHead, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** The gold ribbon: Hevalo+ for a month or a year, given by somebody, with their face where the viewer may see them. */
function PlusRibbon({ plus, onPerson }: { plus: GiftWallPlus; onPerson?: (person: CollectionPerson) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const seal = useMemo(() => plusSealSvg({ size: 32, title: 'Hevalo+' }), []);
  const from = plus.from;
  const inside = (
    <>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.gold, opacity: 0.14, borderRadius: radii.lg }]} />
      <SvgXml xml={seal} width={32} height={32} />
      <View style={styles.ribbonText}>
        <Text style={[styles.strong, dir.text, { color: colors.goldText }]}>{t(plus.term === 'year' ? 'giftWall.plus.year' : 'giftWall.plus.month')}</Text>
        <Text style={[styles.text, dir.free, { color: colors.textSecondary }]} numberOfLines={1}>
          {from ? t('gift.from', { name: nameOf(from) }) : t('gift.fromMember')}
        </Text>
      </View>
      {from ? <Avatar name="" size={32} photoUrl={from.avatarUrl} /> : null}
    </>
  );
  const box = [styles.ribbon, { flexDirection: dir.row, borderColor: colors.gold }];
  return from ? (
    <Pressable onPress={() => onPerson?.(from)} accessibilityRole="link" style={({ pressed }) => [box, pressed && heldDim]}>
      {inside}
    </Pressable>
  ) : (
    <View style={box}>{inside}</View>
  );
}

/** One gift: its picture, how many came, and on the shelf its name; Hevalo+ is drawn in its own gold. */
function GiftTile({ gift, size, big = false, on, onPress }: { gift: GiftWallItem; size: number; big?: boolean; on: boolean; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const art = Math.round(size * (big ? 0.78 : gift.count > 1 ? 0.56 : 0.66));
  const xml = useMemo(() => (gift.plus ? plusGiftSvg({ term: gift.plus, size: art, title: '' }) : null), [gift.plus, art]);
  const url = assetUrl(gift.assetUrl);
  const label = gift.count > 1 ? `${gift.name}, ${t('collection.times', { count: formatNumber(gift.count, locale) })}` : gift.name;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      style={[
        styles.tile,
        { width: size, height: big ? Math.round(size * 1.22) : size, backgroundColor: colors.controlTrack, borderColor: gift.plus ? colors.gold : on ? colors.textPrimary : 'transparent' },
        on ? styles.tileOn : null,
      ]}
    >
      {xml ? (
        <SvgXml xml={xml} width={art} height={art} />
      ) : url ? (
        <Image source={{ uri: url }} style={{ width: art, height: art, marginBottom: !big && gift.count > 1 ? spacing.ms : 0 }} resizeMode="contain" accessibilityIgnoresInvertColors />
      ) : (
        <Icon name="gift" size={28} tone="secondary" />
      )}
      {big ? (
        <Text style={[styles.strong, styles.centre, { color: gift.plus ? colors.goldText : colors.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
          {gift.name}
        </Text>
      ) : null}
      {gift.count > 1 ? (
        <View style={[styles.count, big ? styles.countTop : null, { backgroundColor: colors.background }]}>
          <Text style={[styles.strong, { color: colors.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
            {t('collection.times', { count: formatCompact(gift.count, locale) })}
          </Text>
        </View>
      ) : null}
    </PressableScale>
  );
}

/** Who gave one gift and when, newest first; one the viewer may not see is a member, with no face and no link. */
function GiversOf({ gift, onPerson }: { gift: GiftWallItem; onPerson?: (person: CollectionPerson) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const left = gift.count - gift.people.length;
  return (
    <View style={styles.people}>
      <Text style={[styles.strong, dir.free, { color: colors.textPrimary }]}>
        {gift.name}
        {gift.count > 1 ? <Text style={{ color: colors.textSecondary }}>{`  ${t('collection.times', { count: formatNumber(gift.count, locale) })}`}</Text> : null}
      </Text>
      {gift.people.map((p, i) => {
        const person = p.person;
        const row = [styles.person, { flexDirection: dir.row }, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null];
        const inside = (
          <>
            {person ? (
              <Avatar name="" size={32} photoUrl={person.avatarUrl} />
            ) : (
              <View style={[styles.member, { backgroundColor: colors.controlTrack }]}>
                <Icon name="gift" size={16} tone="secondary" />
              </View>
            )}
            <Text style={[styles.strong, styles.personName, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
              {person ? t('collection.giftFrom', { name: nameOf(person) }) : t('collection.giftFromMember')}
            </Text>
            <Text style={[styles.text, { color: colors.textSecondary }]}>{dateOf(p.at, locale)}</Text>
          </>
        );
        return person ? (
          <Pressable key={`${person.id}-${p.at}-${i}`} onPress={() => onPerson?.(person)} accessibilityRole="link" style={({ pressed }) => [row, pressed && heldDim]}>
            {inside}
          </Pressable>
        ) : (
          <View key={`member-${p.at}-${i}`} style={row}>
            {inside}
          </View>
        );
      })}
      {left > 0 ? (
        <Text style={[styles.text, dir.text, { color: colors.textSecondary }]} accessibilityLabel={t('collection.andMore', { count: formatNumber(left, locale) })}>
          {t('collection.andMore', { count: formatCompact(left, locale) })}
        </Text>
      ) : null}
    </View>
  );
}

/** Their giver's seal, its Kurmancî name as written with its meaning, and how many people they have given to. */
function SealCard({ giving, givenTo }: { giving: GiftWallGiving; givenTo: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const seal = GIVER_SEALS[giving.level];
  const meaning = t(SEAL_MEANING[giving.level]);
  const xml = useMemo(() => giverSealSvg({ level: giving.level, size: 76, title: `${seal.name}: ${meaning}` }), [giving.level, seal.name, meaning]);
  return (
    <Card title={t('giftWall.seal')}>
      <View style={[styles.seal, { flexDirection: dir.row }]}>
        <View accessible accessibilityRole="image" accessibilityLabel={`${seal.name}: ${meaning}`}>
          <SvgXml xml={xml} width={76} height={76} />
        </View>
        <View style={styles.sealText}>
          <Text style={[styles.strong, dir.text, { color: colors.textPrimary }]}>{seal.name}</Text>
          <Text style={[styles.text, dir.text, { color: colors.textSecondary }]}>{meaning}</Text>
          <Text style={[styles.strong, dir.text, { color: colors.goldText }]}>{givenTo}</Text>
        </View>
      </View>
    </Card>
  );
}

function dateOf(iso: string, locale: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(dateTag(locale), { day: 'numeric', month: 'short', year: 'numeric' });
}

const styles = StyleSheet.create({
  wall: { gap: spacing.md },
  text: { fontSize: typography.sizes.text, lineHeight: 23 },
  strong: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  centre: { textAlign: 'center', maxWidth: '100%', paddingHorizontal: spacing.xs },
  ribbon: { alignItems: 'center', gap: spacing.ms, minHeight: 56, paddingHorizontal: spacing.md - 2, paddingVertical: spacing.sm + 2, borderWidth: 1, borderRadius: radii.lg, overflow: 'hidden' },
  ribbonText: { flex: 1, minWidth: 0 },
  tally: { alignItems: 'baseline', flexWrap: 'wrap', columnGap: spacing.sm + 2 },
  tallyCount: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold },
  shelf: { gap: GAP, paddingBottom: spacing.md - 2, borderBottomWidth: StyleSheet.hairlineWidth },
  grid: { flexWrap: 'wrap', gap: GAP },
  tile: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderRadius: radii.md, borderWidth: 1, overflow: 'hidden' },
  tileOn: { borderWidth: 2 },
  count: { position: 'absolute', bottom: 5, end: 5, paddingHorizontal: spacing.xs + 2, borderRadius: radii.pill },
  countTop: { bottom: undefined, top: 6 },
  people: { gap: spacing.xs },
  person: { alignItems: 'center', gap: spacing.ms, minHeight: 48 },
  personName: { flex: 1, minWidth: 0 },
  member: { width: 32, height: 32, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  card: { gap: spacing.sm + 2, padding: spacing.md - 2, borderRadius: radii.lg, borderWidth: 1 },
  cardHead: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  faces: { alignItems: 'center' },
  face: { borderWidth: 2, borderRadius: radii.pill },
  faceOverlap: { marginStart: -10 },
  faceOverlapRtl: { marginEnd: -10 },
  seal: { alignItems: 'center', gap: spacing.ms },
  sealText: { flex: 1, minWidth: 0, gap: 2 },
});
