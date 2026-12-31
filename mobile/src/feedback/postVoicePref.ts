import { deviceSwitch } from './devicePref';

/**
 * Settings → Sounds: whether the voice of a post starts by itself where the reader stops (feed/voice/usePostVoice.ts).
 * Off, it waits for a tap. On by default and kept per device, like Sounds (soundPref.ts).
 */
const postVoices = deviceSwitch('hevalo_post_voices');

export const loadPostVoicePref = postVoices.load;
export const setPostVoices = postVoices.set;
export const usePostVoicePref = postVoices.useSwitch;
