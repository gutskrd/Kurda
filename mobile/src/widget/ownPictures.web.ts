/** The web build has no widget and no files, so a picture's name is its address and nothing is kept (ownPictures.ts is the phone's). */

export async function keepOwnPicture(uri: string): Promise<string | null> {
  return uri;
}

export async function ownPictureUri(name: string): Promise<string | null> {
  return name;
}

export async function ownPictureData(_name: string): Promise<`data:image/jpeg;base64,${string}` | null> {
  return null;
}

export async function dropOwnPictures(_names: readonly string[]): Promise<void> {}
