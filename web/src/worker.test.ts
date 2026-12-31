/**
 * What goes into a shared post's head. The risky part is `attr`: post text going into an HTML attribute, where a miss is
 * stored XSS in every preview of the link. The rest is about a preview reading well.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { winCardName, winCardNames, winCards, winLinkUrl } from '@kurda/shared';
import worker, { __test } from './worker';
import { SOURCES, SOURCE_ORDER } from './teaching/sources';

const { routeFor, attr, trim, previewOf, sitemap } = __test;

describe('which paths get a preview', () => {
  it('recognises a post and a picture', () => {
    const id = '11111111-2222-4333-8444-555555555555';
    expect(routeFor(`/app/library/${id}`)).toEqual({ api: `/library/posts/${id}`, kind: 'library' });
    expect(routeFor(`/app/dimen/${id}`)).toEqual({ api: `/images/${id}`, kind: 'image' });
    expect(routeFor(`/app/library/${id}/`)).not.toBeNull();
  });

  it('looks nothing up for a path that is not a post', () => {
    // The worker is not a proxy for whatever someone puts in the URL.
    for (const path of ['/', '/app/civak', '/app/users/x', '/assets/index.js', '/app/library']) {
      expect(routeFor(path), path).toBeNull();
    }
  });

  it('refuses an id that is not a UUID, however it is dressed up', () => {
    for (const bad of [
      '../../etc/passwd',
      'not-a-uuid',
      '11111111-2222-4333-8444-555555555555%20extra',
      '..%2f..%2fadmin',
      '11111111222243338444555555555555',
    ]) {
      expect(routeFor(`/app/library/${bad}`), bad).toBeNull();
    }
  });
});

describe('escaping', () => {
  it('closes every way out of an attribute', () => {
    expect(attr('"><script>alert(1)</script>')).toBe(
      '&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;',
    );
    expect(attr("' onmouseover='alert(1)")).toBe('&#39; onmouseover=&#39;alert(1)');
    // & first, or the escapes themselves become a way back out.
    expect(attr('&lt;script&gt;')).toBe('&amp;lt;script&amp;gt;');
  });

  it('leaves ordinary Kurdish text alone', () => {
    expect(attr('Çîrokek bi kurdî — helbest û gotin')).toBe('Çîrokek bi kurdî — helbest û gotin');
    expect(attr('چیرۆکێک بە کوردی')).toBe('چیرۆکێک بە کوردی');
  });
});

describe('trimming', () => {
  it('leaves a short line as it is', () => {
    expect(trim('A short title', 70)).toBe('A short title');
  });

  it('collapses the line breaks a poem is full of', () => {
    expect(trim('Lines break\n  where the poet\n\nput them', 70)).toBe('Lines break where the poet put them');
  });

  it('ends on a whole word, not mid-word', () => {
    const source = 'the quick brown fox jumps over the lazy dog';
    const out = trim(source, 20);
    expect(out.endsWith('…')).toBe(true);
    expect(out.length).toBeLessThanOrEqual(21);

    // What is left must be whole words from the start: "the quick brown fox", never "the quick brown f".
    const kept = out.slice(0, -1);
    expect(source.startsWith(kept)).toBe(true);
    expect(source[kept.length]).toBe(' ');
  });

  it('still cuts when there is no word boundary to cut on', () => {
    const out = trim('a'.repeat(60), 20);
    expect(out).toHaveLength(21); // 20 + the ellipsis.
  });
});

describe('what a preview says', () => {
  const author = { username: 'rojîn' };

  it('names the post and who wrote it', () => {
    const p = previewOf({ title: 'Helbesta çiya', body: 'Çiya bilind in.', author }, 'library')!;
    expect(p.title).toBe('Helbesta çiya · @rojîn');
    expect(p.description).toBe('Çiya bilind in.');
  });

  it('falls back to the byline for a picture, which usually has no title', () => {
    const p = previewOf({ caption: 'Li Hewlêrê', author, imageUrl: 'https://cdn.test/a.webp' }, 'image')!;
    expect(p.title).toBe('A picture on Hevalo · @rojîn');
    expect(p.description).toBe('Li Hewlêrê');
    expect(p.image).toBe('https://cdn.test/a.webp');
  });

  it('says something rather than nothing when a post has no words', () => {
    const p = previewOf({ title: 'Wêne', author }, 'image')!;
    expect(p.description).toContain('Hevalo');
  });

  it('claims no picture it cannot vouch for', () => {
    // An http:// or javascript: og:image is a request made by whoever opens the preview, not a picture.
    for (const bad of ['http://cdn.test/a.webp', 'javascript:alert(1)', '/relative.webp', '']) {
      expect(previewOf({ title: 'x', author, imageUrl: bad }, 'image')!.image, bad).toBeNull();
    }
  });

  it('survives a post that is missing everything', () => {
    const p = previewOf({}, 'library')!;
    expect(p.title).toBe('A post on Hevalo');
    expect(p.description).toContain('Hevalo');
    expect(p.image).toBeNull();
  });

  it('keeps a long title inside what a card will show', () => {
    const p = previewOf({ title: 'x'.repeat(200), author }, 'library')!;
    // The ellipsis and the byline are the only things past the cut.
    expect(p.title.length).toBeLessThan(90);
    expect(p.title.endsWith('· @rojîn')).toBe(true);
  });
});

describe('the sitemap', () => {
  const ORIGIN = 'https://hevalo.app';
  const ID = '11111111-2222-4333-8444-555555555555';
  const ID2 = '99999999-2222-4333-8444-555555555555';

  const serving = (pages: unknown[][]) => {
    let call = 0;
    return vi.fn(async () => {
      const posts = pages[call++] ?? [];
      return new Response(JSON.stringify({ posts }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
  };

  const xmlOf = async (res: Response) => await res.text();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** The pages about Hevalo itself are pages a search engine should find. */
  it('lists About, the FAQ, the alphabet, Privacy, Terms and Copyright', async () => {
    vi.stubGlobal('fetch', serving([[]]));
    const xml = await xmlOf(await sitemap('https://api.test', ORIGIN));
    for (const path of ['/about', '/faq', '/app/alphabet', '/privacy', '/terms', '/copyright']) {
      expect(xml, path).toContain(`<loc>https://hevalo.app${path}</loc>`);
    }
  });

  it('lists the static paths and every published post', async () => {
    vi.stubGlobal('fetch', serving([[{ id: ID, updatedAt: '2026-09-28T10:00:00.000Z' }]]));
    const xml = await xmlOf(await sitemap('https://api.test', ORIGIN));

    expect(xml).toContain('<loc>https://hevalo.app/</loc>');
    expect(xml).toContain('<loc>https://hevalo.app/app/games</loc>');
    expect(xml).toContain(`<loc>https://hevalo.app/app/library/${ID}</loc>`);
    // A date, not a timestamp: a sitemap lastmod is a day.
    expect(xml).toContain('<lastmod>2026-09-28</lastmod>');
  });

  it('is well-formed XML with the right content type', async () => {
    vi.stubGlobal('fetch', serving([[]]));
    const res = await sitemap('https://api.test', ORIGIN);

    expect(res.headers.get('content-type')).toContain('application/xml');
    const xml = await xmlOf(res);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
    expect(xml.endsWith('</urlset>')).toBe(true);
  });

  // The id goes straight into a URL, so anything that is not a UUID is dropped rather than escaped.
  it('drops anything whose id is not a UUID', async () => {
    vi.stubGlobal(
      'fetch',
      serving([[{ id: '../../etc/passwd' }, { id: 42 }, { id: null }, { id: ID }]]),
    );
    const xml = await xmlOf(await sitemap('https://api.test', ORIGIN));

    expect(xml).not.toContain('passwd');
    expect(xml).toContain(`/app/library/${ID}`);
    // The static paths plus the one good post.
    expect(xml.match(/<url>/g)).toHaveLength(__test.STATIC_PAGES.length + 1);
  });

  it('stops at a short page rather than asking for another', async () => {
    const fetchMock = serving([[{ id: ID }]]);
    vi.stubGlobal('fetch', fetchMock);
    await sitemap('https://api.test', ORIGIN);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('never asks for more than its page limit', async () => {
    const full = Array.from({ length: 100 }, () => ({ id: ID }));
    const fetchMock = serving([full, full, full, full, full, full, full]);
    vi.stubGlobal('fetch', fetchMock);
    await sitemap('https://api.test', ORIGIN);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  // Half a sitemap beats a 500, which a crawler can read as the whole site being down.
  it('still answers when the API does not', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down'); }));
    const res = await sitemap('https://api.test', ORIGIN);

    expect(res.status).toBe(200);
    const xml = await xmlOf(res);
    expect(xml).toContain('<loc>https://hevalo.app/</loc>');
    expect(xml.match(/<url>/g)).toHaveLength(__test.STATIC_PAGES.length);
  });

  it('omits lastmod rather than inventing one', async () => {
    vi.stubGlobal('fetch', serving([[{ id: ID2 }]]));
    const xml = await xmlOf(await sitemap('https://api.test', ORIGIN));
    expect(xml).toContain(`<url><loc>https://hevalo.app/app/library/${ID2}</loc></url>`);
  });
});

describe('what a page tells a search engine it is', () => {
  const { staticHead, previewHead, STATIC_PAGES, REPLACED } = __test;
  const head = (tags: ReadonlyArray<string | ''>) => tags.filter(Boolean).join('');

  // Index.html's canonical points at `/` and is served for every path, so each listed page needs its own.
  it('gives a page its own address, not the shell', () => {
    const url = 'https://hevalo.app/app/games';
    expect(head(staticHead(STATIC_PAGES[1]!, url))).toContain(`<link rel="canonical" href="${url}" />`);

    const post = 'https://hevalo.app/app/library/abc';
    const preview = { title: 'Helbest', description: 'Rêzek', image: null };
    expect(head(previewHead(preview, post))).toContain(`<link rel="canonical" href="${post}" />`);
  });

  // Previews read the first og:title, and the shell's generic one comes first, so every written tag replaces the shell's.
  it('replaces every tag it writes, so nothing is said twice', () => {
    const preview = { title: 'Helbest', description: 'Rêzek', image: 'https://cdn.test/a.jpg' };
    // Every meta the two heads write, whichever attribute names it.
    const written = head(previewHead(preview, 'https://hevalo.app/app/library/abc'))
      + head(staticHead(STATIC_PAGES[0]!, 'https://hevalo.app/'));
    for (const [, kind, name] of written.matchAll(/(property|name)="([^"]+)"/g)) {
      expect(REPLACED, `${name} is written but never removed`).toContain(`meta[${kind}="${name}"]`);
    }
    expect(REPLACED).toContain('title');
    expect(REPLACED).toContain('link[rel="canonical"]');
  });

  /** Four URLs in the sitemap that said the same thing were four duplicates. */
  it('says something different on each listed page', () => {
    const titles = STATIC_PAGES.map((p) => p.title);
    const descriptions = STATIC_PAGES.map((p) => p.description);
    expect(new Set(titles).size).toBe(STATIC_PAGES.length);
    expect(new Set(descriptions).size).toBe(STATIC_PAGES.length);
    for (const p of STATIC_PAGES) {
      expect(p.description.length, p.path).toBeGreaterThan(50);
      expect(p.description.length, p.path).toBeLessThanOrEqual(160);
    }
  });

  it('escapes a title into the tags it builds', () => {
    const preview = { title: 'a "quote" & <tag>', description: 'x', image: null };
    const written = head(previewHead(preview, 'https://hevalo.app/app/library/abc'));
    expect(written).not.toContain('<tag>');
    expect(written).toContain('&quot;quote&quot;');
  });
});

