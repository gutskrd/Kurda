import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareOrCopy } from './shareOrCopy';

/* Handing something out: the device's share sheet where it has one, the clipboard where it has not. */

const TEXT = 'Look, I just finished a Kurdish lesson! Come learn with me on Hevalo 🍎';
const LINK = 'https://hevalo.test/win/lesson?l=en';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A device with a share sheet (a phone’s browser), answering as `share` does. */
function withSheet(share: (data: ShareData) => Promise<void>, writeText: (text: string) => Promise<void> = vi.fn(async () => undefined)): void {
  vi.stubGlobal('navigator', { ...navigator, share, clipboard: { writeText } });
}

/** A device with none (most desktops): only the clipboard. */
function withClipboard(writeText: (text: string) => Promise<void>): void {
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
}

describe('sharing or copying', () => {
  it('goes to the device’s sheet where there is one, as given', async () => {
    const share = vi.fn(async (_data: ShareData) => undefined);
    const writeText = vi.fn(async () => undefined);
    withSheet(share, writeText);
    expect(await shareOrCopy({ title: 'Hevalo', text: TEXT, url: LINK })).toBe('shared');
    expect(share).toHaveBeenCalledWith({ title: 'Hevalo', text: TEXT, url: LINK });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('does nothing more when the sheet is put away: that is a choice, not a failure', async () => {
    const writeText = vi.fn(async () => undefined);
    withSheet(async () => {
      throw new DOMException('dismissed', 'AbortError');
    }, writeText);
    expect(await shareOrCopy({ text: TEXT })).toBe('dismissed');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies when the sheet would not open', async () => {
    const writeText = vi.fn(async () => undefined);
    withSheet(async () => {
      throw new DOMException('refused', 'NotAllowedError');
    }, writeText);
    expect(await shareOrCopy({ text: TEXT })).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(TEXT);
  });

  it('copies the text and the link a line apart where there is no sheet, and a lone link as it is', async () => {
    const writeText = vi.fn(async () => undefined);
    withClipboard(writeText);
    expect(await shareOrCopy({ title: 'Hevalo', text: TEXT, url: LINK })).toBe('copied');
    expect(writeText).toHaveBeenLastCalledWith(`${TEXT}\n${LINK}`);
    expect(await shareOrCopy({ title: 'Rojda', url: LINK })).toBe('copied');
    expect(writeText).toHaveBeenLastCalledWith(LINK);
  });

  it('says so when neither could be done', async () => {
    withClipboard(async () => {
      throw new Error('NotAllowedError');
    });
    expect(await shareOrCopy({ text: TEXT })).toBe('failed');
    // And where the browser has no clipboard at all.
    vi.stubGlobal('navigator', { ...navigator });
    expect(await shareOrCopy({ text: TEXT })).toBe('failed');
  });
});
