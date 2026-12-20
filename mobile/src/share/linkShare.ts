import { Platform, type ShareContent } from 'react-native';

/**
 * What the share sheet gets for a link with an optional line before it. iOS hands `url` to the chosen app beside the
 * text, so there the text leaves the link out or it arrives twice; Android passes on the text alone.
 */
export function linkShare(url: string, line?: string | null, os: string = Platform.OS): ShareContent {
  if (os === 'ios') return line ? { message: line, url } : { url };
  return { message: line ? `${line}\n${url}` : url };
}
