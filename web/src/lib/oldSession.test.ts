import { afterEach, describe, expect, it, vi } from 'vitest';
import { forgetOldSession } from './oldSession';

/* A browser that was signed in while Hevalo was used in the browser. */

afterEach(() => {
  vi.unstubAllGlobals();
});

function server(): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('forgetOldSession', () => {
  it('ends the old session on the server and clears what it left, keeping what the site itself remembers', () => {
    const fetchMock = server();
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    localStorage.setItem('hevalo_draft_post', 'words');
    localStorage.setItem('hevalo_locale', 'ckb');
    localStorage.setItem('somebody-elses', 'kept');
    sessionStorage.setItem('hevalo_seen', '1');
    forgetOldSession();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toMatch(/\/auth\/logout$/);
    expect(JSON.parse(String(init.body))).toEqual({ refreshToken: 'r' });
    expect(Object.keys(localStorage).sort()).toEqual(['hevalo_locale', 'somebody-elses']);
    expect(sessionStorage).toHaveLength(0);
  });

  it('asks the server nothing when nobody was signed in here, or what is kept cannot be read', () => {
    const fetchMock = server();
    forgetOldSession();
    localStorage.setItem('hevalo_tokens', 'not json');
    forgetOldSession();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(localStorage.getItem('hevalo_tokens')).toBeNull();
  });
});
