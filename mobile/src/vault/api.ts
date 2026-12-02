/**
 * The gift vault's reads and its one write (api/src/vault): what it holds and whether it opens, a sale of one kind's
 * oldest sellable units, and the sales a page at a time.
 */
import type { VaultSalesPage, VaultSellRequest, VaultSellResult, VaultView } from '@kurda/shared';
import { generateRequestId, type ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';

export function readVault(client: ApiClient): Promise<ApiResult<VaultView>> {
  return client.get<VaultView>('/me/vault');
}

/** `before` is the last sale of the page already shown. */
export function readVaultSales(client: ApiClient, before?: string | null): Promise<ApiResult<VaultSalesPage>> {
  return client.get<VaultSalesPage>(before ? `/me/vault/sales?before=${encodeURIComponent(before)}` : '/me/vault/sales');
}

/** One sale; its key is made once per confirmed sale and kept for a retry, so it is paid once. */
export function sellGifts(client: ApiClient, request: VaultSellRequest): Promise<ApiResult<VaultSellResult>> {
  return client.post<VaultSellResult>('/me/vault/sell', request);
}

export function newSaleKey(): string {
  return `vault-${generateRequestId()}`;
}
