import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { I18nProvider } from '../i18n/I18nProvider';
import { preloadCatalogue } from '../i18n/catalogues';
import { ZagrosianCredit } from './ZagrosianCredit';

const credit = (): HTMLElement => screen.getByRole('link', { name: /Zagrosian/ });

describe('ZagrosianCredit', () => {
  afterEach(() => localStorage.clear());

  it('shows the company’s wordmark, never its name in a typeface, and still reads as the name', () => {
    render(
      <I18nProvider>
        <ZagrosianCredit />
      </I18nProvider>,
    );
    expect(credit()).toHaveAccessibleName('A product of Zagrosian');
    expect(credit()).toHaveAttribute('href', 'https://zagrosian.com');
    expect(credit().textContent).not.toContain('Zagrosian');
    expect(screen.getByRole('img', { name: 'Zagrosian' }).tagName.toLowerCase()).toBe('svg');
  });

  it('keeps the company’s robin on the I, its pale edge marked for the dark theme only', () => {
    render(
      <I18nProvider>
        <ZagrosianCredit />
      </I18nProvider>,
    );
    const name = screen.getByRole('img', { name: 'Zagrosian' });
    expect(name.getAttribute('viewBox')).toBe('0 -820 10087 1833');
    expect(name.querySelector('clipPath#zagrosian-robin-body')).not.toBeNull();
    expect(name.querySelector('.by-zagrosian-robin-edge')?.getAttribute('fill')).toBe('#f2f2f2');
  });

  it('sets the wordmark where each language names the company', async () => {
    localStorage.setItem('hevalo_locale', 'tr');
    await preloadCatalogue();
    render(
      <I18nProvider>
        <ZagrosianCredit />
      </I18nProvider>,
    );
    expect(credit()).toHaveAccessibleName('Bir Zagrosian ürünü');
    expect(credit().textContent).not.toContain('{zagrosian}');
  });
});