/** The teaching page as crawlers and previews read it: its own head, and an Article citing the page's studies. */
describe('the teaching page, for a search engine', () => {
  const { staticHead, jsonLd, STATIC_PAGES } = __test;
  const URL_ = 'https://hevalo.app/how-hevalo-teaches';
  const page = STATIC_PAGES.find((p) => p.path === '/how-hevalo-teaches')!;
  const head = () => staticHead(page, URL_).filter(Boolean).join('');
  interface Citation {
    '@type': string;
    url: string;
    author: unknown[];
    datePublished: string;
    pagination?: string;
    isPartOf: unknown;
  }
  interface ArticleLd {
    '@context': string;
    '@type': string;
    url: string;
    isPartOf: unknown;
    publisher: unknown;
    citation: Citation[];
  }
  const article = (): ArticleLd => {
    const m = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(head());
    expect(m, 'no JSON-LD in the head').not.toBeNull();
    return JSON.parse(m![1]!) as ArticleLd;
  };
  const cited = (url: string): Citation => article().citation.find((c) => c.url === url)!;

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is a listed page with a head of its own', () => {
    expect(page).toBeDefined();
    const written = head();
    expect(written).toContain('<title>How Hevalo teaches, and the research behind it</title>');
    expect(written).toContain(`<link rel="canonical" href="${URL_}" />`);
    expect(written).toContain('<meta property="og:type" content="article" />');
    expect(written).toContain('what it does not claim, and the studies to read');
  });

  it('is in the sitemap', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ posts: [] }))));
    const xml = await (await __test.sitemap('https://api.test', 'https://hevalo.app')).text();
    expect(xml).toContain(`<loc>${URL_}</loc>`);
  });

  it('describes itself as an article that cites every study on the page, in the page’s order', () => {
    const a = article();
    expect(a['@context']).toBe('https://schema.org');
    expect(a['@type']).toBe('Article');
    expect(a.url).toBe(URL_);
    expect(a.isPartOf).toEqual({ '@id': 'https://hevalo.app/#website' });
    expect(a.publisher).toEqual({ '@id': 'https://zagrosian.com/#organization' });
    expect(a.citation.map((c) => c.url)).toEqual(SOURCE_ORDER.map((id) => SOURCES[id].url));
    for (const c of a.citation) {
      expect(c['@type']).toBe('ScholarlyArticle');
      expect(c.author.length).toBeGreaterThan(0);
      expect(c.datePublished).toMatch(/^\d{4}$/);
    }
  });

  it('nests a journal paper in its issue, volume and journal', () => {
    const roediger = cited(SOURCES.roediger2006.url);
    expect(roediger.pagination).toBe('249–255');
    expect(roediger.isPartOf).toEqual({
      '@type': 'PublicationIssue',
      issueNumber: '3',
      isPartOf: {
        '@type': 'PublicationVolume',
        volumeNumber: '17',
        isPartOf: { '@type': 'Periodical', name: 'Psychological Science' },
      },
    });
    expect(roediger.author[0]).toEqual({ '@type': 'Person', familyName: 'Roediger', name: 'H. L. Roediger' });
  });

  it('does not call conference proceedings a journal', () => {
    const settles = cited(SOURCES.settlesMeeder2016.url);
    expect(settles.isPartOf).toEqual({ '@type': 'CreativeWork', name: 'Proceedings of ACL 2016' });
  });

  it('claims no date it does not have', () => {
    expect(article()).not.toHaveProperty('datePublished');
  });

  /** JSON is not HTML: a string holding </script> must not end the block early. */
  it('cannot be closed from inside a string', () => {
    const hostile = { name: '</script><script>alert(1)</script> & <!--' };
    const block = jsonLd(hostile);
    expect(block.indexOf('</script>')).toBe(block.length - '</script>'.length);
    expect(block).not.toContain('<!--');
    const body = block.slice('<script type="application/ld+json">'.length, -'</script>'.length);
    expect(JSON.parse(body)).toEqual(hostile);
  });

  it('leaves every other page a website with no data block of its own', () => {
    for (const p of STATIC_PAGES.filter((x) => x !== page)) {
      const written = staticHead(p, `https://hevalo.app${p.path}`).filter(Boolean).join('');
      expect(written, p.path).toContain('<meta property="og:type" content="website" />');
      expect(written, p.path).not.toContain('application/ld+json');
    }
  });
});

