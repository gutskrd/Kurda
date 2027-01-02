import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ os: 'android', get: vi.fn() }));
vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return phone.os;
    },
  },
  TurboModuleRegistry: { get: phone.get },
}));

const { wakeGestures } = await import('./wakeGestures');

/** Node's own part, which this workspace's types do not describe. */
const FS = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ FS)) as { readFileSync(path: URL, encoding: 'utf8'): string };
const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('the gesture library’s own part on the phone', () => {
  beforeEach(() => {
    phone.get.mockClear();
  });

  it('is woken on Android, by the name the library gives it', () => {
    phone.os = 'android';
    wakeGestures();
    const [name] = phone.get.mock.calls[0]! as [string];
    expect(read('../../../../node_modules/react-native-gesture-handler/src/specs/NativeRNGestureHandlerModule.ts')).toContain(`getEnforcing<Spec>('${name}')`);
  });

  it('is left alone on an iPhone, whose pages need nothing of it', () => {
    phone.os = 'ios';
    wakeGestures();
    expect(phone.get).not.toHaveBeenCalled();
  });

  it('is awake before the first page is drawn', () => {
    const start = read('../../../index.ts');
    expect(start.indexOf('\nwakeGestures();')).toBeGreaterThan(0);
    expect(start.indexOf('\nwakeGestures();')).toBeLessThan(start.indexOf('\nregisterRootComponent(App);'));
  });
});
