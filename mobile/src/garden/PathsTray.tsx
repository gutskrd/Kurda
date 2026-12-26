import { useRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { GARDEN_TILE_KEYS, GARDEN_TILE_PRICES, zerForGems, type GardenPay, type GardenTileKey } from '@kurda/shared';
import { reachRoom } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { FadeEdges } from '../theme/FadeEdges';
import { ScrollView } from '../theme/Scroll';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import type { FloorTool } from './floor';
import { hasPicture, pictureOf } from './GardenScene';
import { tileName } from './names';

/** A tool in the palette: wide enough for a tile's picture and its price, a fingertip tall and more. */
const TOOL = 76;
const ROOM = 6;

/**
 * The tray under the garden while paths are laid: the tiles to choose from, each with its price in gems and how many
 * are kept from taking up, the tool that takes tiles up, and a bar that says how many squares are changed, what laying
 * them costs, and lays them or puts everything back. Nothing is sent until the bar's button is pressed. An adult may
 * pay for the change in Zêr instead, a tenth as many rounded up to five.
 */
export function PathsTray({
  tool,
  onTool,
  stock,
  gems,
  zer,
  changed,
  cost,
  lays,
  busy,
  paying = 'gewher',
  number,
  onLay,
  onCancel,
  onDone,
  foot,
}: {
  tool: FloorTool;
  onTool: (tool: FloorTool) => void;
  stock: Readonly<Record<GardenTileKey, number>>;
  gems: number;
  /** the Zêr there is to pay with, or null where the change is paid in gems only */
  zer: number | null;
  /** how many squares the change touches */
  changed: number;
  /** what it costs in gems, or null when it could not be made */
  cost: number | null;
  /** whether it lays any tile, rather than only taking tiles up */
  lays: boolean;
  busy: boolean;
  /** what the change being laid is paid in, whose button shows it working */
  paying?: GardenPay;
  number: (n: number) => string;
  onLay: (pay: GardenPay) => void;
  onCancel: () => void;
  onDone: () => void;
  /** how much room to leave under it, where it stands over the tab bar */
  foot?: number;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const mirrored = dir.row === 'row-reverse';
  const scroller = useRef<ScrollView>(null);
  const rr = reachRoom(ROOM);
  const short = cost !== null ? Math.max(0, cost - gems) : 0;
  const inZer = zer !== null && cost !== null && cost > 0 ? zerForGems(cost) : null;
  const zerShort = inZer === null ? 0 : Math.max(0, inZer - zer!);
  const label = cost === null ? t('garden.paths.layFree') : cost > 0 ? t('garden.paths.lay', { count: number(cost) }) : lays ? t('garden.paths.layFree') : t('garden.paths.liftGo');
  const choose = (next: FloorTool): void => {
    if (next !== tool) haptic('select');
    onTool(next);
  };

  const tile = (kind: GardenTileKey): React.JSX.Element => {
    const name = tileName(t, kind);
    const kept = stock[kind] ?? 0;
    const on = tool === kind;
    const picture = `tile-${kind}`;
    return (
      <Pressable
        key={kind}
        reach="open"
        onPress={() => choose(kind)}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        accessibilityLabel={t('garden.paths.tool', { name, price: number(GARDEN_TILE_PRICES[kind]), count: number(kept) })}
        style={({ pressed }) => [styles.tool, { backgroundColor: on ? colors.chosenFill : colors.controlTrack, borderColor: on ? colors.chosenEdge : 'transparent', opacity: pressed ? pressedDim : 1 }]}
        testID={`garden-tool-${kind}`}
      >
        {hasPicture(picture) ? <Image source={pictureOf(picture)} style={styles.tilePicture} resizeMode="contain" accessibilityIgnoresInvertColors /> : null}
        <View style={[styles.price, { flexDirection: dir.row }]}>
          <Icon name="gem" size={13} />
          <Text style={[styles.priceText, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
            {number(GARDEN_TILE_PRICES[kind])}
          </Text>
        </View>
        {/* Tiles kept from taking up are laid again for nothing, so their count sits on the tile's corner. */}
        {kept > 0 ? (
          <View style={[styles.kept, { backgroundColor: colors.primary }]}>
            <Text style={[styles.keptText, { color: colors.textOnPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
              {kept > 99 ? '99+' : number(kept)}
            </Text>
          </View>
        ) : null}
      </Pressable>
    );
  };

  return (
    <View style={[styles.tray, { backgroundColor: colors.surface }, foot === undefined ? null : { paddingBottom: foot }]} testID="garden-paths">
      <Text style={[styles.line, dir.text, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
        {tool === null ? t('garden.paths.takeUpAbout') : t('garden.paths.hint')}
      </Text>
      <FadeEdges style={[styles.scroller, rr.scroller]}>
        <ScrollView
          ref={scroller}
          // Right to left, the first tile is on the right, so the row starts there, as a row of chips does.
          onContentSizeChange={() => {
            if (mirrored) scroller.current?.scrollToEnd({ animated: false });
          }}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.row, rr.content, { flexDirection: dir.row }, mirrored ? styles.rowMirrored : null]}
          style={styles.fill}
          accessibilityRole="radiogroup"
          accessibilityLabel={t('garden.paths')}
        >
          <ReachGroup gap={spacing.sm} rowGap={ROOM * 2}>
            {GARDEN_TILE_KEYS.map(tile)}
            <Pressable
              reach="open"
              onPress={() => choose(null)}
              accessibilityRole="radio"
              accessibilityState={{ checked: tool === null }}
              accessibilityLabel={t('garden.paths.takeUp')}
              accessibilityHint={t('garden.paths.takeUpAbout')}
              style={({ pressed }) => [
                styles.tool,
                { backgroundColor: tool === null ? colors.chosenFill : colors.controlTrack, borderColor: tool === null ? colors.chosenEdge : 'transparent', opacity: pressed ? pressedDim : 1 },
              ]}
              testID="garden-tool-take-up"
            >
              <Icon name="move-up" size={22} color={tool === null ? colors.chosenInk : colors.textPrimary} />
              <Text style={[styles.priceText, { color: tool === null ? colors.chosenInk : colors.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                {t('garden.paths.takeUp')}
              </Text>
            </Pressable>
          </ReachGroup>
        </ScrollView>
      </FadeEdges>
      <View style={[styles.bar, { flexDirection: dir.row }]}>
        {changed > 0 ? (
          <>
            <Text style={[styles.line, styles.count, dir.text, { color: colors.textPrimary }]} testID="garden-paths-changed">
              {t('garden.paths.changed', { count: number(changed) })}
            </Text>
            <ClayButton label={t('common.cancel')} size="compact" variant="outline" disabled={busy} onPress={onCancel} testID="garden-paths-cancel" />
            <ClayButton
              label={label}
              icon={cost !== null && cost > 0 ? 'gem' : undefined}
              size="compact"
              tone="primary"
              busy={busy && paying === 'gewher'}
              disabled={busy || cost === null || short > 0}
              // Gems are never bought: when they are short, the way to more is learning.
              whyDisabled={short > 0 ? t('gems.short', { count: number(short) }) : undefined}
              onPress={() => onLay('gewher')}
              testID="garden-paths-lay"
            />
            {inZer !== null ? (
              <ClayButton
                label={t('garden.paths.layZer', { count: number(inZer) })}
                icon="coin"
                size="compact"
                tone={short > 0 && zerShort === 0 ? 'primary' : 'neutral'}
                variant={short > 0 && zerShort === 0 ? 'solid' : 'outline'}
                busy={busy && paying === 'zer'}
                disabled={busy || zerShort > 0}
                whyDisabled={zerShort > 0 ? t('garden.shop.shortZer', { count: number(zerShort) }) : undefined}
                onPress={() => onLay('zer')}
                testID="garden-paths-lay-zer"
              />
            ) : null}
          </>
        ) : (
          <>
            <View style={styles.grow} />
            <ClayButton label={t('common.done')} size="compact" variant="outline" onPress={onDone} testID="garden-paths-done" />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tray: { gap: spacing.sm, paddingTop: spacing.ms, paddingBottom: spacing.md, paddingHorizontal: layout.gutter, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl },
  line: { fontSize: typography.sizes.text },
  grow: { flex: 1 },
  scroller: { flexGrow: 0, marginHorizontal: -layout.gutter },
  fill: { flexGrow: 0 },
  row: { gap: spacing.sm, alignItems: 'center', paddingHorizontal: layout.gutter },
  rowMirrored: { flexGrow: 1 },
  // At least a tile's width, and wider where the take-up's word is long in the reader's language.
  tool: { minWidth: TOOL, minHeight: TOOL, alignItems: 'center', justifyContent: 'center', gap: 2, padding: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radii.md, borderWidth: 1.5 },
  tilePicture: { width: 56, height: 30 },
  price: { alignItems: 'center', gap: 2 },
  priceText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  kept: { position: 'absolute', top: 2, end: 2, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  keptText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, lineHeight: 18 },
  // On a narrow phone the count takes its own line above the buttons rather than squeezing them.
  bar: { alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, minHeight: 44 },
  count: { flexGrow: 1, flexBasis: 140 },
});
