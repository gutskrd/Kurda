import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ART_BADGE_KEYS,
  LEAGUE_TIERS,
  PLACEMENT_GAMES,
  RANK_TIER_KEYS,
  SPEAKERS,
  badgeSvg,
  leagueEmblemSvg,
  placementEmblemSvg,
  rankEmblemSvg,
  seasonFrameSvg,
} from '@kurda/shared';
import { CHALLENGE_ORIGIN, drawing, isAllowedScriptUrl, isPlainDrawing, scriptUrl } from './trusted-types';
import { speakingSvg } from './ui/SpeakingPreview';

const ORIGIN = 'https://admin.example.test';

describe('isPlainDrawing', () => {
  it('passes every drawing the console shows', () => {
    const drawings = [
      ...SPEAKERS.map((speaker) => speakingSvg(speaker)),
      ...ART_BADGE_KEYS.flatMap((key) => ([1, 2, 3, 4] as const).map((tier) => badgeSvg({ key, tier, state: 'earned' }))),
      ...ART_BADGE_KEYS.flatMap((key) => [badgeSvg({ key, state: 'locked' }), badgeSvg({ key, state: 'secret' })]),
      ...LEAGUE_TIERS.map((tier) => leagueEmblemSvg({ tier })),
      ...Array.from({ length: PLACEMENT_GAMES + 1 }, (_, done) => placementEmblemSvg({ done })),
      ...RANK_TIER_KEYS.flatMap((tier) => [rankEmblemSvg({ tier }), ...([1, 2, 3] as const).map((division) => rankEmblemSvg({ tier, division }))]),
      ...RANK_TIER_KEYS.map((tier) => seasonFrameSvg({ tier })),
    ];
    expect(drawings.length).toBeGreaterThan(20);
    for (const svg of drawings) expect(isPlainDrawing(svg), svg.slice(0, 120)).toBe(true);
  });

  it('allows links inside the drawing', () => {
    expect(isPlainDrawing('<svg><defs><path id="p"/></defs><use href="#p"/><use xlink:href=\'#p\'/></svg>')).toBe(true);
  });

  it.each([
    ['text that is not a drawing', '<div>hello</div>'],
    ['markup after the drawing', '<svg></svg><img src=x onerror=alert(1)>'],
    ['a script', '<svg><script>alert(1)</script></svg>'],
    ['a script with spaces', '<svg>< script>alert(1)</script></svg>'],
    ['an embedded document', '<svg><foreignObject><div/></foreignObject></svg>'],
    ['an event attribute', '<svg onload="alert(1)"></svg>'],
    ['an event attribute on a child', '<svg><rect width="1" onclick=alert(1) /></svg>'],
    ['a code link', '<svg><a href="javascript:alert(1)"><text>x</text></a></svg>'],
    ['a data link', '<svg><image href="data:image/svg+xml,x"/></svg>'],
    ['an outside reference', '<svg><use href="https://example.test/x.svg#a"/></svg>'],
    ['an unquoted outside reference', '<svg><use href=x.svg#a /></svg>'],
    ['a frame', '<svg><iframe src="/"></iframe></svg>'],
    ['an event attribute after a slash', '<svg/onload=alert(1)></svg>'],
    ['an event attribute after a quote', '<svg><rect width="1"onclick="alert(1)"/></svg>'],
    ['an animation that sets a link', '<svg><a><animate attributeName="href" values="javascript:alert(1)"/><text>x</text></a></svg>'],
    ['a set element', '<svg><set attributeName="href" to="javascript:alert(1)"/></svg>'],
    ['a link element', '<svg><a href="#a"><text>x</text></a></svg>'],
    ['a style element', '<svg><style>*{display:none}</style></svg>'],
    ['a style attribute', '<svg><rect style="position:fixed;inset:0"/></svg>'],
    ['a picture element', '<svg><image href="#a"/></svg>'],
    ['an encoded outside reference', '<svg><use href="&#106;avascript:alert(1)"/></svg>'],
    ['markup that leaves the drawing', '<svg><title></title></svg><img src=x>'],
  ])('refuses %s', (_name, markup) => {
    expect(isPlainDrawing(markup)).toBe(false);
  });
});

describe('isAllowedScriptUrl', () => {
  it('allows the console’s own files and the human check’s script', () => {
    expect(isAllowedScriptUrl('/assets/index.js', ORIGIN)).toBe(true);
    expect(isAllowedScriptUrl(`${ORIGIN}/assets/a.js`, ORIGIN)).toBe(true);
    expect(isAllowedScriptUrl(`${CHALLENGE_ORIGIN}/turnstile/v0/api.js?render=explicit`, ORIGIN)).toBe(true);
  });

  it.each([
    ['another host', 'https://example.test/a.js'],
    ['a code address', 'javascript:alert(1)'],
    ['a data address', 'data:text/javascript,alert(1)'],
    ['a look-alike host', 'https://challenges.cloudflare.com.example.test/turnstile/a.js'],
    ['the human check’s host over plain http', 'http://challenges.cloudflare.com/turnstile/a.js'],
  ])('refuses %s', (_name, url) => {
    expect(isAllowedScriptUrl(url, ORIGIN)).toBe(false);
  });
});

describe('without Trusted Types in the browser', () => {
  it('still refuses markup that is not a plain drawing', () => {
    expect(drawing('<svg><rect/></svg>')).toEqual({ __html: '<svg><rect/></svg>' });
    expect(() => drawing('<svg onload="x()"></svg>')).toThrow(TypeError);
  });

  it('still refuses scripts from other hosts', () => {
    expect(() => scriptUrl('https://example.test/a.js')).toThrow(TypeError);
  });
});

describe('with Trusted Types in the browser', () => {
  type Rules = Record<string, ((input: string) => string | null) | undefined>;

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  async function install(): Promise<{ policies: Map<string, Rules>; module: typeof import('./trusted-types') }> {
    const policies = new Map<string, Rules>();
    vi.stubGlobal('trustedTypes', {
      createPolicy: (name: string, rules: Rules) => {
        policies.set(name, rules);
        return {
          createHTML: (input: string) => rules.createHTML!(input),
          createScriptURL: (input: string) => rules.createScriptURL!(input),
        };
      },
    });
    vi.resetModules();
    const module = await import('./trusted-types');
    module.installTrustedTypes(ORIGIN);
    return { policies, module };
  }

  it('creates the script policy and the default once', async () => {
    const { policies, module } = await install();
    expect([...policies.keys()]).toEqual(['hevalo-script', 'default']);
    module.installTrustedTypes(ORIGIN);
    expect(policies.size).toBe(2);
  });

  it('passes the human check’s script through its policy', async () => {
    const { module } = await install();
    expect(module.scriptUrl(`${CHALLENGE_ORIGIN}/turnstile/v0/api.js`)).toBe(`${CHALLENGE_ORIGIN}/turnstile/v0/api.js`);
    expect(() => module.scriptUrl('https://example.test/a.js')).toThrow(/script address/);
  });

  it('lets the default policy pass drawings, script addresses of ours and no script text', async () => {
    const { policies } = await install();
    const fallback = policies.get('default')!;
    expect(fallback.createHTML!('<svg><rect/></svg>')).toBe('<svg><rect/></svg>');
    expect(fallback.createHTML!('')).toBe('');
    expect(fallback.createHTML!('<img src=x onerror=alert(1)>')).toBeNull();
    expect(fallback.createScript!('alert(1)')).toBeNull();
    expect(fallback.createScriptURL!('https://example.test/a.js')).toBeNull();
    expect(fallback.createScriptURL!('/assets/a.js')).toBe('/assets/a.js');
  });
});
