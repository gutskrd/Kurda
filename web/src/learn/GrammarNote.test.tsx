import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GrammarNote } from './GrammarNote';

/* A tip told by the characters reads as their cards; any other note as written. */

const TIP = '**Hevalo:** “Am” is a little ending.\n\n- **Ez baş ==im==.** I am well.\n\n**Xezo:** After a vowel, it is *me*.';

describe('GrammarNote', () => {
  it('draws a character’s card with their name, their line and the examples, the taught piece marked', () => {
    const { container } = render(<GrammarNote source={TIP} lang="en" kurdish={{ lang: 'ku', dir: 'ltr' }} />);
    expect(container.querySelectorAll('.tip-card')).toHaveLength(2);
    expect(screen.getByText('Hevalo')).toBeTruthy();
    expect(screen.getByText('Xezo')).toBeTruthy();
    expect(container.querySelectorAll('.tip-face svg')).toHaveLength(2);
    const mark = container.querySelector('.tip-ku mark');
    expect(mark?.textContent).toBe('im');
    expect(container.querySelector('.tip-ku')?.getAttribute('lang')).toBe('ku');
    expect(screen.getByText('I am well.')).toBeTruthy();
  });

  it('names each card’s character as the note’s language writes the name, its Kurdish as it is', () => {
    const { container } = render(<GrammarNote source={'**Hevalo:** النهاية صغيرة.\n\n- **Ez Hevalo me.** أنا هيفالو.'} lang="ar" kurdish={{ lang: 'ku', dir: 'ltr' }} />);
    expect(container.querySelector('.tip-who')?.textContent).toBe('هيفالو');
    expect(container.querySelector('.tip-ku')?.textContent).toBe('Ez Hevalo me.');
    const sorani = render(<GrammarNote source={'**Xezo:** کۆتاییەکە بچووکە.'} lang="ckb" />);
    expect(sorani.container.querySelector('.tip-who')?.textContent).toBe('خەزۆ');
  });

  it('draws any other note as its paragraphs and lists', () => {
    const { container } = render(<GrammarNote source={'**Ez baş im.** I am well.\n\n- one\n- two'} />);
    expect(container.querySelector('.tip-cards')).toBeNull();
    expect(container.querySelectorAll('.grammar-note li')).toHaveLength(2);
  });
});
