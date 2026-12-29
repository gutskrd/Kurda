import { useRef, useState, type ComponentProps } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { PEEKING, STICKER_TRAYS, sendsAlone, type AnySticker, type StickerKind, type StickerTray as Tray } from '@kurda/shared';
import { MIN_TOUCH_TARGET, decorative, reachRoom } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { ScrollView } from '../theme/Scroll';
import { ErrorRetry } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { usePop } from '../theme/animate';
import { pressedDim } from '../theme/motion';
import { usePageWidth } from '../theme/pageWidth';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { describeError } from '../api/errors';
import { useParentalOff } from '../parental/supervision';
import { MadeStickers } from '../stickers/MadeStickers';
import { StickerArt, stickerName } from './StickerArt';
import { noteLately, useFavouriteStickers, useLately, type FavouriteStickers } from './favouriteStickers';

/**
 * The stickers to pick from, on every page that takes them: a row of trays, each shown by a sticker of its own, with the
 * favourites first and then the ones this person made (stickers/MadeStickers.tsx), and under it the tray's stickers. A tap
 * picks one; holding one keeps it as a favourite or lets it go. In a chat or under a post the tap sends it
 * (chat/StickerButton.tsx).
 */

type Tab = 'favourites' | 'made' | Tray;
const TABS: readonly Tab[] = ['favourites', 'made', ...(Object.keys(STICKER_TRAYS) as Tray[])];
const WITHOUT_MADE = TABS.filter((tab) => tab !== 'made');

const TAB_NAME: Readonly<Record<Tab, TranslationKey>> = {
  favourites: 'letters.paper.stickerTray.favourites',
  made: 'letters.paper.stickerTray.made',
  hevalo: 'letters.paper.stickerTray.hevalo',
  words: 'letters.paper.stickerTray.words',
  flowers: 'letters.paper.stickerTray.flowers',
  animals: 'letters.paper.stickerTray.animals',
  kurdish: 'letters.paper.stickerTray.kurdish',
  paper: 'letters.paper.stickerTray.paper',
  mood: 'letters.paper.stickerTray.mood',
};
/** The sticker each tray is known by. */
const EMBLEM: Readonly<Record<Tray, StickerKind>> = { hevalo: 'logo', words: 'wordSmile', flowers: 'tulips', animals: 'goose', kurdish: 'tea', paper: 'stampFlower', mood: 'smile' };

/** Trays of wide things, fewer to a row. */
const WIDE: ReadonlySet<Tab> = new Set<Tab>(['words', 'paper', 'favourites', 'made']);
const GAP = spacing.ms;

/** The tray last open, for the next time. */
let last: Tab = 'hevalo';

export interface StickerPicking {
  onPick: (kind: AnySticker) => void;
  /** Whether one this person made can be used here; it can on everything but a letter and a chat with somebody not known to be an adult. */
  made?: boolean;
  /** There is no room for another, which `fullSaid` says; left out where there always is. */
  full?: boolean;
  fullSaid?: string;
  /** The one picked is sent by itself, so those made for laying on a page are left out. */
  alone?: boolean;
  testID?: string;
}

