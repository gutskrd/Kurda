import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IconSwap } from './IconSwap';

describe('IconSwap', () => {
  it('keeps both icons drawn and marks which one shows', () => {
    const { container, rerender } = render(<IconSwap swapped={false} from={<i data-icon="share" />} to={<i data-icon="check" />} />);
    const swap = container.querySelector('.icon-swap')!;
    expect(swap.querySelectorAll('[data-icon]')).toHaveLength(2);
    expect(swap.hasAttribute('data-swapped')).toBe(false);
    rerender(<IconSwap swapped from={<i data-icon="share" />} to={<i data-icon="check" />} />);
    expect(swap.hasAttribute('data-swapped')).toBe(true);
  });

  it('is hidden from screen readers, which read the button’s words instead', () => {
    const { container } = render(<IconSwap swapped={false} from={<i />} to={<i />} />);
    expect(container.querySelector('.icon-swap')!.getAttribute('aria-hidden')).toBe('true');
  });
});