/**
 * A stale dictionary link got the app shell under the dictionary's `default-src 'none'`, a blank page with a 200.
 * Re-imports move page ranges, so stale links are normal.
 */
describe('a dictionary address with no page behind it', () => {
  const { ferheng } = __test;

  const shell = '<!doctype html><html><body><div id="root"></div><script src="/assets/index-x.js"></script></body></html>';
  const page = '<!doctype html><html lang="ku"><head><link rel="stylesheet" href="/ferheng/ferheng.css"></head><body>sêv</body></html>';
  const url = new URL('https://hevalo.app/ferheng/sa-sc/');
  const env = {
    ASSETS: { fetch: vi.fn(async () => new Response('<p>Ev rûpel nehat dîtin.</p>', { status: 200 })) },
  } as unknown as Parameters<typeof ferheng>[2];

  it('answers with the dictionary’s own 404, not the app shell', async () => {
    const res = await ferheng(new Response(shell, { status: 200 }), url, env, '/ferheng');
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('nehat dîtin');
  });

  it('keeps the dictionary’s security headers on its 404', async () => {
    // What the asset binding answers for a /ferheng/ address carries that path's `_headers` rules.
    const served = new Response(shell, {
      status: 200,
      headers: {
        'content-type': 'text/html',
        'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
        'x-frame-options': 'DENY',
        'x-content-type-options': 'nosniff',
        'cache-control': 'public, max-age=3600',
        etag: '"shell"',
      },
    });
    const res = await ferheng(served, url, env, '/ferheng');
    expect(res.status).toBe(404);
    expect(res.headers.get('content-security-policy')).toBe("default-src 'none'; frame-ancestors 'none'");
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    // The shell's caching and validators are not this page's.
    expect(res.headers.get('cache-control')).toBeNull();
    expect(res.headers.get('etag')).toBeNull();
  });

  it('leaves a real dictionary page exactly as it found it', async () => {
    const res = await ferheng(new Response(page, { status: 200 }), url, env, '/ferheng');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(page);
  });

  // Each language has its own 404, and an English page is not mistaken for the shell because it links another stylesheet.
  it('answers each language from its own folder', async () => {
    const english = page.replace('/ferheng/ferheng.css', '/dictionary/ferheng.css').replace('lang="ku"', 'lang="en"');
    const enUrl = new URL('https://hevalo.app/dictionary/sa-sc/');

    const kept = await ferheng(new Response(english, { status: 200 }), enUrl, env, '/dictionary');
    expect(kept.status).toBe(200);
    expect(await kept.text()).toBe(english);

    const missing = await ferheng(new Response(shell, { status: 200 }), enUrl, env, '/dictionary');
    expect(missing.status).toBe(404);
    expect(vi.mocked(env.ASSETS.fetch).mock.calls.at(-1)?.[0]).toMatchObject({
      url: 'https://hevalo.app/dictionary/404.html',
    });
  });

  /** A path that is neither belongs to the app, and is left alone. */
  it('claims only the dictionary paths', () => {
    const { dictionaryOf } = __test;
    expect(dictionaryOf('/ferheng/se/')).toBe('/ferheng');
    expect(dictionaryOf('/dictionary/se/')).toBe('/dictionary');
    expect(dictionaryOf('/app/library/abc')).toBeNull();
    // The bare path is the app's own route, not a page in either dictionary.
    expect(dictionaryOf('/dictionary')).toBeNull();
  });
});