function TrayTabs({ tabs, value, onChange, testID }: { tabs: readonly Tab[]; value: Tab; onChange: (tab: Tab) => void; testID?: string }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const row = useRef<ScrollView>(null);
  const page = usePageWidth();
  // They share the width where all of them fit; where they scroll, the last one in sight is cut in half to say so.
  const room = page - 2 * spacing.sm;
  const wide = room >= MIN_TOUCH_TARGET * tabs.length ? Math.floor(room / tabs.length) : room > 0 ? Math.floor(room / (Math.floor(room / MIN_TOUCH_TARGET) - 0.5)) : MIN_TOUCH_TARGET;
  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => {
        if (dir.rtl) row.current?.scrollToEnd({ animated: false });
      }}
      style={[TAB_ROOM.scroller, styles.tabs]}
      contentContainerStyle={[styles.tabRow, TAB_ROOM.content, { flexDirection: dir.row }]}
      accessibilityRole="tablist"
      accessibilityLabel={t('letters.paper.stickerTrays')}
      testID={testID}
    >
      {tabs.map((tab) => {
        const on = tab === value;
        return (
          <Pressable
            key={tab}
            onPress={() => {
              if (!on) haptic('select');
              onChange(tab);
            }}
            // The tabs meet edge to edge, so each answers over its own width and no further.
            reach="none"
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            aria-selected={on}
            accessibilityLabel={t(TAB_NAME[tab])}
            style={({ pressed }) => [styles.tab, { width: wide, backgroundColor: on ? colors.chosenFill : 'transparent', opacity: pressed && !on ? pressedDim : 1 }]}
            testID={testID ? `${testID}-${tab}` : undefined}
          >
            {tab === 'favourites' ? (
              <Icon name="heart-fill" size={28} color={colors.like} />
            ) : tab === 'made' ? (
              <Icon name="scissors" size={28} color={on ? colors.chosenInk : colors.textPrimary} />
            ) : (
              <StickerArt kind={EMBLEM[tab]} size={36} />
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
const TAB_ROOM = reachRoom(spacing.xs);

/** One sticker to pick, with a heart in its corner while it is a favourite. */
function Tile({ kind, size, full, kept, marked, onPick, onKeep, testID }: { kind: StickerKind; size: number; full: boolean; kept: boolean; marked: boolean; onPick: () => void; onKeep: () => boolean | null; testID?: string }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const heart = usePop();
  const hold = (): void => {
    if (onKeep()) heart.run();
  };
  return (
    <PressableScale
      onPress={onPick}
      onLongPress={hold}
      disabled={full}
      accessibilityRole="button"
      accessibilityLabel={stickerName(t, kind)}
      accessibilityHint={t('letters.sticker.addHint')}
      accessibilityState={{ disabled: full }}
      accessibilityActions={[{ name: 'keep', label: t(kept ? 'letters.sticker.unfavourite' : 'letters.sticker.favourite') }]}
      onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'keep' ? hold() : undefined)}
      style={[{ width: size, height: size }, full ? styles.resting : null]}
      testID={testID}
    >
      {/* One that looks in from an edge is shown at one. */}
      <View style={PEEKING[kind] ? [styles.edge, { backgroundColor: colors.controlTrack }] : null}>
        <StickerArt kind={kind} size={size} />
      </View>
      {kept && marked ? (
        <Animated.View {...decorative()} pointerEvents="none" style={[styles.mark, { backgroundColor: colors.panel, transform: [{ scale: heart.scale }] }]} testID={testID ? `${testID}-kept` : undefined}>
          <Icon name="heart-fill" size={15} color={colors.like} />
        </Animated.View>
      ) : null}
    </PressableScale>
  );
}

function Tiles({ kinds, across, width, keeping, marked = true, full = false, onPick, testID }: { kinds: readonly StickerKind[]; across: number; width: number; keeping: FavouriteStickers; marked?: boolean } & Omit<StickerPicking, 'fullSaid' | 'made'>): React.JSX.Element {
  const dir = useDirection();
  const size = Math.floor((width - GAP * (across - 1)) / across);
  return (
    <ReachGroup gap={GAP} rowGap={GAP}>
      <View style={[styles.tiles, { flexDirection: dir.row }]} testID={testID ? `${testID}-tiles` : undefined}>
        {kinds.map((kind) => (
          <Tile
            key={kind}
            kind={kind}
            size={size}
            full={full}
            kept={keeping.isFavourite(kind)}
            marked={marked}
            onPick={() => {
              noteLately(kind);
              onPick(kind);
            }}
            onKeep={() => keeping.toggle(kind)}
            testID={testID ? `${testID}-${kind}` : undefined}
          />
        ))}
      </View>
    </ReachGroup>
  );
}

/** The favourites, and under them the last few stuck on; how one becomes a favourite while there are none. */
function Favourites({ width, across, keeping, alone, testID, ...picking }: { width: number; across: number; keeping: FavouriteStickers } & Omit<StickerPicking, 'fullSaid' | 'made'>): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const offered = (kind: StickerKind): boolean => !alone || sendsAlone(kind);
  const lately = useLately().filter(offered);
  const { error, retry } = keeping;
  const favourites = keeping.favourites?.filter(offered);
  return (
    <>
      {favourites && favourites.length > 0 ? (
        <Tiles kinds={favourites} width={width} across={across} keeping={keeping} marked={false} testID={testID} {...picking} />
      ) : error ? (
        <ErrorRetry message={describeError(error, t)} onRetry={retry} />
      ) : favourites ? (
        <View style={styles.none} testID={testID ? `${testID}-none` : undefined}>
          <View {...decorative()}>
            <StickerArt kind="three" size={132} />
            <View style={[styles.mark, styles.large, { backgroundColor: colors.panel }]}>
              <Icon name="heart-fill" size={22} color={colors.like} />
            </View>
          </View>
          <Text style={[styles.said, { color: colors.textSecondary }]}>{t('letters.sticker.holdHint')}</Text>
        </View>
      ) : null}
      {lately.length > 0 ? (
        <>
          <Text style={[styles.label, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
            {t('letters.sticker.recent')}
          </Text>
          <Tiles kinds={lately} width={width} across={LATELY_ACROSS} keeping={keeping} testID={testID ? `${testID}-lately` : undefined} {...picking} />
        </>
      ) : null}
    </>
  );
}
const LATELY_ACROSS = 4;

/** The row of trays and the open one, scrolling in `Scroller`. */
function Trays({ Scroller, onPick, made = true, full, fullSaid, alone, testID }: { Scroller: React.ComponentType<ComponentProps<typeof SheetScrollView>> } & StickerPicking): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const page = usePageWidth();
  // Somebody whose family switched posting off shares no pictures, so they make no stickers either.
  const off = useParentalOff('posts');
  const tabs = made && !off ? TABS : WITHOUT_MADE;
  const [chosen, setTab] = useState(last);
  const tab = tabs.includes(chosen) ? chosen : 'hevalo';
  const [measured, setMeasured] = useState(0);
  const keeping = useFavouriteStickers();
  const width = measured || (page > 0 ? page - layout.gutter * 2 : 340);
  const across = WIDE.has(tab) ? Math.max(3, Math.floor(width / 150)) : Math.max(4, Math.floor(width / 110));
  const id = (part: string): string | undefined => (testID ? `${testID}-${part}` : undefined);
  return (
    <>
      <TrayTabs
        tabs={tabs}
        value={tab}
        onChange={(next) => {
          last = next;
          setTab(next);
        }}
        testID={id('tab')}
      />
      {full ? (
        <Text style={[styles.full, dir.text, { color: colors.textPrimary }]} accessibilityLiveRegion="polite" testID={id('hint')}>
          {fullSaid}
        </Text>
      ) : null}
      {/* Each tray opens at its top. */}
      <Scroller key={tab} style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.tray} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
          {tab === 'favourites' ? (
            <Favourites width={width} across={across} keeping={keeping} onPick={onPick} full={full} alone={alone} testID={testID} />
          ) : tab === 'made' ? (
            <MadeStickers width={width} across={across} keeping={keeping} onPick={onPick} full={full} testID={testID} />
          ) : (
            <Tiles kinds={alone ? STICKER_TRAYS[tab].filter(sendsAlone) : STICKER_TRAYS[tab]} width={width} across={across} keeping={keeping} onPick={onPick} full={full} testID={testID} />
          )}
        </View>
      </Scroller>
    </>
  );
}

/** The stickers in a sheet over the page they go on; picking one closes it, so it is seen where it landed. */
export function StickerSheet({ visible, onClose, onPick, testID, ...picking }: StickerPicking & { visible: boolean; onClose: () => void }): React.JSX.Element {
  return (
    <BottomSheet visible={visible} onClose={onClose} plain toEdge detents={HEIGHTS} contentStyle={styles.sheet} testID={testID ? `${testID}-sheet` : undefined}>
      <Trays
        Scroller={SheetScrollView}
        onPick={(kind) => {
          onClose();
          onPick(kind);
        }}
        testID={testID}
        {...picking}
      />
    </BottomSheet>
  );
}
const HEIGHTS = [0.62, 1];

/** The stickers on a page of their own room, `height` tall, where a picture stands over them. */
export function StickerShelf({ height, ...picking }: StickerPicking & { height: number }): React.JSX.Element {
  return (
    <View style={{ height }}>
      <Trays Scroller={ScrollView} {...picking} />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flexGrow: 1, paddingHorizontal: 0, gap: 0 },
  tabs: { flexGrow: 0 },
  tabRow: { flexGrow: 1, paddingHorizontal: spacing.sm },
  tab: { height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: radii.md },
  scroll: { flex: 1 },
  body: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  tray: { gap: spacing.ms },
  tiles: { flexWrap: 'wrap', gap: GAP },
  resting: { opacity: 0.45 },
  edge: { borderRadius: radii.md, overflow: 'hidden' },
  mark: { position: 'absolute', right: 0, bottom: 0, width: 26, height: 26, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  large: { width: 38, height: 38 },
  none: { alignItems: 'center', gap: spacing.ms, paddingVertical: spacing.md },
  said: { fontSize: typography.sizes.text, textAlign: 'center', maxWidth: 280 },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, marginTop: spacing.sm },
  full: { fontSize: typography.sizes.text, paddingHorizontal: layout.gutter, paddingTop: spacing.sm },
});
