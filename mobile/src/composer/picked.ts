/** A picture somebody picked or took, before it is kept and uploaded; its size when the picker or camera says it. */
export interface PickedPicture {
  uri: string;
  contentType: string;
  width?: number;
  height?: number;
  /** Its file's size, where the picker says it. */
  bytes?: number;
  /** What it shows, where the app knows. */
  altText?: string;
}

/** The type a picture's file most likely is; the server reads the bytes and decides. */
export function typeOf(uri: string): string {
  const ext = /\.([a-z0-9]+)(?:\?|$)/i.exec(uri)?.[1]?.toLowerCase();
  if (ext === 'gif') return 'image/gif';
  return ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'application/octet-stream';
}
