/**
 * The garden's album in a sheet, three pages told apart by a painted picture each: the postcards the pigeon brought, the
 * animals that came, and the keepsakes, which are earned and never sold. What has come shows its picture; what has not
 * keeps its place, as an empty card or as its own shape in shadow with what brings it. A card tapped opens large in the
 * same sheet, and Back returns to where the album was.
 */
import { useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import {
  GARDEN_KEYS,
  GARDEN_KINDS,
  VISITOR_TURN,
  grownPictureOf,
  postcardMonths,
  visitorAlbumPictureOf,
  type GardenCards,
  type GardenPictureName,
  type GardenPostcard,
  type GardenThingView,
  type GardenVisitorKey,
  type KeepsakeKey,
} from '@kurda/shared';
import { MONTH_KEYS } from '../auth/birthMonth';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { Pressable } from '../theme/Pressable';
import { type ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { pressedDim } from '../theme/motion';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { Likes, likesLine } from './GardenGoals';
import { cardLabel, cardNamed, kindLabel, kindNamed, visitorLabel, visitorNamed } from './names';
import { GARDEN_PICTURE_FILES } from './pictureFiles';
import { PictureTabs } from './PictureTabs';
import { CARD_SHAPE, CardPicture, PostcardView } from './Postcard';

export const ALBUM_PAGES = ['cards', 'animals', 'keepsakes'] as const;
export type AlbumPage = (typeof ALBUM_PAGES)[number];

const LABEL: Record<AlbumPage, TranslationKey> = { cards: 'garden.album.cards', animals: 'garden.album.visitors', keepsakes: 'garden.family.keepsake' };
const PICTURE: Record<AlbumPage, GardenPictureName> = { cards: 'mail-pigeon', animals: 'album-hoopoe', keepsakes: 'awardCup' };

export function GardenAlbum({
  at,
  cards,
  came,
  things,
  today,
  onClose,
}: {
  /** the page it opens on */
  at: AlbumPage;
  cards: GardenCards | undefined;
  came: readonly GardenVisitorKey[];
  things: readonly Pick<GardenThingView, 'kind'>[];
  /** the learner's day, whose month is on top */
  today: string;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const [page, setPage] = useState<AlbumPage>(at);
  const [open, setOpen] = useState<GardenPostcard | null>(null);
  const scroller = useRef<ScrollView>(null);
  /** How far down the album was when a card was opened, and whether to go back there once it is laid out again. */
  const down = useRef({ y: 0, back: false });

  const turn = (next: AlbumPage): void => {
    setPage(next);
    scroller.current?.scrollTo({ y: 0, animated: false });
  };
  const look = (card: GardenPostcard): void => {
    haptic('select');
    setOpen(card);
    scroller.current?.scrollTo({ y: 0, animated: false });
  };
  const back = (): void => {
    down.current.back = true;
    setOpen(null);
  };

  return (
    <BottomSheet visible onClose={onClose} title={open ? cardNamed(t, open).name : t('garden.album')} onBack={open ? back : undefined} detents={['large']} toEdge contentStyle={styles.sheet}>
      <SheetScrollView
        ref={scroller}
        stickyHeaderIndices={open ? undefined : [0]}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          if (!open && !down.current.back) down.current.y = e.nativeEvent.contentOffset.y;
        }}
        onContentSizeChange={() => {
          if (!down.current.back) return;
          down.current.back = false;
          scroller.current?.scrollTo({ y: down.current.y, animated: false });
        }}
        testID="garden-album"
      >
        {open ? null : (
          <PictureTabs
            name={t('garden.album')}
            tabs={ALBUM_PAGES.map((key) => ({ key, label: t(LABEL[key]), picture: PICTURE[key] }))}
            value={page}
            onChange={turn}
            testID="garden-album-pages"
          />
        )}
        <View style={styles.page}>
          {open ? <PostcardView card={open} /> : page === 'cards' ? <Cards cards={cards} today={today} onOpen={look} /> : page === 'animals' ? <Animals came={came} /> : <Keepsakes things={things} />}
        </View>
      </SheetScrollView>
    </BottomSheet>
  );
}

/** The year's cards, this month's on top and then back through the year, each month with its two places. */
function Cards({ cards, today, onOpen }: { cards: GardenCards | undefined; today: string; onOpen: (card: GardenPostcard) => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const kept = new Set(cards?.kept.map((k) => k.card));
  return (
    <View style={styles.months}>
      {kept.size === 0 ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('garden.card.more')}</Text> : null}
      {postcardMonths(today).map(({ month, cards: its }) => {
        const name = t(MONTH_KEYS[month - 1]!);
        return (
          <View key={month} style={styles.month}>
            <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
              {name}
            </Text>
            <View style={[styles.grid, { flexDirection: dir.row }]}>
              {its.map((card) => {
                if (!kept.has(card)) return <EmptyCard key={card} label={`${name}. ${t('garden.card.toCome')}`} testID={`garden-card-${card}`} />;
                const named = cardNamed(t, card);
                return (
                  <Pressable
                    key={card}
                    onPress={() => onOpen(card)}
                    accessibilityRole="button"
                    accessibilityLabel={cardLabel(t, card)}
                    style={({ pressed }) => [styles.half, { opacity: pressed ? pressedDim : 1 }]}
                    testID={`garden-card-${card}`}
                  >
                    <CardPicture card={card} edge={spacing.xs} />
                    <Text style={[styles.name, { color: colors.textPrimary }]}>{named.name}</Text>
                    {named.meaning ? <Text style={[styles.small, { color: colors.textSecondary }]}>{named.meaning}</Text> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** The place of a card still to come: its outline with room for the stamp. */
function EmptyCard({ label, testID }: { label: string; testID: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={styles.half} accessible accessibilityLabel={label} testID={testID}>
      <View style={[styles.empty, { backgroundColor: colors.controlTrack }]}>
        <View style={[styles.stamp, dir.rtl ? styles.stampLeft : styles.stampRight, { borderColor: colors.lockedMark }]} />
      </View>
    </View>
  );
}

/** The animals in the turn they come; one still to come is its shape with what it likes. */
function Animals({ came }: { came: readonly GardenVisitorKey[] }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.grid, { flexDirection: dir.row }]}>
      {VISITOR_TURN.map((kind) => {
        const met = came.includes(kind);
        return (
          <AlbumCell
            key={kind}
            picture={visitorAlbumPictureOf(kind)}
            came={met}
            name={met ? visitorNamed(t, kind).name : t('garden.album.unmet')}
            line={met ? visitorNamed(t, kind).meaning : null}
            label={met ? visitorLabel(t, kind) : `${t('garden.album.unmet')}. ${likesLine(t, kind)}`}
            testID={`garden-album-${kind}`}
          >
            {met ? null : <Likes kind={kind} />}
          </AlbumCell>
        );
      })}
    </View>
  );
}

/** What brings each keepsake, said plainly. */
const BROUGHT_BY: Record<KeepsakeKey, TranslationKey> = {
  flag: 'garden.keepsake.flag',
  kilim: 'garden.keepsake.kilim',
  sunStone: 'garden.keepsake.sunStone',
  awardCup: 'garden.keepsake.awardCup',
  appleCup: 'garden.keepsake.appleCup',
  fireBowl: 'garden.keepsake.fireBowl',
  mesk: 'garden.keepsake.cart',
  destar: 'garden.keepsake.cart',
  sindoq: 'garden.keepsake.cart',
  kani: 'garden.keepsake.circle',
  pir: 'garden.keepsake.circle',
  colan: 'garden.keepsake.circle',
  kepir: 'garden.keepsake.circle',
  tevn: 'garden.keepsake.circle',
  kevokxane: 'garden.keepsake.circle',
  koz: 'garden.keepsake.circle',
  kela: 'garden.keepsake.circle',
};

const KEEPSAKES = GARDEN_KEYS.filter((k): k is KeepsakeKey => GARDEN_KINDS[k].family === 'keepsake');

/** The keepsakes; one still to come is its shape with what brings it. */
function Keepsakes({ things }: { things: readonly Pick<GardenThingView, 'kind'>[] }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.grid, { flexDirection: dir.row }]}>
      {KEEPSAKES.map((kind) => {
        const came = things.some((x) => x.kind === kind);
        return (
          <AlbumCell
            key={kind}
            picture={grownPictureOf(kind)}
            came={came}
            name={kindNamed(t, kind).name}
            line={came ? kindNamed(t, kind).meaning : t(BROUGHT_BY[kind])}
            label={came ? `${kindLabel(t, kind)}. ${t('garden.keepsake.held')}` : `${kindLabel(t, kind)}. ${t(BROUGHT_BY[kind])}`}
            testID={`garden-keepsake-${kind}`}
          />
        );
      })}
    </View>
  );
}

/** One place in the album: the picture, or its shape while it is still to come, over its name and one line. */
function AlbumCell({
  picture,
  came,
  name,
  line,
  label,
  testID,
  children,
}: {
  picture: GardenPictureName | null;
  came: boolean;
  name: string;
  line?: string | null;
  label: string;
  testID: string;
  children?: React.ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.cell, { backgroundColor: colors.controlTrack }]} accessible accessibilityLabel={label} testID={testID}>
      <View style={styles.portrait}>
        {picture ? (
          <Image
            source={GARDEN_PICTURE_FILES[picture]}
            style={[styles.portraitPicture, came ? null : styles.unmet]}
            tintColor={came ? undefined : colors.textSecondary}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
        ) : null}
      </View>
      <Text style={[styles.name, { color: came ? colors.textPrimary : colors.textSecondary }]}>{name}</Text>
      {line ? <Text style={[styles.small, { color: colors.textSecondary }]}>{line}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: 0, gap: 0 },
  body: { paddingBottom: spacing.xl },
  page: { paddingHorizontal: layout.gutter, paddingTop: spacing.md },
  months: { gap: spacing.lg },
  month: { gap: spacing.sm },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  line: { fontSize: typography.sizes.text },
  grid: { flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm },
  half: { width: '48.5%', gap: spacing.xs },
  empty: { aspectRatio: CARD_SHAPE, borderRadius: radii.sm },
  stamp: { position: 'absolute', top: spacing.sm, width: 20, height: 24, borderRadius: radii.xs, borderWidth: 1.5 },
  stampRight: { right: spacing.sm },
  stampLeft: { left: spacing.sm },
  cell: { width: '48.5%', alignItems: 'center', gap: 2, padding: spacing.sm, borderRadius: radii.md },
  portrait: { width: 88, height: 88, alignItems: 'center', justifyContent: 'center' },
  portraitPicture: { width: 88, height: 88 },
  unmet: { opacity: 0.7 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  small: { fontSize: typography.sizes.text, textAlign: 'center' },
});
