/**
 * Whether a message from a web view was sent by `page`'s site. The iPhone names the sender by its whole address; Android
 * names only its site, "https://hevalo.app", so asking for the whole address there hears nothing at all. The view is kept
 * on its page by `onShouldStartLoadWithRequest`, and a frame of another site inside it goes by its own name.
 */
export function namedAsSite(sender: string | undefined, page: string): boolean {
  return sender !== undefined && /^https:\/\/[^/?#]+$/.test(sender) && page.startsWith(`${sender}/`);
}