/** A scanner's probe for a PHP script or secrets file gets a 404 without the asset binding, which answered with the shell and a 200. */
describe('a scanner’s probe', () => {
  const assets = vi.fn(async () => new Response('<!doctype html><div id="root"></div>', { status: 200, headers: { 'content-type': 'text/html' } }));
  const env = { ASSETS: { fetch: assets } } as unknown as Parameters<typeof worker.fetch>[1];
  const get = (path: string, method = 'GET') => worker.fetch(new Request(`https://hevalo.app${path}`, { method }), env);

  afterEach(() => assets.mockClear());

  it('is answered "not found" before the asset binding is asked', async () => {
    for (const path of ['/wp-login.php', '/.env', '/vendor/phpunit/src/Util/PHP/eval-stdin.php', '/index.php?s=x', '/cgi-bin/php-cgi', '/?-d+allow_url_include%3d1']) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      expect(res.headers.get('x-robots-tag'), path).toBe('noindex');
      expect(await res.text(), path).not.toContain('root');
    }
    expect((await get('/xmlrpc.php', 'POST')).status).toBe(404);
    expect(assets).not.toHaveBeenCalled();
  });

  it('leaves the app’s own addresses to the asset binding', async () => {
    for (const path of ['/app/library', '/ferheng', '/.well-known/assetlinks.json', '/app/civak?tab=friends']) {
      await get(path);
    }
    expect(assets).toHaveBeenCalledTimes(4);
  });
});

describe('which state a visit comes from', () => {
  const assets = vi.fn(async () => new Response('<!doctype html><div id="root"></div>', { status: 200, headers: { 'content-type': 'text/html' } }));
  const env = { ASSETS: { fetch: assets } } as unknown as Parameters<typeof worker.fetch>[1];
  const from = async (cf: Record<string, string> | undefined) => {
    const request = new Request('https://hevalo.app/place');
    if (cf) Object.defineProperty(request, 'cf', { value: cf });
    const res = await worker.fetch(request, env);
    return { res, body: (await res.json()) as { subdivision: string | null } };
  };

  afterEach(() => assets.mockClear());

  it('names a state a rule names, kept by no cache', async () => {
    const { res, body } = await from({ country: 'US', regionCode: 'TN' });
    expect(body).toEqual({ subdivision: 'US-TN' });
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(assets).not.toHaveBeenCalled();
  });

  it('names no other state, and nothing for a visit the edge did not place', async () => {
    expect((await from({ country: 'US', regionCode: 'NY' })).body).toEqual({ subdivision: null });
    expect((await from({ country: 'CA', regionCode: 'QC' })).body).toEqual({ subdivision: null });
    expect((await from(undefined)).body).toEqual({ subdivision: null });
  });
});

