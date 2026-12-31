import { useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  GARDEN_THEMES,
  GARDEN_THEME_KINDS,
  hillPicture,
  themeZerPrice,
  type GardenPay,
  type GardenThemeKey,
  type GardenTile,
  type MyGarden,
} from '@kurda/shared';
import { reachRoom } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { ScrollView } from '../theme/Scroll';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { GardenScene, pictureOf, type SceneThing } from './GardenScene';
import { animalsOn } from './visits';
import { useGardenDay } from './useGardenDay';

const LOOK_NAME: Record<GardenThemeKey, TranslationKey> = {
  default: 'garden.look.default',
  spring: 'garden.look.spring',
  autumn: 'garden.look.autumn',
  winter: 'garden.look.winter',
  candy: 'garden.look.candy',
  volcano: 'garden.look.volcano',
  night: 'garden.look.night',
  diamond: 'garden.look.diamond',
};

export const lookName = (t: ReturnType<typeof useI18n>['t'], key: GardenThemeKey): string => t(LOOK_NAME[key]);

/** The painting's shape, for the try-on: as tall as this for each point of width. */
const SCENE_TALL = 460 / 360;

/** Room above and below the row of looks, so the reach of each swatch is not clipped by the scroller. */
const ROOM = reachRoom(spacing.xs);

/** A swatch's width, room for a two-word name over two lines; the row scrolls sideways through them. */
const SWATCH = 112;

/**
 * The garden's looks, as on the website (web/src/garden/GardenLooks.tsx): the learner's own garden shown in the look
 * chosen below, so it can be tried on before it is bought, then a row of every look saying whether it is on, already
 * theirs, or what it costs. A look of theirs goes on with one tap; one to buy costs gems, or Zêr for an adult, and goes
 * on once bought. The try-on is kept small enough that it and the row fit one phone screen.
 */
