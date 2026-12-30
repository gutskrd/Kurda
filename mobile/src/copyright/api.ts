import type { CounterNoticeReceipt, CounterNoticeRequest, MyCopyrightNoticesPage } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';

/** The copyright notices that took something of yours down, with whether each can still be answered. */
export const myCopyrightNotices = (client: ApiClient): Promise<ApiResult<MyCopyrightNoticesPage>> =>
  client.get<MyCopyrightNoticesPage>('/me/copyright/notices');

export const sendCounterNotice = (client: ApiClient, id: string, body: CounterNoticeRequest): Promise<ApiResult<CounterNoticeReceipt>> =>
  client.post<CounterNoticeReceipt>(`/me/copyright/notices/${id}/counter`, body);
