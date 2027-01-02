/** Pictures from the internet for component tests: react-native's own image, which the test page can draw, load and fail. */
import { Image as Plain, type ImageProps, type ImageStyle, type StyleProp } from 'react-native';

interface Props extends Omit<ImageProps, 'source'> {
  source: string;
  contentFit?: 'cover' | 'contain';
  transition?: unknown;
  cachePolicy?: unknown;
  recyclingKey?: unknown;
  placeholder?: { uri: string } | null;
  placeholderContentFit?: unknown;
  style?: StyleProp<ImageStyle>;
}

export function Image({ source, contentFit, transition: _transition, cachePolicy: _cachePolicy, recyclingKey: _recyclingKey, placeholder: _placeholder, placeholderContentFit: _placeholderFit, ...rest }: Props): React.JSX.Element {
  return <Plain {...rest} source={{ uri: source }} resizeMode={contentFit} />;
}
Image.prefetch = async (uris: string | string[]): Promise<boolean> => {
  await Promise.all([uris].flat().map((uri) => Plain.prefetch?.(uri)));
  return true;
};
Image.configureCache = (): void => {};
Image.clearMemoryCache = async (): Promise<boolean> => true;
