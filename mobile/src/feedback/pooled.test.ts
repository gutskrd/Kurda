import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ packed: new Set<string>(), asked: [] as string[], uri: 'assets_sounds_correct1' as string | undefined }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' }, Image: { resolveAssetSource: () => (phone.uri ? { uri: phone.uri } : null) } }));
vi.mock('../../modules/hevalo-chime', () => ({
  chimes: {
    has: (name: string) => phone.packed.has(name),
    ready: (name: string) => void phone.asked.push(`ready ${name}`),
    play: (name: string, volume: number, evenSilent: boolean) => void phone.asked.push(`play ${name} ${volume} ${evenSilent ? 'always' : 'unless silenced'}`),
  },
}));
import { holdListening, resetAudioSession } from '../recording/audioSession';
import { pooled } from './pooled';

describe('a short sound in the phone’s own pool', () => {
  beforeEach(() => {
    phone.packed = new Set(['assets_sounds_correct1']);
    phone.asked = [];
    phone.uri = 'assets_sounds_correct1';
    resetAudioSession(() => Promise.resolve());
  });

  it('is read as it is made, and played as loud as it was set each time', async () => {
    const player = pooled(7)!;
    expect(phone.asked).toEqual(['ready assets_sounds_correct1']);
    await player.seekTo(0);
    player.play();
    player.volume = 0.5;
    player.play();
    expect(phone.asked.slice(1)).toEqual(['play assets_sounds_correct1 1 unless silenced', 'play assets_sounds_correct1 0.5 unless silenced']);
  });

  it('is heard on a silenced phone only while something is listened to', () => {
    const player = pooled(7)!;
    const letGo = holdListening();
    player.play();
    letGo();
    expect(phone.asked.at(-1)).toBe('play assets_sounds_correct1 1 always');
  });

  it('goes by its name where the phone gives the whole way to it', () => {
    phone.uri = 'file:///android_res/raw/assets_sounds_correct1.m4a';
    expect(pooled(7)).not.toBeNull();
    expect(phone.asked).toEqual(['ready assets_sounds_correct1']);
  });

  it('is left to a media player when it is not packed in the app', () => {
    phone.uri = 'http://localhost:8081/assets/sounds/correct-1.m4a';
    expect(pooled(7)).toBeNull();
    phone.uri = 'assets_sounds_other';
    expect(pooled(7)).toBeNull();
    phone.uri = undefined;
    expect(pooled(7)).toBeNull();
    expect(phone.asked).toEqual([]);
  });
});
