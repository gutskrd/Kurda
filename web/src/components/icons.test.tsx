import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import * as icons from './icons';

/** A wrong import among the icons shows as a blank space rather than an error, so every one is drawn here. */
const ENTRIES = Object.entries(icons) as Array<[string, (p: { size?: number }) => React.JSX.Element]>;

describe('icons', () => {
  it('draws every one of them at the size it was given, hidden from screen readers', () => {
    expect(ENTRIES.length).toBeGreaterThan(10);
    for (const [name, Glyph] of ENTRIES) {
      const { container, unmount } = render(<Glyph size={24} />);
      const svg = container.querySelector('svg');
      expect(svg, `${name} drew nothing`).not.toBeNull();
      expect(svg!.getAttribute('width'), `${name} ignored size`).toBe('24');
      expect(svg!.closest('[aria-hidden="true"]'), `${name} is not hidden`).not.toBeNull();
      unmount();
    }
  });
});
