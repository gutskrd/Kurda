// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface Asked {
  source: string;
  placeholder: { uri: string } | null;
  onLoad: (event: unknown) => void;
  onError: (event: unknown) => void;
}
const asked: Asked[] = [];
vi.mock('expo-image', () => ({
  Image: (props: Asked) => {
    asked.push(props);
    return null;
  },
}));
vi.mock('./pictureRoom', () => ({ keepRoomForPictures: () => {} }));

const { Picture } = await import('./Picture');
const now = (): Asked => asked[asked.length - 1]!;

afterEach(() => {
  cleanup();
  asked.length = 0;
});

describe('a picture with a small copy', () => {
  it('shows a tile the small one, and says so when it has come', () => {
    const come = vi.fn();
    render(<Picture uri="a.webp" small="a-small.webp" tile onLoad={come} />);
    expect(now()).toMatchObject({ source: 'a-small.webp', placeholder: null });
    act(() => now().onLoad({}));
    expect(come).toHaveBeenCalledOnce();
  });

  it('shows a tile the whole one where the small one does not come, and only then says it failed', () => {
    const failed = vi.fn();
    render(<Picture uri="b.webp" small="b-small.webp" tile onError={failed} />);
    act(() => now().onError({}));
    expect(now().source).toBe('b.webp');
    expect(failed).not.toHaveBeenCalled();
    act(() => now().onError({}));
    expect(failed).toHaveBeenCalledOnce();
  });

  it('stands in for the whole one while that comes, where a tile has shown it before', () => {
    render(<Picture uri="c.webp" small="c-small.webp" />);
    expect(now()).toMatchObject({ source: 'c.webp', placeholder: null });
    cleanup();
    render(<Picture uri="c.webp" small="c-small.webp" tile />);
    act(() => now().onLoad({}));
    cleanup();
    render(<Picture uri="c.webp" small="c-small.webp" />);
    expect(now()).toMatchObject({ source: 'c.webp', placeholder: { uri: 'c-small.webp' } });
  });

  it('is not asked for where there is none', () => {
    render(<Picture uri="d.webp" tile />);
    expect(now()).toMatchObject({ source: 'd.webp', placeholder: null });
  });
});