export function GardenLooks({
  garden,
  things,
  tiles,
  width,
  busy,
  failed,
  number,
  onUse,
  onBuy,
}: {
  garden: MyGarden;
  things: readonly SceneThing[];
  tiles: readonly GardenTile[];
  /** the room the sheet gives its content */
  width: number;
  busy: string | null;
  /** why the last change was refused, said here where the eye is rather than behind the sheet */
  failed: string | null;
  number: (n: number) => string;
  onUse: (key: GardenThemeKey) => void;
  onBuy: (key: GardenThemeKey, pay: GardenPay) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const { height: screen } = useWindowDimensions();
  const today = useGardenDay();
  const animals = useMemo(() => animalsOn(garden, today), [garden, today]);
  const mirrored = dir.row === 'row-reverse';
  const scroller = useRef<ScrollView>(null);
  const wearing = garden.theme ?? 'default';
  const owned = new Set<GardenThemeKey>(garden.themes ?? ['default']);
  const [chosen, setChosen] = useState<GardenThemeKey>(wearing);
  const look = GARDEN_THEME_KINDS[chosen];
  const name = lookName(t, chosen);
  const inZer = garden.zerBuys ? themeZerPrice(chosen) : null;
  const short = Math.max(0, look.gewher - garden.gewher);
  const zerShort = inZer === null ? 0 : Math.max(0, inZer - garden.zer);
  const side = Math.max(200, Math.min(width, (screen * 0.37) / SCENE_TALL));

  return (
    <View style={styles.looks} testID="garden-looks">
      <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('garden.looks.sub')}</Text>
      <View style={[styles.preview, { borderRadius: radii.lg }]}>
        <GardenScene level={garden.level} theme={chosen} things={things} tiles={tiles} stones={garden.asking?.stones} visitors={animals} width={side} label={t('garden.looks.preview', { name })} />
      </View>
      <View style={[styles.chosen, { flexDirection: dir.row }]}>
        <View style={styles.grow}>
          <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
            {name}
          </Text>
          {look.family ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t(look.family === 'season' ? 'garden.looks.season' : 'garden.looks.style')}</Text> : null}
        </View>
        {chosen === wearing ? (
          <View style={[styles.on, { flexDirection: dir.row }]} testID="garden-looks-wearing">
            <Icon name="check" size={16} color={colors.success} grows />
            <Text style={[styles.line, { color: colors.textPrimary }]}>{t('garden.looks.wearing')}</Text>
          </View>
        ) : owned.has(chosen) ? (
          <ClayButton label={t('garden.looks.use')} size="compact" tone="primary" busy={busy === `theme:${chosen}`} onPress={() => onUse(chosen)} testID="garden-looks-use" />
        ) : (
          <View style={styles.prices}>
            <ClayButton
              label={number(look.gewher)}
              icon="gem"
              size="compact"
              tone={short === 0 ? 'primary' : 'neutral'}
              variant={short === 0 ? 'solid' : 'outline'}
              busy={busy === `buyTheme:${chosen}`}
              disabled={short > 0}
              whyDisabled={t('garden.shop.short', { count: number(short) })}
              accessibilityLabel={t('garden.looks.buyGems', { name, price: number(look.gewher) })}
              onPress={() => onBuy(chosen, 'gewher')}
              testID="garden-looks-buy"
            />
            {inZer !== null ? (
              <ClayButton
                label={number(inZer)}
                icon="coin"
                size="compact"
                tone={short > 0 && zerShort === 0 ? 'primary' : 'neutral'}
                variant={short > 0 && zerShort === 0 ? 'solid' : 'outline'}
                busy={busy === `buyTheme:${chosen}:zer`}
                disabled={zerShort > 0}
                whyDisabled={t('garden.shop.shortZer', { count: number(zerShort) })}
                accessibilityLabel={t('garden.looks.buyZer', { name, price: number(inZer) })}
                onPress={() => onBuy(chosen, 'zer')}
                testID="garden-looks-buy-zer"
              />
            ) : null}
          </View>
        )}
      </View>
      <ScrollView
        ref={scroller}
        // Right to left, the first look is on the right, so the row starts there, as the row of tiles does.
        onContentSizeChange={() => {
          if (mirrored) scroller.current?.scrollToEnd({ animated: false });
        }}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={ROOM.scroller}
        contentContainerStyle={[styles.row, ROOM.content, { flexDirection: dir.row }]}
        accessibilityLabel={t('garden.looks.title')}
      >
        {GARDEN_THEMES.map((key) => {
          const mine = owned.has(key);
          const on = key === chosen;
          return (
            <Pressable
              key={key}
              style={[styles.swatch, { borderColor: on ? colors.primary : colors.separator, backgroundColor: on ? colors.accentSoft : colors.surface }]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={[lookName(t, key), key === wearing ? t('garden.looks.wearingShort') : mine ? t('garden.looks.owned') : t('garden.gems', { count: number(GARDEN_THEME_KINDS[key].gewher) })].join(', ')}
              onPress={() => {
                haptic('select');
                setChosen(key);
              }}
              testID={`garden-look-${key}`}
            >
              <View style={[styles.thumb, { backgroundColor: GARDEN_THEME_KINDS[key].sky }]}>
                <Image source={pictureOf(hillPicture(1, key))} style={styles.thumbPicture} resizeMode="cover" accessibilityIgnoresInvertColors />
              </View>
              <Text style={[styles.swatchName, { color: colors.textPrimary }]} numberOfLines={2}>
                {lookName(t, key)}
              </Text>
              <View style={[styles.state, { flexDirection: dir.row }]}>
                {key === wearing ? <Icon name="check" size={12} color={colors.success} grows /> : !mine ? <Icon name="gem" size={12} /> : null}
                <Text style={[styles.stateText, { color: mine ? colors.primary : colors.textSecondary }]}>
                  {key === wearing ? t('garden.looks.wearingShort') : mine ? t('garden.looks.owned') : number(GARDEN_THEME_KINDS[key].gewher)}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      {failed ? (
        <Text style={[styles.line, dir.text, { color: colors.danger }]} accessibilityRole="alert" testID="garden-looks-failed">
          {failed}
        </Text>
      ) : null}
      <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('garden.looks.note')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  looks: { gap: spacing.md },
  preview: { alignItems: 'center', overflow: 'hidden' },
  chosen: { flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.ms, rowGap: spacing.xs },
  grow: { flexShrink: 1, gap: 2 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  line: { fontSize: typography.sizes.text },
  on: { alignItems: 'center', gap: spacing.xs },
  prices: { gap: spacing.xs, alignItems: 'stretch' },
  row: { gap: spacing.sm },
  swatch: { width: SWATCH, padding: spacing.xs, gap: 4, borderWidth: 1.5, borderRadius: radii.md, alignItems: 'center' },
  thumb: { width: '100%', aspectRatio: 4 / 3, borderRadius: radii.sm, overflow: 'hidden' },
  // The hill's top, close: the picture is drawn larger than its frame, centred a little above the middle.
  thumbPicture: { position: 'absolute', width: '170%', height: '227%', left: '-35%', top: '-36%' },
  swatchName: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.medium, textAlign: 'center' },
  state: { alignItems: 'center', gap: 3 },
  stateText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium, fontVariant: ['tabular-nums'] },
});
