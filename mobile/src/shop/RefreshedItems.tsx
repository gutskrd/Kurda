import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { shouldShowRefreshNotice, type RefreshedInventory } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';
import type { InventoryItem } from '../profile/cosmetics';
import { ClayButton } from '../theme/glass';
import { BottomSheet } from '../theme/BottomSheet';
import { SHEET_RANK, useSheetTurn } from '../theme/sheetTurns';
import { Icon } from '../theme/Icon';
import { radii, spacing, typography } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';

/**
 * Items whose art was redrawn (shared/src/cosmetics.ts). Owned items got new art in the same mood and stayed theirs,
 * and the owner is told so once; a purchase is final, so there is nothing to hand back.
 */

type Inventory = { items: InventoryItem[] } & Partial<RefreshedInventory>;

const getInventory = (client: ApiClient): Promise<ApiResult<Inventory>> => client.get('/me/inventory');
const markSeen = (client: ApiClient): Promise<ApiResult<{ seen: boolean }>> => client.post('/me/inventory/refreshed/seen');

/**
 * "We refreshed some backgrounds and icons; they're still yours", once. Mounted beside the screens, it asks the
 * inventory when the app opens and raises a small sheet when there is something unseen; closing it, however it is
 * closed, marks it seen on every device.
 */
export function RefreshedNotice(): React.JSX.Element | null {
  const { client, user, isGuest } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const who = user && !isGuest ? user.id : null;

  useEffect(() => {
    // A guest owns nothing from the shop, and the inventory is refused to one.
    if (!who) return;
    let active = true;
    void getInventory(client).then((res) => {
      if (active && res.ok && shouldShowRefreshNotice(res.data)) setOpen(true);
    });
    return () => {
      active = false;
    };
  }, [client, who]);

  const turn = useSheetTurn(SHEET_RANK.refreshed, open);

  const close = () => {
    setOpen(false);
    void markSeen(client);
  };

  return (
    <BottomSheet visible={turn} onClose={close} testID="refreshed-notice">
      <View style={styles.sheet}>
        <View style={[styles.badge, { backgroundColor: colors.controlTrack }]}>
          <Icon name="palette" size={28} tone="primary" />
        </View>
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('shop.refreshed.title')}
        </Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>{t('shop.refreshed.bodyKeep')}</Text>
        <ClayButton label={t('shop.refreshed.ok')} tone="primary" onPress={close} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.sm, alignItems: 'stretch', paddingBottom: spacing.sm },
  badge: { width: 56, height: 56, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  body: { fontSize: typography.sizes.text, lineHeight: 21, textAlign: 'center' },
});
