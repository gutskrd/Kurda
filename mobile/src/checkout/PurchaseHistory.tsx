import { useCallback, useEffect, useState } from 'react';
import { plusPlanForProduct, type PurchaseHistoryView, type SubscriptionReceiptView, type ZerReceiptView } from '@kurda/shared';
import { describeError, isMaintenance } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { formatDay, formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { SettingsNote, SettingsNotRead, SettingsRow, SettingsSection } from '../settings/list';
import { SkeletonList } from '../theme/Skeleton';
import { EmptyState } from '../theme/EmptyState';

/**
 * Purchase history (GET /me/iap/receipts): the account's own subscriptions to Hevalo+ and the Zêr packs it bought, each
 * with its day and where it stands, newest first. Receipts and refunds are the app store's to give, which it says.
 */

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

const PLAN_NAME: Record<SubscriptionReceiptView['plan'], TranslationKey> = {
  yearly: 'plus.plan.yearly',
  halfyear: 'plus.plan.halfyear',
  monthly: 'plus.plan.monthly',
  family: 'plus.plan.family',
};

/** Where a subscription stands, in a few words: when it renews or ends, a payment being retried, or how it ended. */
function subscriptionLine(sub: SubscriptionReceiptView, t: Translate, day: (iso: string | null) => string): string {
  switch (sub.state) {
    case 'active':
      return sub.autoRenews ? t('plus.member.renews', { date: day(sub.expiresAt) }) : t('plus.member.ends', { date: day(sub.expiresAt) });
    case 'canceled':
      return t('plus.member.ends', { date: day(sub.expiresAt) });
    case 'grace':
      return t('checkout.history.retrying');
    case 'on_hold':
      return t('checkout.history.paused');
    case 'pending':
      return t('checkout.history.waiting');
    case 'revoked':
      return t('checkout.history.refunded');
    default:
      return t('checkout.history.ended');
  }
}

const RECEIPT_STATUS: Partial<Record<ZerReceiptView['status'], TranslationKey>> = { held: 'checkout.history.held', refunded: 'checkout.history.refunded' };

export function PurchaseHistory(): React.JSX.Element {
  const { client } = useAuth();
  const { t, locale } = useI18n();
  const [history, setHistory] = useState<PurchaseHistoryView | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const load = useCallback(() => {
    setFailed(null);
    void client.get<PurchaseHistoryView>('/me/iap/receipts').then((res) => {
      if (res.ok) setHistory({ receipts: res.data.receipts ?? [], subscriptions: res.data.subscriptions ?? [] });
      else if (!isMaintenance(res.error)) setFailed(describeError(res.error, t));
    });
  }, [client, t]);
  useEffect(load, [load]);

  if (!history) return failed ? <SettingsNotRead failed={failed} retry={load} /> : <SkeletonList count={3} avatar={false} />;
  const day = (iso: string | null) => (iso ? formatDay(new Date(iso), locale) : '');
  const { receipts, subscriptions } = history;
  if (receipts.length === 0 && subscriptions.length === 0) {
    return (
      <EmptyState scene="hedgehog" title={t('checkout.history.empty')} />
    );
  }
  return (
    <>
      {subscriptions.length > 0 ? (
        <SettingsSection first title={t('profile.premium')}>
          {subscriptions.map((sub) => (
            <SettingsRow
              key={`${sub.platform}-${sub.productId}-${sub.startedAt}`}
              icon="crown"
              title={t(PLAN_NAME[plusPlanForProduct(sub.productId) ?? sub.plan])}
              subtitle={subscriptionLine(sub, t, day)}
              value={day(sub.startedAt)}
              testID="purchase-plan"
            />
          ))}
        </SettingsSection>
      ) : null}
      {receipts.length > 0 ? (
        <SettingsSection first={subscriptions.length === 0} title="Zêr" footer={t('checkout.history.note')}>
          {receipts.map((receipt) => {
            const status = RECEIPT_STATUS[receipt.status];
            return (
              <SettingsRow
                key={`${receipt.platform}-${receipt.transactionId}`}
                icon="coin"
                title={t('shop.box.zer', { zer: formatNumber(receipt.zer, locale) })}
                subtitle={status ? t(status) : undefined}
                value={day(receipt.createdAt)}
                testID="purchase-pack"
              />
            );
          })}
        </SettingsSection>
      ) : (
        <SettingsNote>{t('checkout.history.note')}</SettingsNote>
      )}
    </>
  );
}
