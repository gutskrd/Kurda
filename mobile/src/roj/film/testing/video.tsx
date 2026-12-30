import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';

/**
 * A stand-in for the player of videos (expo-video): every player made is in `videos.made`, and a test says when one
 * moves, waits or comes to its end. What the app holds of one throws once it was let go of, as it does on a phone.
 */

interface Told {
  playingChange: { isPlaying: boolean };
  playToEnd: undefined;
  statusChange: { status: string };
}

export class FakeVideo {
  volume = 1;
  muted = false;
  loop = false;
  currentTime = 0;
  status = 'readyToPlay';
  playing = false;
  released = false;
  audioMixingMode = 'auto';
  bufferOptions = {};
  private readonly heard = new Map<keyof Told, Set<(e: never) => void>>();

  constructor(readonly uri: string) {}

  play(): void {
    this.tell('playingChange', { isPlaying: (this.playing = true) });
  }

  pause(): void {
    if (this.playing) this.tell('playingChange', { isPlaying: (this.playing = false) });
  }

  /** It comes to its end, as a phone says it: still first, then ended. */
  end(): void {
    this.pause();
    this.tell('playToEnd', undefined);
  }

  break(): void {
    this.tell('statusChange', { status: (this.status = 'error') });
  }

  release(): void {
    this.released = true;
  }

  addListener<K extends keyof Told>(name: K, listener: (e: Told[K]) => void): { remove: () => void } {
    const all = this.heard.get(name) ?? new Set();
    all.add(listener as (e: never) => void);
    this.heard.set(name, all);
    return { remove: () => void all.delete(listener as (e: never) => void) };
  }

  private tell<K extends keyof Told>(name: K, e: Told[K]): void {
    for (const listener of [...(this.heard.get(name) ?? [])]) (listener as (e: Told[K]) => void)(e);
  }
}

export const videos = {
  made: [] as FakeVideo[],
  of: (uri: string): FakeVideo | undefined => videos.made.findLast((one) => one.uri === uri),
  reset: (): void => {
    videos.made = [];
  },
};

export function createVideoPlayer(source: { uri: string }): FakeVideo {
  const made = new FakeVideo(source.uri);
  videos.made.push(made);
  const held = (name: string | symbol): void => {
    if (made.released) throw new Error(`Cannot use a player that was let go of (${String(name)})`);
  };
  return new Proxy(made, {
    get: (of, name) => {
      held(name);
      const value: unknown = Reflect.get(of, name, of);
      return typeof value === 'function' ? value.bind(of) : value;
    },
    set: (of, name, value) => {
      held(name);
      return Reflect.set(of, name, value, of);
    },
  });
}

export function VideoView({ player, onFirstFrameRender }: { player: FakeVideo; onFirstFrameRender?: () => void }): ReactNode {
  useEffect(() => onFirstFrameRender?.(), [player, onFirstFrameRender]);
  return <View testID="video" accessibilityLabel={player.uri} />;
}
