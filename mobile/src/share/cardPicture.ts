import type { RefObject } from 'react';
import { Platform, type View } from 'react-native';
import type { PickedPicture } from '../composer/picked';

/** Taking a picture of something drawn on the screen, for a post to start with. A browser cannot. */
export const canPicture = Platform.OS !== 'web';

/** `view` as a picture file, said to be `altText` for people who cannot see it; null when the phone could not take one. */
export async function pictureOf(view: RefObject<View | null>, altText: string): Promise<PickedPicture | null> {
  if (!canPicture || !view.current) return null;
  try {
    const [{ ImageFormat, makeImageFromView }, FileSystem] = await Promise.all([import('@shopify/react-native-skia'), import('expo-file-system/legacy')]);
    const image = await makeImageFromView(view as RefObject<View>);
    if (!image) return null;
    const uri = `${FileSystem.cacheDirectory}hevalo-card-${Date.now().toString(36)}.jpg`;
    await FileSystem.writeAsStringAsync(uri, image.encodeToBase64(ImageFormat.JPEG, 92), { encoding: FileSystem.EncodingType.Base64 });
    return { uri, contentType: 'image/jpeg', width: image.width(), height: image.height(), altText };
  } catch {
    return null;
  }
}