/** The built shell carries the front page drawn into it (scripts/prerender.ts), and only `/` may be read with it. */
describe('the front page drawn into the shell', () => {
  const { withoutFront } = __test;
  const named = 'Hevalo · Learn Kurdish and Kurmanji with friends';
  const drawn =
    `<!doctype html><html><head><title>${named}</title><meta property="og:title" content="${named}" />` +
    `<meta name="twitter:title" content="${named}" /></head><body>` +
    '<div id="root" data-prerendered="/"><!--front--><main><h1>Learn Kurdish with a friend.</h1></main><!--/front--></div></body></html>';
  const served = () => new Response(drawn, { status: 200, headers: { 'content-type': 'text/html', 'content-length': String(drawn.length) } });

  it('is taken out for every other address, and the page named plainly', async () => {
    const res = await withoutFront(served());
    const out = await res.text();
    expect(out).toContain('<div id="root"></div>');
    expect(out).not.toContain('<h1>');
    expect(out).not.toContain(named);
    expect(out).toContain('<title>Hevalo</title>');
    expect(out).toContain('<meta property="og:title" content="Hevalo" />');
    expect(out).toContain('<meta name="twitter:title" content="Hevalo" />');
    expect(res.status).toBe(200);
    // The body is shorter now, so the old length would cut it off.
    expect(res.headers.get('content-length')).toBeNull();
  });

  it('leaves a shell without it as it came', async () => {
    const plain = '<!doctype html><title>Hevalo</title><div id="root"></div>';
    expect(await (await withoutFront(new Response(plain))).text()).toBe(plain);
  });

  it('never reaches an app address through the edge', async () => {
    const env = { ASSETS: { fetch: vi.fn(async () => served()) } } as unknown as Parameters<typeof worker.fetch>[1];
    const out = await (await worker.fetch(new Request('https://hevalo.app/app/civak'), env)).text();
    expect(out).toContain('<div id="root"></div>');
    expect(out).not.toContain('Learn Kurdish with a friend.');
  });

  const fileSystem = 'node:fs';
  const here = import.meta.url;

  it('is marked as the build marks it', async () => {
    const { readFileSync } = (await import(/* @vite-ignore */ fileSystem)) as { readFileSync(file: URL, encoding: 'utf8'): string };
    const build = readFileSync(new URL('../scripts/prerender.ts', here), 'utf8');
    expect(build).toContain('<div id="root" data-prerendered="/"><!--front-->${body}<!--/front--></div>');
  });
});

/** What the edge script returns may not carry `_headers`, so it brings the site's security headers itself. */
describe('the site’s security headers', () => {
  const { SITE_HEADERS } = __test;
  const fileSystem = 'node:fs';
  const here = import.meta.url;

  it('are the ones `_headers` gives every path', async () => {
    const { readFileSync } = (await import(/* @vite-ignore */ fileSystem)) as { readFileSync(file: URL, encoding: 'utf8'): string };
    const file = readFileSync(new URL('../public/_headers', here), 'utf8').split('\n');
    const block: Array<[string, string]> = [];
    for (const line of file.slice(file.indexOf('/*') + 1)) {
      if (!/^\s+\S/.test(line)) break;
      const at = line.indexOf(':');
      block.push([line.slice(0, at).trim().toLowerCase(), line.slice(at + 1).trim()]);
    }
    expect(block.length).toBeGreaterThan(5);
    expect(SITE_HEADERS.map(([name, value]) => [name, value])).toEqual(block);
  });

  const serve = (res: Response, path = '/app/library') => {
    const env = { ASSETS: { fetch: vi.fn(async () => res) } } as unknown as Parameters<typeof worker.fetch>[1];
    return worker.fetch(new Request(`https://hevalo.app${path}`), env);
  };

  it('are on the app’s shell, the sitemap and a probe’s 404, whatever the asset binding sent', async () => {
    const shell = await serve(new Response('<!doctype html><div id="root"></div>', { status: 200, headers: { 'content-type': 'text/html' } }));
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"posts":[]}', { status: 200 })));
    const map = await serve(new Response(''), '/sitemap.xml');
    vi.unstubAllGlobals();
    const probe = await serve(new Response(''), '/wp-login.php');
    for (const res of [shell, map, probe]) {
      for (const [name, value] of SITE_HEADERS) expect(res.headers.get(name), name).toBe(value);
    }
    expect(shell.status).toBe(200);
    expect(await shell.text()).toContain('root');
    expect(probe.status).toBe(404);
  });

  it('leave a header the asset binding already sent as it was, so none is doubled', async () => {
    const strict = "default-src 'none'; frame-ancestors 'none'";
    const res = await serve(new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html', 'content-security-policy': strict } }));
    expect(res.headers.get('content-security-policy')).toBe(strict);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });
});

