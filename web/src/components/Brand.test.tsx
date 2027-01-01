import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n/I18nProvider';

/** The bar as a page that has just been opened draws it, over whatever it arrived with. */
async function drawn(): Promise<Element> {
  const { Brand } = await import('./Brand');
  const { container } = render(
    <I18nProvider>
      <MemoryRouter>
        <Brand />
      </MemoryRouter>
    </I18nProvider>,
  );
  return container.querySelector('.brand')!;
}

describe('the deer’s entrance', () => {
  beforeEach(() => {
    vi.resetModules();
    document.body.innerHTML = '';
  });

  it('comes once, and not each time the bar is drawn', async () => {
    expect(await drawn()).toHaveClass('is-arriving');
    expect(await drawn()).not.toHaveClass('is-arriving');
  });

  it('does not come a second time where the page arrived with it', async () => {
    document.body.innerHTML = '<div id="root" data-prerendered="/"><a class="brand is-arriving"></a></div>';
    expect(await drawn()).not.toHaveClass('is-arriving');
  });
});
