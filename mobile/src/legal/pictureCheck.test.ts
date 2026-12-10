import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AlertButton, AlertOptions } from 'react-native';
import { memoryStore } from '../keyboard/deviceStore';
import type * as PictureCheck from './pictureCheck';

const native = vi.hoisted(() => ({ Platform: { OS: 'ios' }, Alert: { alert: vi.fn() } }));
vi.mock('react-native', () => native);
const links = vi.hoisted(() => ({ openLegal: vi.fn() }));
vi.mock('./links', () => links);

/** The real question, afresh as the app starts: the shared test setup agrees to every picture check. */
async function fresh(): Promise<typeof PictureCheck> {
  vi.resetModules();
  return vi.importActual<typeof PictureCheck>('./pictureCheck');
}

const t = (key: string) => key;

/** Answers the question the phone shows, by the button's text, or by closing it. */
function answer(reply: string): void {
  const [title, body, buttons, options] = native.Alert.alert.mock.calls.at(-1) as [string, string, AlertButton[], AlertOptions];
  expect([title, body]).toEqual(['pictures.check.title', 'pictures.check.body']);
  if (reply === 'dismiss') options.onDismiss?.();
  else buttons.find((b) => b.text === reply)?.onPress?.();
}

describe('the question before the first picture leaves the phone', () => {
  afterEach(() => {
    native.Alert.alert.mockReset();
    links.openLegal.mockReset();
    native.Platform.OS = 'ios';
    vi.unstubAllGlobals();
  });

  it('says an AI service checks pictures, and once allowed is not asked again', async () => {
    const { allowsPictureCheck, pictureCheckAllowed } = await fresh();
    const store = memoryStore();
    const first = allowsPictureCheck(t, store);
    await vi.waitFor(() => expect(native.Alert.alert).toHaveBeenCalledTimes(1));
    answer('pictures.check.allow');
    expect(await first).toBe(true);
    expect(await allowsPictureCheck(t, store)).toBe(true);
    expect(native.Alert.alert).toHaveBeenCalledTimes(1);
    expect(pictureCheckAllowed()).toBe(true);
    // the yes is kept on the phone for the next time the app starts
    expect(await (await fresh()).allowsPictureCheck(t, store)).toBe(true);
    expect(native.Alert.alert).toHaveBeenCalledTimes(1);
  });

  it('chooses no picture when told not now, closed, or read about first, and asks again next time', async () => {
    const { allowsPictureCheck, pictureCheckAllowed } = await fresh();
    const store = memoryStore();
    for (const reply of ['pictures.check.notNow', 'dismiss', 'pictures.check.read']) {
      const asked = allowsPictureCheck(t, store);
      await vi.waitFor(() => expect(native.Alert.alert).toHaveBeenCalled());
      answer(reply);
      expect(await asked).toBe(false);
      native.Alert.alert.mockClear();
    }
    expect(links.openLegal).toHaveBeenCalledWith('pictureChecks');
    expect(store.data.size).toBe(0);
    expect(pictureCheckAllowed()).toBe(false);
  });

  it('asks with the browser’s own question in the app’s web build', async () => {
    native.Platform.OS = 'web';
    const { allowsPictureCheck } = await fresh();
    const confirm = vi.fn(() => false);
    vi.stubGlobal('window', { confirm });
    const store = memoryStore();
    expect(await allowsPictureCheck(t, store)).toBe(false);
    confirm.mockReturnValue(true);
    expect(await allowsPictureCheck(t, store)).toBe(true);
    expect(confirm).toHaveBeenLastCalledWith('pictures.check.title\n\npictures.check.body');
    expect(native.Alert.alert).not.toHaveBeenCalled();
  });
});