describe('an invitation to a game', () => {
  const { inviteHead, REPLACED } = __test;
  const head = (tags: ReadonlyArray<string | ''>) => tags.filter(Boolean).join('');
  const url = 'https://hevalo.app/join/impostor/KVXV5E';

  it('wears the game’s own card: its name, its picture, and the code said once more', () => {
    const tags = head(inviteHead({ game: 'impostor', code: 'KVXV5E', from: null }, url));
    expect(tags).toContain('<meta property="og:title" content="You’re invited to play Xapînok on Hevalo" />');
    expect(tags).toContain('<meta property="og:image" content="https://hevalo.app/invite/impostor.png" />');
    expect(tags).toContain('type KVX V5E.');
    expect(tags).toContain(`<link rel="canonical" href="${url}" />`);
    expect(tags).toContain('<meta name="twitter:card" content="summary_large_image" />');
  });

  it('shows the site’s card for a game with no picture of its own', () => {
    const tags = head(inviteHead({ game: 'stories', code: 'ABC234', from: null }, 'https://hevalo.app/join/stories/ABC234'));
    expect(tags).toContain('<meta property="og:image" content="https://hevalo.app/og.png" />');
    expect(tags).toContain('a Kurdish story game');
  });

  it('puts nothing of who shared it on the card', () => {
    const from = '0b1e2d3c-4a5f-4c6d-8e7f-9a0b1c2d3e4f';
    expect(head(inviteHead({ game: 'who-am-i', code: 'ABC234', from }, 'https://hevalo.app/join/who-am-i/ABC234'))).not.toContain(from);
  });

  it('writes no tag the shell’s copy of is left standing beside it', () => {
    const written = [...head(inviteHead({ game: 'impostor', code: 'KVXV5E', from: null }, url)).matchAll(/<(title|meta|link)\b[^>]*?(?:property|name|rel)?="?([^" >]*)"?/g)];
    expect(written.length).toBeGreaterThan(10);
    for (const selector of ['title', 'link[rel="canonical"]', 'meta[property="og:title"]', 'meta[property="og:image"]', 'meta[name="twitter:image"]', 'meta[name="description"]']) {
      expect(REPLACED).toContain(selector);
    }
  });
});

