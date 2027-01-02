// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ os: 'ios', tellers: [] as ((state: string) => void)[], configureCache: vi.fn(), clearMemoryCache: vi.fn(async () => true) }));

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return phone.os;
    },
  },
  AppState: { addEventListener: (_: string, tell: (state: string) => void) => void phone.tellers.push(tell) },
}));
vi.mock('expo-image', () => ({ Image: { configureCache: phone.configureCache, clearMemoryCache: phone.clearMemoryCache } }));

const { keepRoomForPictures } = await import('./pictureRoom');

describe('the room for pictures', () => {
  beforeEach(() => {
    phone.tellers.length = 0;
    vi.clearAllMocks();
  });

  it('is limited on an iPhone, and given back when Hevalo is left, not while a call or a notice lies over it', () => {
    phone.os = 'ios';
    keepRoomForPictures();
    expect(phone.configureCache).toHaveBeenCalledWith({ maxMemoryCost: 64 * 1024 * 1024 });
    phone.tellers.forEach((tell) => tell('inactive'));
    expect(phone.clearMemoryCache).not.toHaveBeenCalled();
    phone.tellers.forEach((tell) => tell('background'));
    expect(phone.clearMemoryCache).toHaveBeenCalledTimes(1);
  });

  it('is left to Android itself', () => {
    phone.os = 'android';
    keepRoomForPictures();
    expect(phone.configureCache).not.toHaveBeenCalled();
    expect(phone.tellers).toHaveLength(0);
  });
});
