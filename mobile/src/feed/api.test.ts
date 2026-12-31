import { describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '../api/client';
import { FIRST_HOME, SITE_ORIGIN, getFeed, getSaved, homePath, postUrl, savePost } from './api';

/** Enough of the client to record what a call asked for. */
function spyClient(): { client: ApiClient; get: ReturnType<typeof vi.fn>; post: ReturnType<typeof vi.fn> } {
  const get = vi.fn().mockResolvedValue({ ok: true, data: {} });
  const post = vi.fn().mockResolvedValue({ ok: true, data: {} });
  return { client: { get, post } as unknown as ApiClient, get, post };
}

describe('the wall’s calls', () => {
  it('asks for one page of the feed, and leaves out what was not chosen', async () => {
    const { client, get } = spyClient();
    await getFeed(client, { section: 'gotin', kind: 'helbest', limit: 20, offset: 40 });
    expect(get).toHaveBeenCalledWith('/feed?section=gotin&kind=helbest&limit=20&offset=40');

    // A null kind is "no kind", not `kind=null` — the server would refuse that.
    await getFeed(client, { section: 'all', kind: null });
    expect(get).toHaveBeenLastCalledWith('/feed?section=all');

    await getFeed(client);
    expect(get).toHaveBeenLastCalledWith('/feed');
  });

  it('asks for Home where the last pages ended, and names an order only when one was chosen', () => {
    // The first questions the app asks as it opens are Home’s first pages, to the letter.
    expect(homePath({ scope: 'all', section: 'all', kind: null })).toBe(FIRST_HOME);
    expect(homePath({ scope: 'following', section: 'dimen', kind: 'mim', sort: 'popular', period: 'week', cursor: 'abc' })).toBe('/home?scope=following&section=dimen&kind=mim&sort=popular&period=week&cursor=abc');
    // Days come between the posts of For You alone, as it stands; its later pages ask for them too.
    expect(homePath({ scope: 'all', section: 'all', kind: null, cursor: 'abc' })).toBe('/home?scope=all&section=all&cursor=abc&days=1');
    // A range means something only to an order that ranks.
    expect(homePath({ scope: 'all', section: 'all', kind: null, sort: 'oldest', period: 'week' })).toBe('/home?scope=all&section=all&sort=oldest');
  });

  it('saves the post it was given or lets it go, on either half of the wall', async () => {
    const { client, post } = spyClient();
    await savePost(client, { targetType: 'library', id: 'abc' }, true);
    expect(post).toHaveBeenCalledWith('/posts/library/abc/bookmark', { on: true }, { repeatable: true });
    await savePost(client, { targetType: 'image', id: 'xyz' }, false);
    expect(post).toHaveBeenLastCalledWith('/posts/image/xyz/bookmark', { on: false }, { repeatable: true });
  });

  it('pages the saved list', async () => {
    const { client, get } = spyClient();
    await getSaved(client, { limit: 20, offset: 20 });
    expect(get).toHaveBeenCalledWith('/me/saved?limit=20&offset=20');
  });

  /**
   * A shared link must be absolute and point at the real site, which writes the post's title, author and picture
   * into the page head so a pasted link unfurls.
   */
  it('shares an absolute link to the site, not a bare path', () => {
    expect(postUrl({ href: '/app/library/123' })).toBe(`${SITE_ORIGIN}/app/library/123`);
    expect(postUrl({ href: '/app/dimen/456' })).toMatch(/^https:\/\//);
  });
});
