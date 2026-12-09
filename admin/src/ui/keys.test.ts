// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { shortcutBlocked } from './keys';

/** A key pressed with focus on `target`, as a page's window listener sees it. */
function press(target: EventTarget, init: KeyboardEventInit = {}): KeyboardEvent {
  let seen: KeyboardEvent | null = null;
  const listen = (e: Event): void => {
    seen = e as KeyboardEvent;
  };
  window.addEventListener('keydown', listen);
  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true, cancelable: true, ...init }));
  window.removeEventListener('keydown', listen);
  return seen!;
}

/** An element put on the page from markup, for the key to start from. */
function place(html: string, pick = '[data-at]'): Element {
  document.body.innerHTML = html;
  return document.querySelector(pick)!;
}

afterEach(() => {
  document.body.innerHTML = '';
  document.body.classList.remove('has-layer');
});

describe('shortcutBlocked', () => {
  it('lets a plain key through on the page itself', () => {
    expect(shortcutBlocked(press(place('<a href="#/x" data-at>case</a>')))).toBe(false);
    expect(shortcutBlocked(press(document.body))).toBe(false);
  });

  it('leaves the key to a field being typed in, however deep the focus sits in it', () => {
    const fields = ['<input data-at>', '<textarea data-at></textarea>', '<select data-at></select>', '<div contenteditable="true"><p data-at>note</p></div>'];
    for (const html of fields) expect(shortcutBlocked(press(place(html))), html).toBe(true);
  });

  it('leaves the key to a dialog or a menu, which have keys of their own', () => {
    for (const role of ['dialog', 'alertdialog', 'menu']) {
      expect(shortcutBlocked(press(place(`<div role="${role}"><button data-at>Go</button></div>`))), role).toBe(true);
    }
  });

  it('stays quiet while a layer is open over the page', () => {
    document.body.classList.add('has-layer');
    expect(shortcutBlocked(press(place('<a href="#/x" data-at>case</a>')))).toBe(true);
  });

  it('leaves a key with a modifier to the browser, and one already handled alone', () => {
    const link = place('<a href="#/x" data-at>case</a>');
    for (const held of ['metaKey', 'ctrlKey', 'altKey'] as const) expect(shortcutBlocked(press(link, { [held]: true })), held).toBe(true);
    link.addEventListener('keydown', (e) => e.preventDefault(), { once: true });
    expect(shortcutBlocked(press(link))).toBe(true);
  });
});
