import { RecordingPresets, type RecordingOptions } from 'expo-audio';
import { CHAT_VOICE_BITS_PER_SECOND } from '@kurda/shared';

/**
 * How a voice is recorded: one channel at 48 kbit/s, which keeps every consonant clear and makes a file about a third
 * the size of the package's own preset, so it is sent sooner and costs less to keep. Still .m4a (audio/mp4).
 */
export const SPEECH: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  // How loud each moment is, for the bars a voice is drawn as.
  isMeteringEnabled: true,
  bitRate: 48_000,
  web: { mimeType: 'audio/webm', bitsPerSecond: 48_000 },
};

/** A voice message in a chat: heard once or twice and often sent, so lighter still, with every word as clear on a phone. */
export const CHAT_SPEECH: RecordingOptions = {
  ...SPEECH,
  bitRate: CHAT_VOICE_BITS_PER_SECOND,
  web: { mimeType: 'audio/webm', bitsPerSecond: CHAT_VOICE_BITS_PER_SECOND },
};
