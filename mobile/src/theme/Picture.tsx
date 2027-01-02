import { useState } from 'react';
import { Image, type ImageProps } from 'expo-image';
import { keepRoomForPictures } from './pictureRoom';

// As the first picture is shown, so that it costs the opening nothing.
keepRoomForPictures();

export interface PictureProps
  extends Omit<ImageProps, 'source' | 'contentFit' | 'resizeMode' | 'transition' | 'cachePolicy' | 'recyclingKey' | 'placeholder' | 'fadeDuration'> {
  uri: string;
  fit?: 'cover' | 'contain';
  /** A large picture fades in as it arrives; a small one, like a face in a list, is simply there. */
  fade?: boolean;
  /** The same picture small, where the server keeps one: what a tile shows, and what stands in elsewhere until the whole of it has come. */
  small?: string;
  tile?: boolean;
}

/** How long a large picture takes to fade in, in ms. */
const FADE_MS = 160;

/** The small pictures drawn so far. Only one that is on the phone already stands in for the whole, so nothing is fetched twice. */
const drawn = new Set<string>();

/**
 * A picture from the internet. It is kept in memory (`pictureRoom.ts` says how much on an iPhone, which keeps each at its
 * full size) and on the phone, and a row used again in a list never shows the last one's. Drawings that come with the app stay on react-native's Image.
 */
export function Picture({ uri, small, tile = false, fit = 'cover', fade = false, onLoad, onError, ...rest }: PictureProps): React.JSX.Element {
  // A small one that does not come gives way to the whole picture.
  const [missing, setMissing] = useState<string | null>(null);
  const reduced = tile && small && small !== missing ? small : null;
  return (
    <Image
      accessibilityIgnoresInvertColors
      {...rest}
      source={reduced ?? uri}
      placeholder={!tile && small && drawn.has(small) ? { uri: small } : null}
      placeholderContentFit={fit}
      onLoad={(event) => {
        if (reduced) drawn.add(reduced);
        onLoad?.(event);
      }}
      onError={(event) => {
        if (reduced) setMissing(reduced);
        else onError?.(event);
      }}
      contentFit={fit}
      transition={fade ? FADE_MS : null}
      cachePolicy="memory-disk"
      recyclingKey={uri}
    />
  );
}

/** Fetches pictures before they are shown, so a swipe or a scroll never meets an empty frame. */
export function fetchAhead(uris: readonly (string | null | undefined)[]): void {
  const wanted = uris.filter((uri): uri is string => !!uri);
  if (wanted.length > 0) void Image.prefetch(wanted, 'memory-disk').catch(() => false);
}
