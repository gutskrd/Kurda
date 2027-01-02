import { useEffect, useRef, useState } from 'react';
import { giftQuantity } from '@kurda/shared';
import { StyleSheet, View } from 'react-native';
import { Picture } from '../theme/Picture';
import { Text } from '../theme/Text';
import { useAuth } from '../auth/AuthContext';
import { assetUrl } from '../api/env';
import { radii, spacing, typography } from '../theme/tokens';
import { sectionLabel } from '../theme/fonts';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import { countedName } from '../gifts/quantity';
import { markGiftsSeen, receivedGifts, type ReceivedGift } from './gifts';
import { giftsSeen, giftsWereOpened } from './useUnseenGifts';
import { useDirection } from '../reports/direction';

/**
 * What people have sent you, at the top of the Shop's Yours side, each with how many of it came ("6 × Çay"). Reading
 * the list is opening them, so it marks them seen (otherwise the badge would never clear). Renders nothing when nobody
 * has sent anything, rather than an empty heading; `onRead` hears how many there are, none when they could not be read.
 */
export function ReceivedGifts({ onRead }: { onRead?: (count: number) => void } = {}): React.JSX.Element | null {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  // The picture on the side the language starts from; an item's name read in its own direction.
  const dir = useDirection();
  const [gifts, setGifts] = useState<ReceivedGift[] | null>(null);
  // Told once per read, without the read waiting on whoever listens.
  const told = useRef(onRead);
  useEffect(() => {
    told.current = onRead;
  });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await receivedGifts(client);
      if (cancelled) return;
      told.current?.(res.ok ? res.data.gifts.length : 0);
      if (!res.ok) return;
      setGifts(res.data.gifts);
      if (res.data.unseen > 0) {
        // The badge clears as the list shows; the count read after the mark is the truth, whether it took or not.
        giftsSeen('all');
        await markGiftsSeen(client);
        giftsWereOpened();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client]);

  if (!gifts || gifts.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <Text style={[styles.heading, dir.text, { color: colors.textSecondary }]}>{t('shop.yourGifts')}</Text>
      {gifts.map((g) => {
        const art = assetUrl(g.assetUrl);
        return (
          <View
            key={g.id}
            style={[
              styles.row,
              {
                flexDirection: dir.row,
                backgroundColor: colors.glassFill,
                // An unopened one is worth pointing at, once: in the ink, as anything new is (gold is for what is
                // earned).
                borderColor: g.seenAt ? colors.glassBorder : colors.primary,
              },
            ]}
          >
            <View style={[styles.thumb, { backgroundColor: colors.controlTrack }]}>
              {art ? (
                <Picture uri={art} shown={(THUMB * 16) / 9} style={styles.art} />
              ) : (
                <Icon name="gift" size={20} color={colors.textSecondary} />
              )}
            </View>
            <View style={styles.main}>
              <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
                {countedName(g.name, giftQuantity(g), t, locale)}
              </Text>
              <Text style={[styles.from, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
                {g.from ? t('gift.from', { name: g.from.displayName?.trim() || g.from.username }) : t('gift.fromMember')}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** A gift's picture in its row, which shows the middle of a wide one. */
const THUMB = 44;

const styles = StyleSheet.create({
  // The Shop's inbox already sits inside the screen's margins, so no second inset.
  wrap: { paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.xs },
  heading: { ...sectionLabel },
  row: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  // The row's corner less its padding, as the picture sits in that corner.
  thumb: { width: THUMB, height: THUMB, borderRadius: radii.md - spacing.sm, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  art: { width: '100%', height: '100%' },
  main: { flex: 1 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  from: { fontSize: typography.sizes.text },
});
