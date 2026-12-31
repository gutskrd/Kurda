import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { I18nProvider } from '../i18n/I18nProvider';
import { ReactionChips } from './ReactionChips';

describe('ReactionChips', () => {
  it('shows a large count short and says it whole', () => {
    render(
      <I18nProvider>
        <ReactionChips reactions={[{ emoji: '❤️', count: 1233, mine: false }]} mine={false} onToggle={() => {}} />
      </I18nProvider>,
    );
    expect(screen.getByText('1.2K')).toBeTruthy();
    expect(screen.getByRole('button', { name: '❤️ 1,233' })).toBeTruthy();
  });

  it('leaves out a picture taken on the spot, which has no emoji to show', () => {
    const { container } = render(
      <I18nProvider>
        <ReactionChips reactions={[{ emoji: 'now', count: 1, mine: false }]} mine={false} onToggle={() => {}} />
      </I18nProvider>,
    );
    expect(container.textContent).toBe('');
  });
});
