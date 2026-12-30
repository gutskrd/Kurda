import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderSite } from '../test/utils';
import { LanguageChoice } from './LanguageChoice';

describe('LanguageChoice', () => {
  it('names each language in itself, and speaks the one chosen from then on', async () => {
    renderSite(<LanguageChoice />);
    const choice = screen.getByRole('combobox', { name: 'Language' });
    expect(choice).toHaveValue('en');
    expect(screen.getByRole('option', { name: 'Kurdî (Kurmancî)' })).toHaveAttribute('lang', 'ku');
    await userEvent.selectOptions(choice, 'ckb');
    await waitFor(() => expect(document.documentElement.lang).toBe('ckb'));
    expect(document.documentElement.dir).toBe('rtl');
    expect(localStorage.getItem('hevalo_locale')).toBe('ckb');
  });
});
