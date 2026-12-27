import { Platform } from 'react-native';
import { APP_GROUP } from './contract';

/**
 * The pictures somebody puts on their own window (window.ts), kept as small square files on this phone and sent nowhere:
 * on iPhone in the folder the app shares with its widget, on Android among the app's own files.
 */

const FOLDER = 'window';
/** The window's side on the densest phone, in pixels: a widget may not show a picture much larger than itself. */
const SIDE = 600;

async function folder() {
  const { Directory, File, Paths } = await import('expo-file-system');
  const root = Platform.OS === 'ios' ? Paths.appleSharedContainers[APP_GROUP] : Paths.document;
  if (!root) throw new Error('no folder shared with the widget');
  const kept = new Directory(root, FOLDER);
  return { kept, file: (name: string) => new File(kept, name) };
}

/** Keeps a small copy of a picked picture and gives its name, or null when it could not. */
export async function keepOwnPicture(uri: string): Promise<string | null> {
  try {
    const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
    const { File } = await import('expo-file-system');
    const work = ImageManipulator.manipulate(uri);
    work.resize({ width: SIDE, height: SIDE });
    const made = await work.renderAsync();
    const saved = await made.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
    made.release();
    work.release();
    const { kept, file } = await folder();
    kept.create({ intermediates: true, idempotent: true });
    const name = `${Date.now()}.jpg`;
    await new File(saved.uri).copy(file(name));
    return name;
  } catch {
    return null;
  }
}

/** Where a kept picture is, for the app to show. */
export async function ownPictureUri(name: string): Promise<string | null> {
  try {
    return (await folder()).file(name).uri;
  } catch {
    return null;
  }
}

/** A kept picture's bytes in the text form Android's widget takes a picture in; null when the file is gone. */
export async function ownPictureData(name: string): Promise<`data:image/jpeg;base64,${string}` | null> {
  try {
    return `data:image/jpeg;base64,${await (await folder()).file(name).base64()}`;
  } catch {
    return null;
  }
}

export async function dropOwnPictures(names: readonly string[]): Promise<void> {
  if (names.length === 0) return;
  try {
    const { file } = await folder();
    for (const name of names) if (file(name).exists) file(name).delete();
  } catch {
    // Left on the phone, shown nowhere.
  }
}
