import { Image, type ImageProps } from 'expo-image';

export interface PictureProps
  extends Omit<ImageProps, 'source' | 'contentFit' | 'resizeMode' | 'transition' | 'cachePolicy' | 'recyclingKey' | 'placeholder' | 'fadeDuration'> {
  uri: string;
  fit?: 'cover' | 'contain';
  /** A large picture fades in as it arrives; a small one, like a face in a list, is simply there. */
  fade?: boolean;
}

/** How long a large picture takes to fade in, in ms. */
const FADE_MS = 160;

/**
 * A picture from the internet. It is decoded at the size it is shown, kept in memory and on the phone, and a row used again
 * in a list never shows the last one's. Drawings that come with the app stay on react-native's Image.
 */
export function Picture({ uri, fit = 'cover', fade = false, ...rest }: PictureProps): React.JSX.Element {
  return <Image accessibilityIgnoresInvertColors {...rest} source={uri} contentFit={fit} transition={fade ? FADE_MS : null} cachePolicy="memory-disk" recyclingKey={uri} />;
}

/** Fetches pictures before they are shown, so a swipe or a scroll never meets an empty frame. */
export function fetchAhead(uris: readonly (string | null | undefined)[]): void {
  const wanted = uris.filter((uri): uri is string => !!uri);
  if (wanted.length > 0) void Image.prefetch(wanted, 'memory-disk').catch(() => false);
}
