import { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import {
  GARDEN_KEYS,
  GARDEN_KINDS,
  GARDEN_MOST,
  POTION_CAP,
  POTION_GEWHER,
  gardenUse,
  grownPictureOf,
  hasUnlocked,
  onShelf,
  soldOn,
  zerPriceOf,
  type GardenFamily,
  type GardenKey,
  type GardenPay,
  type GardenUse,
  type KeepsakeKey,
  type MyGarden,
} from '@kurda/shared';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { PotionFlask } from '../hearts/art';
import { buyPotion, readPotions } from '../hearts/potions';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { pictureOf } from './GardenScene';
import { Keeper } from './Keeper';
import { familyName, kindAbout, kindNamed } from './names';

/** The shop's two groups, what gathers gems and then what makes the hill beautiful, each by family in the order shown. */
const GROUPS: readonly { use: GardenUse; title: TranslationKey; sub: TranslationKey; families: readonly GardenFamily[] }[] = [
  { use: 'harvest', title: 'garden.use.harvest', sub: 'garden.shop.harvestSub', families: ['vegetable', 'fruit', 'thing'] },
  { use: 'decoration', title: 'garden.use.decoration', sub: 'garden.shop.decorationSub', families: ['flower', 'tree', 'thing', 'rare', 'keepsake'] },
];

/** What earns each keepsake, said plainly. */
const EARNED_BY: Record<KeepsakeKey, TranslationKey> = {
  flag: 'garden.keepsake.flag',
  kilim: 'garden.keepsake.kilim',
  sunStone: 'garden.keepsake.sunStone',
  awardCup: 'garden.keepsake.awardCup',
  appleCup: 'garden.keepsake.appleCup',
  fireBowl: 'garden.keepsake.fireBowl',
};

/**
 * Hamo's seed shop, as on the website (web/src/garden/SeedShop.tsx), bought with gems: harvest kinds with the gems each
 * gathers a day once grown, decorations by family, and potions for lessons. Adults may pay for a decoration in Zêr
 * instead, a tenth as many, and only they are offered the rare trees, which cost Zêr alone; keepsakes are shown with
 * what earns them, never sold. Each kind says how many of the most a garden may
 * hold it has, and one it holds enough of cannot be bought again. Why a purchase did not go through is said here, in
 * the sheet, rather than on the page under it. Through the first week of learning the stall keeps a few cheap kinds.
 */
export function SeedShop({
  garden,
  busy,
  number,
  failed,
  onBuy,
  onGems,
}: {
  garden: MyGarden;
  busy: string | null;
  number: (n: number) => string;
  failed?: string | null;
  onBuy: (kind: GardenKey, pay: GardenPay) => void;
  /** The gem balance after a potion was bought here. */
  onGems: (gewher: number) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const held = new Set(garden.things.map((x) => x.kind));
  return (
    <View style={styles.shop} testID="garden-seed-shop">
      <Keeper who="hamo">
        <Text style={[styles.sub, dir.text, { color: colors.textSecondary }]}>{t('garden.shop.sub')}</Text>
        {hasUnlocked(garden.days, 'shop') ? null : (
          <Text style={[styles.sub, dir.text, { color: colors.textSecondary }]} testID="garden-shop-starter">
            {t('garden.shop.starter')}
          </Text>
        )}
      </Keeper>
      <View style={[styles.purse, { flexDirection: dir.row }]}>
        <Icon name="gem" size={18} />
        <Text style={[styles.purseText, { color: colors.textPrimary }]}>{t('garden.gems', { count: number(garden.gewher) })}</Text>
        {garden.zerBuys ? (
          <>
            <Icon name="coin" size={18} style={styles.purseNext} />
            <Text style={[styles.purseText, { color: colors.textPrimary }]}>{t('garden.zer', { count: number(garden.zer) })}</Text>
          </>
        ) : null}
      </View>
      {failed ? (
        <Text style={[styles.about, dir.text, { color: colors.danger }]} accessibilityRole="alert" testID="garden-shop-failed">
          {failed}
        </Text>
      ) : null}
      {GROUPS.map((group) => (
        <View key={group.use} style={styles.group}>
          <Text style={[styles.groupTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
            {t(group.title)}
          </Text>
          <Text style={[styles.sub, dir.text, { color: colors.textSecondary }]}>{t(group.sub)}</Text>
          {group.use === 'decoration' && garden.zerBuys ? <Text style={[styles.sub, dir.text, { color: colors.textSecondary }]}>{t('garden.shop.orZer')}</Text> : null}
          {group.families
            .filter((f) => f !== 'rare' || garden.zerBuys)
            .map((family) => {
              const keys = GARDEN_KEYS.filter((k) => GARDEN_KINDS[k].family === family && gardenUse(k) === group.use && onShelf(k, garden.days) && soldOn(k, garden.today));
              if (keys.length === 0) return null;
              return (
                <View key={family} style={styles.section}>
                  <Text style={[styles.family, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
                    {familyName(t, family)}
                  </Text>
                  {keys.map((key) => {
                    const kind = GARDEN_KINDS[key];
                    const named = kindNamed(t, key);
                    const keepsake = family === 'keepsake';
                    const purse = kind.currency === 'zer' ? garden.zer : garden.gewher;
                    const short = Math.max(0, kind.price - purse);
                    // Standing or in the shed, as the server counts them.
                    const owned = garden.things.filter((x) => x.kind === key).length;
                    const most = GARDEN_MOST[key];
                    const enough = owned >= most;
                    const inZer = garden.zerBuys ? zerPriceOf(key) : null;
                    const zerShort = inZer === null ? 0 : Math.max(0, inZer - garden.zer);
                    return (
                      <View key={key} style={[styles.item, { flexDirection: dir.row, backgroundColor: colors.surface }]} testID={`garden-shop-${key}`}>
                        <Image source={pictureOf(grownPictureOf(key))} style={styles.picture} resizeMode="contain" accessibilityIgnoresInvertColors />
                        <View style={styles.words}>
                          <Text style={[styles.name, dir.text, { color: colors.textPrimary }]}>{named.name}</Text>
                          {named.meaning ? <Text style={[styles.meaning, dir.text, { color: colors.textSecondary }]}>{named.meaning}</Text> : null}
                          <Text style={[styles.about, dir.text, { color: colors.textSecondary }]}>{keepsake ? t(EARNED_BY[key as KeepsakeKey]) : kindAbout(t, key)}</Text>
                          {!keepsake && kind.drops > 0 ? <Text style={[styles.about, dir.text, { color: colors.textSecondary }]}>{t('garden.shop.drops', { count: number(kind.drops) })}</Text> : null}
                          {!keepsake ? (
                            <Text style={[styles.about, dir.text, { color: enough ? colors.textPrimary : colors.textSecondary }]} testID={`garden-owned-${key}`}>
                              {enough ? t('garden.shop.enough') : t('garden.shop.owned', { count: number(owned), most: number(most) })}
                            </Text>
                          ) : null}
                          {kind.yields > 0 ? (
                            <View style={[styles.yield, { flexDirection: dir.row, backgroundColor: colors.accentSoft }]}>
                              <Icon name="gem" size={14} />
                              <Text style={[styles.yieldText, { color: colors.textPrimary }]}>{t('garden.daily.chip', { count: number(kind.yields) })}</Text>
                            </View>
                          ) : null}
                        </View>
                        {keepsake ? (
                          <Text style={[styles.earned, { color: held.has(key) ? colors.success : colors.textSecondary }]}>{held.has(key) ? t('garden.keepsake.held') : t('garden.keepsake.earn')}</Text>
                        ) : (
                          <View style={styles.prices}>
                            <ClayButton
                              label={number(kind.price)}
                              icon={kind.currency === 'zer' ? 'coin' : 'gem'}
                              size="compact"
                              tone={short === 0 && !enough ? 'primary' : 'neutral'}
                              variant={short === 0 && !enough ? 'solid' : 'outline'}
                              busy={busy === `buy:${key}`}
                              disabled={short > 0 || enough}
                              whyDisabled={
                                enough
                                  ? t('garden.shop.enough')
                                  : kind.currency === 'zer'
                                    ? t('garden.shop.shortZer', { count: number(short) })
                                    : // Gems are never bought: when they are short, the way to more is learning.
                                      t('gems.short', { count: number(short) })
                              }
                              accessibilityLabel={
                                kind.currency === 'zer'
                                  ? t('garden.shop.buyNamedZer', { name: named.name, price: number(kind.price) })
                                  : t('garden.shop.buyNamedGems', { name: named.name, price: number(kind.price) })
                              }
                              onPress={() => onBuy(key, kind.currency === 'zer' ? 'zer' : 'gewher')}
                              testID={`garden-buy-${key}`}
                            />
                            {inZer !== null ? (
                              <ClayButton
                                label={number(inZer)}
                                icon="coin"
                                size="compact"
                                tone={short > 0 && zerShort === 0 && !enough ? 'primary' : 'neutral'}
                                variant={short > 0 && zerShort === 0 && !enough ? 'solid' : 'outline'}
                                busy={busy === `buy:${key}:zer`}
                                disabled={zerShort > 0 || enough}
                                whyDisabled={enough ? t('garden.shop.enough') : t('garden.shop.shortZer', { count: number(zerShort) })}
                                accessibilityLabel={t('garden.shop.buyNamedZer', { name: named.name, price: number(inZer) })}
                                onPress={() => onBuy(key, 'zer')}
                                testID={`garden-buy-${key}-zer`}
                              />
                            ) : null}
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              );
            })}
        </View>
      ))}
      <PotionShelf gewher={garden.gewher} number={number} onGems={onGems} />
      {/* Rules that hold whatever is bought, so nobody wonders whether something can die. */}
      <Text style={[styles.about, dir.text, { color: colors.textSecondary }]}>{t('garden.shop.note')}</Text>
    </View>
  );
}

/** Potions for lessons, bought with gems up to a full shelf; the count is the server's, read when the shop opens. */
function PotionShelf({ gewher, number, onGems }: { gewher: number; number: (n: number) => string; onGems: (gewher: number) => void }): React.JSX.Element {
  const { t } = useI18n();
  const { client } = useAuth();
  const { colors } = useTheme();
  const dir = useDirection();
  const [potions, setPotions] = useState<number | null>(null);
  const [buying, setBuying] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    void readPotions(client).then((n) => {
      if (live.current && n !== null) setPotions(n);
    });
    return () => {
      live.current = false;
    };
  }, [client]);

  const buy = async (): Promise<void> => {
    setBuying(true);
    setSaid(null);
    const res = await buyPotion(client);
    if (!live.current) return;
    setBuying(false);
    if (!res.ok) {
      setSaid(describeError(res.error, t));
      return;
    }
    haptic('correct');
    playSound('reward');
    setPotions(res.potions);
    onGems(res.gewher);
    setSaid(t('garden.shop.potionBought'));
  };

  const full = potions !== null && potions >= POTION_CAP;
  const short = Math.max(0, POTION_GEWHER - gewher);
  return (
    <View style={styles.group}>
      <Text style={[styles.groupTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('garden.shop.lessons')}
      </Text>
      <View style={[styles.item, { flexDirection: dir.row, backgroundColor: colors.surface }]} testID="garden-shop-potion">
        <View style={styles.picture}>
          <PotionFlask size={52} />
        </View>
        <View style={styles.words}>
          <Text style={[styles.name, dir.text, { color: colors.textPrimary }]}>{t('potions.name')}</Text>
          <Text style={[styles.about, dir.text, { color: colors.textSecondary }]}>{t('potions.does')}</Text>
          {potions !== null ? (
            <Text style={[styles.about, dir.text, { color: colors.textSecondary }]}>{t('garden.shop.potionHeld', { count: number(potions), most: number(POTION_CAP) })}</Text>
          ) : null}
        </View>
        <ClayButton
          label={number(POTION_GEWHER)}
          icon="gem"
          size="compact"
          tone={!full && short === 0 ? 'primary' : 'neutral'}
          variant={!full && short === 0 ? 'solid' : 'outline'}
          busy={buying}
          disabled={potions === null || full || short > 0}
          whyDisabled={potions === null ? undefined : full ? t('garden.shop.potionFull') : t('garden.shop.short', { count: number(short) })}
          accessibilityLabel={t('garden.shop.buyPotion', { price: number(POTION_GEWHER) })}
          onPress={() => void buy()}
          testID="garden-buy-potion"
        />
      </View>
      {said ? (
        <Text style={[styles.about, dir.text, { color: colors.textPrimary }]} accessibilityLiveRegion="polite">
          {said}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shop: { gap: spacing.md },
  group: { gap: spacing.sm, marginTop: spacing.sm },
  groupTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  yield: { alignSelf: 'flex-start', alignItems: 'center', gap: spacing.xs, paddingVertical: 2, paddingHorizontal: spacing.sm, borderRadius: radii.pill, marginTop: 2 },
  yieldText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  sub: { fontSize: typography.sizes.text },
  purse: { alignItems: 'center', gap: spacing.xs },
  purseText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  purseNext: { marginStart: spacing.sm },
  prices: { gap: spacing.xs, alignItems: 'stretch' },
  section: { gap: spacing.sm },
  family: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, marginTop: spacing.sm },
  item: { alignItems: 'center', gap: spacing.ms, padding: spacing.ms, borderRadius: radii.lg },
  picture: { width: 56, height: 56 },
  words: { flex: 1, gap: 2 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  meaning: { fontSize: typography.sizes.text },
  about: { fontSize: typography.sizes.text },
  earned: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium, maxWidth: 110, textAlign: 'center' },
});