/** A shared win (shared win-link.ts) is drawn as its kind's postcard and says nothing of whose it is. */
describe('a shared win', () => {
  const { winHead, REPLACED } = __test;
  const head = (tags: ReadonlyArray<string | ''>) => tags.filter(Boolean).join('');
  // Kept in a name of its own: written inline, the bundler takes the address for a file to pack.
  const here = import.meta.url;
  const cards = new URL('../public/share/', here);

  it('wears the postcard of its kind, and says what was done', () => {
    const url = 'https://hevalo.app/win/lesson';
    const tags = head(winHead({ kind: 'lesson' }, url));
    expect(tags).toContain('<meta property="og:title" content="Just finished a Kurdish lesson! Come learn with me" />');
    expect(tags).toContain('<meta property="og:image" content="https://hevalo.app/share/lesson.png" />');
    expect(tags).toContain('<meta property="og:image:width" content="1200" />');
    expect(tags).toContain('<meta property="og:image:height" content="630" />');
    expect(tags).toContain(`<link rel="canonical" href="${url}" />`);
    expect(tags).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(tags).toContain('<meta name="twitter:image" content="https://hevalo.app/share/lesson.png" />');
  });

  it('says a streak’s days and a league’s own name, on the card that has them', () => {
    const streak = head(winHead({ kind: 'streak', days: 30 }, 'https://hevalo.app/win/streak/30'));
    expect(streak).toContain('content="30 days of Kurdish in a row, and still going!"');
    expect(streak).toContain('https://hevalo.app/share/streak-30.png');
    const league = head(winHead({ kind: 'league', tier: 'cem' }, 'https://hevalo.app/win/league/cem'));
    expect(league).toContain('content="A big week in the Çem League!"');
    expect(league).toContain('https://hevalo.app/share/league-cem.png');
  });

  it('says less where there is less to say: no days, one day, a streak with no card of its own, no league', () => {
    for (const days of [null, 1]) {
      const tags = head(winHead({ kind: 'streak', days }, 'https://hevalo.app/win/streak'));
      expect(tags, String(days)).toContain('content="A Kurdish streak, still burning!"');
      expect(tags, String(days)).toContain('https://hevalo.app/share/streak.png');
    }
    // 31 days are said, and drawn with the fire alone: only the days a streak is shared on have their figures drawn.
    const odd = head(winHead({ kind: 'streak', days: 31 }, 'https://hevalo.app/win/streak/31'));
    expect(odd).toContain('content="31 days of Kurdish in a row, and still going!"');
    expect(odd).toContain('https://hevalo.app/share/streak.png');
    const league = head(winHead({ kind: 'league', tier: null }, 'https://hevalo.app/win/league'));
    expect(league).toContain('content="A big week in the league!"');
    expect(league).toContain('https://hevalo.app/share/league.png');
  });

  it('tells how the word game went, with its score, and asks the friend to try it', () => {
    const solved = head(winHead({ kind: 'peyvok', result: { tries: 4, of: 6, practice: false } }, 'https://hevalo.app/win/peyvok/4-6?l=en', 'en'));
    expect(solved).toContain('<meta property="og:title" content="Solved today’s Peyvok in 4/6! Can you beat it?" />');
    expect(solved).toContain('<meta property="og:description" content="Six tries to find the day’s Kurdish word. Play it on Hevalo." />');
    expect(solved).toContain('<meta property="og:image" content="https://hevalo.app/share/peyvok.png" />');
    const lost = head(winHead({ kind: 'peyvok', result: { tries: null, of: 6, practice: false } }, 'https://hevalo.app/win/peyvok/x-6'));
    expect(lost).toContain('content="Today’s Peyvok won this round. Can you crack it?"');
  });

  it('names only the word game where its link does not say how it went', () => {
    const tags = head(winHead({ kind: 'peyvok', result: null }, 'https://hevalo.app/win/peyvok'));
    expect(tags).toContain('content="Peyvok: the day’s Kurdish word"');
    expect(tags).not.toMatch(/solved|won|\d\/6/i);
  });

  it('is written in the language the link names', () => {
    const ku = head(winHead({ kind: 'peyvok', result: { tries: 4, of: 6, practice: false } }, 'https://hevalo.app/win/peyvok/4-6?l=ku', 'ku'));
    expect(ku).toContain('<meta property="og:title" content="Min Peyvoka îro bi 4/6 çareser kir! Tu dikarî baştir bikî?" />');
    expect(ku).toContain('<meta property="og:description" content="Di şeş ceribandinan de peyva kurdî ya rojê bibîne. Li ser Hevalo bilîze." />');
    expect(ku).toContain('<title>Min Peyvoka îro bi 4/6 çareser kir! Tu dikarî baştir bikî?</title>');
    const ckb = head(winHead({ kind: 'league', tier: 'cem' }, 'https://hevalo.app/win/league/cem?l=ckb', 'ckb'));
    expect(ckb).toContain('content="هەفتەیەکی گەورە لە لیگی چەم!"');
  });

  it('has a title and a line for every win, short enough to be shown whole', () => {
    for (const win of winCards()) {
      const tags = head(winHead(win, winLinkUrl('https://hevalo.app', win, 'en'), 'en'));
      const title = /<meta property="og:title" content="([^"]*)"/.exec(tags)?.[1] ?? '';
      const line = /<meta property="og:description" content="([^"]*)"/.exec(tags)?.[1] ?? '';
      expect(title.length, winCardName(win)).toBeGreaterThan(8);
      expect(title.length, winCardName(win)).toBeLessThanOrEqual(60);
      expect(line.length, winCardName(win)).toBeGreaterThan(20);
      expect(line.length, winCardName(win)).toBeLessThanOrEqual(120);
      expect(tags, winCardName(win)).toContain(`<title>${title}</title>`);
    }
  });

  /* The pictures are read from disk as the site serves them; the file-system calls used are declared here, as this workspace has browser types. */
  interface FileSystem {
    readFileSync(file: URL): Uint8Array;
    readdirSync(folder: URL): string[];
  }
  const fileSystem = 'node:fs';

  it('has the picture of every card in the site’s public folder, at the size the head says', async () => {
    const { readFileSync } = (await import(/* @vite-ignore */ fileSystem)) as FileSystem;
    for (const name of winCardNames()) {
      const png = readFileSync(new URL(`${name}.png`, cards));
      // A PNG says what it is in its first bytes, and its width and height in its first chunk, each as four bytes.
      expect(String.fromCharCode(...png.subarray(1, 4)), name).toBe('PNG');
      const sizes = new DataView(png.buffer, png.byteOffset, png.byteLength);
      expect([sizes.getUint32(16), sizes.getUint32(20)], name).toEqual([1200, 630]);
      // Light enough for a phone to fetch in the middle of a conversation.
      expect(png.byteLength, name).toBeLessThan(120_000);
    }
  });

  it('keeps no picture nobody’s link is drawn with', async () => {
    const { readdirSync } = (await import(/* @vite-ignore */ fileSystem)) as FileSystem;
    expect(readdirSync(cards).sort()).toEqual(winCardNames().map((name) => `${name}.png`).sort());
  });

  it('writes no tag the shell’s copy of is left standing beside it', () => {
    const written = [...head(winHead({ kind: 'badge' }, 'https://hevalo.app/win/badge')).matchAll(/<(?:meta|link)\b[^>]*?(property|name|rel)="([^"]*)"/g)];
    expect(written.length).toBeGreaterThan(10);
    for (const [, by, what] of written) {
      const selector = by === 'rel' ? `link[rel="${what}"]` : `meta[${by}="${what}"]`;
      expect(REPLACED, selector).toContain(selector);
    }
    expect(REPLACED).toContain('title');
  });

  describe('through the edge script', () => {
    /** The runtime's rewriter, as much of it as the script uses: what would be taken out of the head, and what is put in. */
    class Rewriter {
      private readonly asked: Array<[string, { element: (el: { remove(): void; append(content: string, options: { html: boolean }): void }) => void }]> = [];
      on(selector: string, handlers: { element: (el: { remove(): void; append(content: string, options: { html: boolean }): void }) => void }): this {
        this.asked.push([selector, handlers]);
        return this;
      }
      transform(response: Response): Response {
        let written = '';
        for (const [selector, handlers] of this.asked) {
          if (selector === 'head') handlers.element({ remove: () => undefined, append: (content) => void (written += content) });
        }
        return new Response(written, { status: response.status, headers: response.headers });
      }
    }
    const shell = '<!doctype html><head><title>Hevalo</title></head><div id="root"></div>';
    const assets = vi.fn(async () => new Response(shell, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }));
    const env = { ASSETS: { fetch: assets } } as unknown as Parameters<typeof worker.fetch>[1];
    const get = (path: string) => worker.fetch(new Request(`https://hevalo.app${path}`), env);

    afterEach(() => {
      assets.mockClear();
      vi.unstubAllGlobals();
    });

    it('gives a win’s address the win’s head, and keeps the page out of search', async () => {
      vi.stubGlobal('HTMLRewriter', Rewriter);
      const res = await get('/win/streak/30');
      const tags = await res.text();
      expect(res.status).toBe(200);
      expect(res.headers.get('x-robots-tag')).toBe('noindex');
      expect(tags).toContain('<meta property="og:image" content="https://hevalo.app/share/streak-30.png" />');
      expect(tags).toContain('<link rel="canonical" href="https://hevalo.app/win/streak/30" />');
    });

    it('writes the card in the language the link names, and keeps that language in the address the card points to', async () => {
      vi.stubGlobal('HTMLRewriter', Rewriter);
      const tags = await (await get('/win/peyvok/4-6?l=ku')).text();
      expect(tags).toContain('<meta property="og:title" content="Min Peyvoka îro bi 4/6 çareser kir! Tu dikarî baştir bikî?" />');
      expect(tags).toContain('<link rel="canonical" href="https://hevalo.app/win/peyvok/4-6?l=ku" />');
      expect(tags).toContain('<meta property="og:url" content="https://hevalo.app/win/peyvok/4-6?l=ku" />');
    });

    it('writes the card in English for a link that names no language, or one the app does not speak', async () => {
      vi.stubGlobal('HTMLRewriter', Rewriter);
      for (const path of ['/win/peyvok/x-6', '/win/peyvok/x-6?l=xx', '/win/peyvok/x-6?l=%22%3E%3Cscript%3E']) {
        const tags = await (await get(path)).text();
        expect(tags, path).toContain('<meta property="og:title" content="Today’s Peyvok won this round. Can you crack it?" />');
        expect(tags, path).toContain('<link rel="canonical" href="https://hevalo.app/win/peyvok/x-6" />');
        expect(tags, path).not.toMatch(/<script|\?l=/);
      }
    });

    it('calls a win by its own address, whatever was added to it or mistyped after it', async () => {
      vi.stubGlobal('HTMLRewriter', Rewriter);
      for (const [path, canonical] of [
        ['/win/lesson?ref=chat', '/win/lesson'],
        ['/win/lesson?ref=chat&l=de', '/win/lesson?l=de'],
        ['/win/lesson/', '/win/lesson'],
        ['/win/streak/many', '/win/streak'],
        ['/win/league/gold', '/win/league'],
        ['/win/badge/anything', '/win/badge'],
        ['/win/peyvok/7-6', '/win/peyvok'],
      ] as const) {
        const tags = await (await get(path)).text();
        expect(tags, path).toContain(`<link rel="canonical" href="https://hevalo.app${canonical}" />`);
        expect(tags, path).toContain(`<meta property="og:url" content="https://hevalo.app${canonical}" />`);
      }
    });

    it('leaves an address that is no win’s to the app, untouched', async () => {
      // No rewriter is there to be asked: reaching for one would throw.
      for (const path of ['/win', '/win/', '/win/profile', '/win/lesson/a/b', '/winner/lesson', '/app/win/lesson']) {
        const res = await get(path);
        expect(await res.text(), path).toBe(shell);
        expect(res.headers.get('x-robots-tag'), path).toBeNull();
      }
    });

    it('rewrites nothing that is not a page: a picture at a win’s address stays a picture', async () => {
      assets.mockImplementationOnce(async () => new Response('png', { status: 200, headers: { 'content-type': 'image/png' } }));
      expect(await (await get('/win/lesson')).text()).toBe('png');
    });
  });
});

