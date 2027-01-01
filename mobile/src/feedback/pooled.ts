import { Image } from 'react-native';
import { chimes } from '../../modules/hevalo-chime';
import { audioSessionState } from '../recording/audioSession';
import type { Player } from './sounds';

/** The name a packed file goes by on Android: as it stands, or the last part of where it lies. */
function nameOf(source: number): string | null {
  const uri = Image.resolveAssetSource(source)?.uri;
  if (!uri) return null;
  if (!uri.includes(':')) return uri;
  return uri.startsWith('file:///android_res/raw/') ? uri.slice(uri.lastIndexOf('/') + 1).replace(/\.\w+$/, '') : null;
}

/**
 * A short sound as Android's own pool plays it (modules/hevalo-chime); null where the phone has no such pool or the file
 * is not packed in the app, which is then played by a media player like any recording. Outside a listening page it is
 * silent on a silenced phone, as they are.
 */
export function pooled(source: number): Player | null {
  const name = chimes ? nameOf(source) : null;
  if (!chimes || !name || !chimes.has(name)) return null;
  const pool = chimes;
  pool.ready(name);
  const player: Player = {
    volume: 1,
    // Each time is heard from its start.
    seekTo: () => Promise.resolve(),
    play: () => pool.play(name, player.volume, audioSessionState() !== 'ambient'),
  };
  return player;
}
