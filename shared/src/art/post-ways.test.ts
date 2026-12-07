import { describe, expect, it } from 'vitest';
import { POST_WAYS, postWaySvg } from './post-ways.js';
import { postWaySvg as fromIndex } from '../index.js';

const both = POST_WAYS.flatMap((way) => [false, true].map((dark) => ({ way, dark })));

/** Every element's name and attributes, in order. */
function elements(svg: string): Array<{ tag: string; attrs: Record<string, string> }> {
  return [...svg.matchAll(/<([a-zA-Z]+)((?:\s+[\w:-]+="[^"]*")*)\s*\/?>/g)].map((m) => ({
    tag: m[1]!,
    attrs: Object.fromEntries([...m[2]!.matchAll(/([\w:-]+)="([^"]*)"/g)].map((a) => [a[1]!, a[2]!])),
  }));
}

describe('the ways into a post, drawn', () => {
  it('draws each way, by day and by evening, the same every time and each its own', () => {
    const drawn = new Set<string>();
    for (const { way, dark } of both) {
      const svg = postWaySvg({ way, dark });
      expect(svg, way).toBe(postWaySvg({ way, dark }));
      expect(svg.startsWith('<svg '), way).toBe(true);
      drawn.add(svg);
    }
    expect(drawn.size).toBe(both.length);
    expect(fromIndex({ way: 'camera' })).toBe(postWaySvg({ way: 'camera' }));
  });

  it('paints flat: no gradient, blur, mask or clip, every colour a plain one, and a line only where a thing is a line', () => {
    for (const { way, dark } of both) {
      const svg = postWaySvg({ way, dark });
      expect(svg, way).not.toMatch(/Gradient|filter|mask|clip-path|clipPath|url\(|<text|<image/);
      for (const { attrs } of elements(svg)) {
        for (const k of ['fill', 'stroke'] as const) {
          if (attrs[k] !== undefined) expect(attrs[k], `${way} ${k}`).toMatch(/^(#[0-9a-f]{6}|none)$/);
        }
        if (attrs.stroke) expect(attrs.fill, way).toBe('none');
      }
    }
  });

  it('stands each thing on a soft patch of shade over a clear ground', () => {
    for (const { way, dark } of both) {
      const shapes = elements(postWaySvg({ way, dark })).filter((e) => e.tag === 'path');
      expect(shapes[0]!.attrs['fill-opacity'], way).toBeDefined();
      // Nothing paints the tile: no shape starts in the canvas's corner.
      for (const s of shapes) expect(s.attrs.d, way).not.toMatch(/^M0 0/);
    }
  });

  it('lifts what is dark by evening, so it still shows on a dark tile', () => {
    const luma = (hex: string): number => {
      const v = parseInt(hex.slice(1), 16);
      return (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
    };
    for (const way of POST_WAYS) {
      const fills = [...postWaySvg({ way, dark: true }).matchAll(/ fill="(#[0-9a-f]{6})"(?! fill-opacity)/g)].map((m) => m[1]!);
      expect(Math.min(...fills.map(luma)), way).toBeGreaterThan(0.25);
    }
  });

  it('stays small enough to draw on every tile at once', () => {
    for (const { way, dark } of both) {
      const svg = postWaySvg({ way, dark, size: 72 });
      expect(svg.length, way).toBeLessThan(6 * 1024);
      expect(elements(svg).length, way).toBeLessThan(60);
    }
  });

  it('is hidden as decoration unless named, escapes a name, uses a caller’s prefix, and refuses what it cannot draw', () => {
    expect(postWaySvg({ way: 'write' })).toContain('aria-hidden="true"');
    const named = postWaySvg({ way: 'photos', title: 'wêne & <wêne>', idPrefix: 'pw1' });
    expect(named).toContain('role="img"');
    expect(named).toContain('<title id="pw1t">wêne &amp; &lt;wêne&gt;</title>');
    expect(postWaySvg({ way: 'camera', size: 72 })).toContain('width="72" height="72"');
    expect(() => postWaySvg({ way: 'video' as never })).toThrow(RangeError);
    expect(() => postWaySvg({ way: 'camera', size: 0 })).toThrow(RangeError);
  });
});
