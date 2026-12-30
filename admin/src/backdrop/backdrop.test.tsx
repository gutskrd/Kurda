// @vitest-environment jsdom
/** The picture behind the console: that it is there to load, when it shows, and where it is faint or away. */
import { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { afterEach, describe, expect, it } from 'vitest';
import { renderUi } from '../test/render';
import { Backdrop, TALL, WIDE, setBackdrop } from './Backdrop';

// The admin's own types know nothing of the server's modules, so the file system is asked for by name.
const fsName = 'node:fs';
const fs = (await import(/* @vite-ignore */ fsName)) as { readFileSync: (path: string, encoding: 'utf8') => string; existsSync: (path: string) => boolean };
const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();

describe('the backdrop', () => {
  afterEach(() => act(() => setBackdrop('sign-in')));

  const scene = (c: HTMLElement): HTMLElement | null => c.querySelector('.scene');

  it('has a wide and a tall file on the website', () => {
    for (const url of [WIDE, TALL]) expect(fs.existsSync(`${cwd}/../web/public${new URL(url).pathname}`), url).toBe(true);
  });

  it('is hidden from assistive technology, and shows only once it has loaded', () => {
    const { container } = renderUi(<Backdrop />, { kit: false });
    expect(scene(container)).toHaveAttribute('aria-hidden', 'true');
    expect(scene(container)).not.toHaveClass('is-in');
    fireEvent.load(container.querySelector('img')!);
    expect(scene(container)).toHaveClass('is-in');
  });

  it('stays the same picture as the console opens, faint there, and is away in the light look', () => {
    const { container } = renderUi(<Backdrop />, { kit: false });
    const picture = container.querySelector('img')!;
    fireEvent.load(picture);
    act(() => setBackdrop('console'));
    expect(scene(container)).toHaveClass('is-console', 'is-in');
    expect(container.querySelector('img')).toBe(picture);
    act(() => setBackdrop('away'));
    expect(scene(container)).toBeNull();
  });
});

describe('the page over the picture', () => {
  it('keeps its own black on the root only: a body with a background of its own covers it', () => {
    // Read from disk as written, as the test runner hands stylesheet imports over empty.
    const css = fs.readFileSync(`${cwd}/src/styles.css`, 'utf8').replace(/\r\n/g, '\n');
    const body = /\nbody \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(body).toMatch(/background:\s*transparent/);
    expect(css).toMatch(/\nhtml \{[^}]*background:\s*#02080a/);
  });
});
