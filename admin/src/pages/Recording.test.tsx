// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { Recording } from './Recording';

const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => undefined);
const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
afterEach(() => {
  cleanup();
  play.mockClear();
  pause.mockClear();
});

const show = vi.fn();
const heard = vi.fn();
function Held({ sound = { seconds: 34, bars: '0123456789'.repeat(4) } }: { sound?: { seconds: number; bars: string } | null }): React.JSX.Element {
  const [src, setSrc] = useState<string | null>(null);
  show.mockImplementation(async () => setSrc('blob:x'));
  return <Recording source={{ src, busy: false, error: null, show, failed: () => setSrc(null) }} sound={sound} label="Recording by @baran" onPlayed={heard} />;
}
const player = (): HTMLAudioElement => screen.getByRole('group', { name: 'Recording by @baran' }).querySelector('audio')!;

describe('a recording in the console', () => {
  it('is drawn with its length before it is fetched, and plays with the press that fetches it', async () => {
    render(<Held />);
    expect(screen.getByText('0:00 / 0:34')).toBeInTheDocument();
    expect(player()).not.toHaveAttribute('src');
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Listen' })));
    expect(player()).toHaveAttribute('src', 'blob:x');
    expect(play).toHaveBeenCalledTimes(1);
    fireEvent.play(player());
    expect(heard).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('goes back five seconds, along its bars, and faster', async () => {
    render(<Held />);
    expect(screen.getByRole('button', { name: 'Five seconds back' })).toBeDisabled();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Listen' })));
    const a = player();
    a.currentTime = 12;
    fireEvent.timeUpdate(a);
    expect(screen.getByText('0:12 / 0:34')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Five seconds back' }));
    expect(a.currentTime).toBe(7);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
    expect(a.currentTime).toBe(12);
    fireEvent.click(screen.getByRole('button', { name: 'Speed: 1 times' }));
    expect(a.playbackRate).toBe(1.5);
    expect(screen.getByRole('button', { name: 'Speed: 1.5 times' })).toBeInTheDocument();
  });

  it('says that it does not know the length of an older one', () => {
    render(<Held sound={null} />);
    expect(screen.getByText('0:00 / –:––')).toBeInTheDocument();
  });
});
