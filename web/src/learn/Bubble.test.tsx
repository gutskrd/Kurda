import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/utils';
import { PromptWords } from './Bubble';

/* A tapped word's list keeps the Kurdish apart from the reader's language round it. */

describe('a tapped word’s meanings', () => {
  it('sets the word an inflected one comes from apart, as Kurdish', async () => {
    renderApp(<PromptWords text="Çayê vedixwim" tokens={[{ text: 'Çayê', meanings: ['tea'], base: 'çay' }, { text: ' ' }, { text: 'vedixwim' }]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Çayê' }));
    const word = screen.getByText('çay');
    expect(word.getAttribute('lang')).toBe('ku');
    expect(word.className).toBe('lesson-ku');
    expect(word.parentElement?.textContent).toBe('from çay');
  });
});
