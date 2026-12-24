// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderUi } from '../test/render';
import { HevaloMark } from './HevaloMark';
import { Companion } from './Companion';

describe('Hevalo’s icon', () => {
  it('is the picture at three sizes, and decorative', () => {
    const { container } = renderUi(<HevaloMark size={40} />, { kit: false });
    const mark = container.querySelector('.hevalo-mark');
    expect(mark).toHaveAttribute('aria-hidden', 'true');
    const img = mark?.querySelector('img');
    expect(img).toHaveAttribute('alt', '');
    expect(img?.getAttribute('srcset')).toMatch(/hevalo-96\.webp 96w.*hevalo-192\.webp 192w.*hevalo-288\.webp 288w/);
  });
});

describe('Hevalo over the sign-in card', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('never follows the pointer or a finger with his eyes', () => {
    const listen = vi.spyOn(window, 'addEventListener');
    const watch = { current: document.createElement('div') };
    renderUi(<Companion status="idle" watch={watch} />, { kit: false });
    for (const kind of ['pointermove', 'pointerdown', 'pointerup']) {
      expect(listen).not.toHaveBeenCalledWith(kind, expect.anything(), expect.anything());
    }
  });
});
