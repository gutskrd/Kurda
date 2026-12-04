/**
 * A username as people write it, "@name", kept in one piece in any language: in a right-to-left line a bare "@" would
 * otherwise jump to the far end ("name@"). The handle is isolated left to right, so it reads the same in Soranî or Arabic.
 */
export function atHandle(username: string): string {
  return `⁦@${username}⁩`;
}
