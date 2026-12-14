import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FootStack, useFootRoom } from './footStack';

const room = (): string => document.documentElement.style.getPropertyValue('--foot-room');

function Bar({ height }: { height: number }): React.JSX.Element {
  const footRoom = useFootRoom<HTMLDivElement>();
  return (
    <div
      ref={(el) => {
        if (el) el.getBoundingClientRect = () => ({ height }) as DOMRect;
        footRoom(el);
      }}
    />
  );
}

describe('FootStack', () => {
  it('puts every notice in one column on the page, whoever renders it', () => {
    render(
      <>
        <FootStack>
          <p>first</p>
        </FootStack>
        <FootStack>
          <p>second</p>
        </FootStack>
      </>,
    );
    const stacks = document.querySelectorAll('.foot-stack');
    expect(stacks).toHaveLength(1);
    expect(stacks[0]!.textContent).toBe('firstsecond');
  });
});

describe('useFootRoom', () => {
  it('keeps room for the tallest bar at the foot, and gives it back when the last one goes', () => {
    const one = render(<Bar height={60} />);
    expect(room()).toBe('60px');
    const two = render(<Bar height={84} />);
    expect(room()).toBe('84px');
    two.unmount();
    expect(room()).toBe('60px');
    one.unmount();
    expect(room()).toBe('');
  });
});
