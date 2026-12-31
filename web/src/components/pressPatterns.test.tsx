import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/utils';
import { Button } from './Button';
import { COPIED_MS, CopyButton } from './CopyButton';
import { HoldButton } from './HoldButton';
import { PlusMenu } from './PlusMenu';

describe('a button that says what it is doing', () => {
  it('spins in place of its words while busy, keeps its size, and takes no press or form send', async () => {
    const pressed = vi.fn();
    const sent = vi.fn((e: React.FormEvent) => e.preventDefault());
    renderApp(
      <form onSubmit={sent}>
        <Button type="submit" busy onClick={pressed}>
          Save
        </Button>
      </form>,
    );
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    // The words stay, hidden, so the button keeps its width while the spinner turns.
    expect(button.querySelector('.btn-face')).toHaveTextContent('Save');
    expect(button.querySelector('.btn-spinner')).not.toBeNull();
    await userEvent.click(button);
    expect(pressed).not.toHaveBeenCalled();
    expect(sent).not.toHaveBeenCalled();
  });

  it('draws a check once done', () => {
    renderApp(<Button done>Save</Button>);
    expect(screen.getByRole('button', { name: 'Save' }).querySelector('.btn-check svg')).not.toBeNull();
  });

  it('says why it is gray when pressed, and points at what is missing', async () => {
    const pressed = vi.fn();
    const why = vi.fn();
    renderApp(
      <Button disabled whyDisabled="Type the whole code first" onWhy={why} onClick={pressed}>
        Continue
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Continue' });
    expect(button).not.toBeDisabled();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription('Type the whole code first');
    await userEvent.click(button);
    expect(document.querySelector('.btn-why')).toHaveTextContent('Type the whole code first');
    expect(why).toHaveBeenCalledTimes(1);
    expect(pressed).not.toHaveBeenCalled();
  });

  it('stays plainly switched off when it has no reason to give', () => {
    renderApp(<Button disabled>Continue</Button>);
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });
});

describe('a button that must be held', () => {
  /** A pointer pressed or let go with the main button, as a mouse or a finger sends it. */
  const point = (target: HTMLElement, type: 'pointerdown' | 'pointerup'): void => {
    fireEvent(target, new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
  };

  it('acts once it has been held full, and only once', async () => {
    const confirm = vi.fn();
    renderApp(
      <HoldButton onConfirm={confirm} holdMs={80}>
        Hold to buy
      </HoldButton>,
    );
    const button = screen.getByRole('button', { name: 'Hold to buy' });
    expect(button).toHaveAccessibleDescription('Press and hold to confirm');
    point(button, 'pointerdown');
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    point(button, 'pointerup');
    fireEvent.click(button, { detail: 1 });
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('drains back from a quick press and says how it works, without acting', async () => {
    const confirm = vi.fn();
    renderApp(<HoldButton onConfirm={confirm}>Hold to buy</HoldButton>);
    const button = screen.getByRole('button', { name: 'Hold to buy' });
    point(button, 'pointerdown');
    point(button, 'pointerup');
    fireEvent.click(button, { detail: 1 });
    expect(await screen.findByText('Press and hold to confirm', { selector: '.btn-why' })).toBeInTheDocument();
    await act(() => new Promise((done) => setTimeout(done, 100)));
    expect(confirm).not.toHaveBeenCalled();
  });

  it('fills while Space is held down', async () => {
    const confirm = vi.fn();
    renderApp(
      <HoldButton onConfirm={confirm} holdMs={80}>
        Hold to send
      </HoldButton>,
    );
    const button = screen.getByRole('button', { name: 'Hold to send' });
    fireEvent.keyDown(button, { key: ' ' });
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    fireEvent.keyUp(button, { key: ' ' });
  });

  it('acts at once for a screen reader’s activation, which cannot hold', () => {
    const confirm = vi.fn();
    renderApp(<HoldButton onConfirm={confirm}>Hold to delete my account</HoldButton>);
    fireEvent.click(screen.getByRole('button', { name: 'Hold to delete my account' }));
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('takes nothing while its work is under way', () => {
    const confirm = vi.fn();
    renderApp(
      <HoldButton onConfirm={confirm} busy>
        Hold to send
      </HoldButton>,
    );
    const button = screen.getByRole('button', { name: 'Hold to send' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(button);
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('a button that copies', () => {
  it('says “Copied” in its own place for a moment, then its words again', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderApp(<CopyButton text="https://hevalo.app/p/1" label="Copy link" />);
      fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
      expect(await screen.findByRole('button', { name: 'Copied' })).toHaveClass('is-copied');
      expect(writeText).toHaveBeenCalledWith('https://hevalo.app/p/1');
      await act(async () => {
        vi.advanceTimersByTime(COPIED_MS + 10);
      });
      expect(screen.getByRole('button', { name: 'Copy link' })).not.toHaveClass('is-copied');
    } finally {
      vi.useRealTimers();
    }
  });

  it('hands a refused clipboard to the page, and says nothing was copied', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(async () => Promise.reject(new Error('no'))) }, configurable: true });
    const refused = vi.fn();
    renderApp(<CopyButton text="RJ7K-2Q4M" label="Copy" onRefused={refused} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(refused).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('button', { name: 'Copied' })).toBeNull();
  });
});

describe('the “+” that opens into its ways', () => {
  const ways = (write: () => void, photos: () => void) => [
    { key: 'write', label: 'Write', art: <span />, run: write },
    { key: 'photos', label: 'Choose photos', art: <span />, run: photos },
  ];

  it('opens as a menu, moves with the arrow keys, and runs the way chosen', async () => {
    const write = vi.fn();
    const photos = vi.fn();
    renderApp(<PlusMenu label="New post" items={ways(write, photos)} />);
    const plus = screen.getByRole('button', { name: 'New post' });
    expect(plus).toHaveAttribute('aria-haspopup', 'menu');
    expect(plus).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(plus);
    expect(plus).toHaveAttribute('aria-expanded', 'true');
    const first = screen.getByRole('menuitem', { name: 'Write' });
    await waitFor(() => expect(first).toHaveFocus());
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Choose photos' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(photos).toHaveBeenCalledTimes(1);
    expect(write).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes on Escape and gives the focus back to the “+”', async () => {
    renderApp(<PlusMenu label="New post" items={ways(vi.fn(), vi.fn())} />);
    const plus = screen.getByRole('button', { name: 'New post' });
    await userEvent.click(plus);
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Write' })).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(plus).toHaveFocus();
  });
});