/** A visitor from a country Hevalo is not offered in (shared/src/regions.ts) gets the app's notice, marked into the shell. */
describe('a visitor from a closed country', () => {
  const drawn =
    '<!doctype html><html><head><title>Hevalo · Learn Kurdish</title></head><body>' +
    '<div id="root" data-prerendered="/"><!--front--><main><h1>Learn Kurdish with a friend.</h1></main><!--/front--></div></body></html>';
  const assets = vi.fn(async (request: Request) =>
    request.url.endsWith('.js')
      ? new Response('export {}', { status: 200, headers: { 'content-type': 'text/javascript', etag: '"js"' } })
      : new Response(drawn, { status: 200, headers: { 'content-type': 'text/html', etag: '"shell"', 'cache-control': 'public, max-age=0, must-revalidate' } }),
  );
  const env = { ASSETS: { fetch: assets } } as unknown as Parameters<typeof worker.fetch>[1];
  const from = (country: string | undefined, path: string, headers: Record<string, string> = {}) =>
    worker.fetch(Object.assign(new Request(`https://hevalo.app${path}`, { headers }), { cf: country ? { country } : {} }), env);

  afterEach(() => assets.mockClear());

  it('gets every page marked, without the front page, kept by no cache and out of search', async () => {
    for (const [country, path] of [['GB', '/'], ['BR', '/app'], ['ID', '/login'], ['VN', '/privacy'], ['KP', '/']] as const) {
      const res = await from(country, path);
      const html = await res.text();
      const at = `${country} ${path}`;
      expect(html, at).toContain('<meta name="hevalo-region" content="closed" /></head>');
      expect(html, at).not.toContain('Learn Kurdish with a friend.');
      expect(res.headers.get('cache-control'), at).toBe('private, no-store');
      expect(res.headers.get('x-robots-tag'), at).toBe('noindex');
      expect(res.headers.get('etag'), at).toBeNull();
    }
  });

  it('is never told a page kept from before is still good', async () => {
    await from('GB', '/app', { 'if-none-match': '"shell"', 'if-modified-since': 'Wed, 16 Dec 2026 10:00:00 GMT' });
    const asked = assets.mock.calls.at(-1)![0];
    expect(asked.headers.get('if-none-match')).toBeNull();
    expect(asked.headers.get('if-modified-since')).toBeNull();
  });

  it('still gets the app’s files as they are', async () => {
    const res = await from('GB', '/assets/index.js');
    expect(await res.text()).toBe('export {}');
    expect(res.headers.get('etag')).toBe('"js"');
  });

  it('leaves everyone else’s pages unmarked', async () => {
    for (const country of ['NL', 'DE', 'IE', 'TR', 'RU', undefined]) {
      const res = await from(country, '/app/civak');
      expect(await res.text(), String(country)).not.toContain('hevalo-region');
      expect(res.headers.get('cache-control'), String(country)).toBe('public, max-age=0, must-revalidate');
    }
    await from('NL', '/app/civak', { 'if-none-match': '"shell"' });
    expect(assets.mock.calls.at(-1)![0].headers.get('if-none-match')).toBe('"shell"');
  });
});
