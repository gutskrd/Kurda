/** What became of a share: sent to the device's sheet, copied instead, dismissed, or neither was possible. */
export type ShareOutcome = 'shared' | 'copied' | 'dismissed' | 'failed';

/**
 * Offers something through the device's share sheet, or copies its text and link, a line apart, where there is none.
 * Closing the sheet is a choice, so nothing more is done; only a sheet that would not open falls back to copying.
 */
export async function shareOrCopy(data: Pick<ShareData, 'title' | 'text' | 'url'>): Promise<ShareOutcome> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (e) {
      if ((e as { name?: unknown } | null)?.name === 'AbortError') return 'dismissed';
    }
  }
  try {
    await navigator.clipboard.writeText([data.text, data.url].filter(Boolean).join('\n'));
    return 'copied';
  } catch {
    return 'failed';
  }
}
