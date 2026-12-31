// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { useCallback, useEffect, useRef } from 'react';
import { expect, it, vi } from 'vitest';
import { useNewest } from './useNewest';

it('gives what runs after drawing the newest value, through a function that stays the same', () => {
  const said = vi.fn();
  const functions = new Set<unknown>();
  const atOnce = vi.fn();
  function Page({ word }: { word: string }) {
    const newest = useRef(word);
    useNewest(newest, word);
    const say = useCallback(() => said(newest.current), []);
    useEffect(() => {
      functions.add(say);
      atOnce(newest.current);
    });
    return <button onClick={say}>say</button>;
  }
  const { rerender } = render(<Page word="sêv" />);
  rerender(<Page word="hirmî" />);
  fireEvent.click(screen.getByText('say'));
  expect(said.mock.calls).toEqual([['hirmî']]);
  expect(functions.size).toBe(1);
  // an effect of the same drawing already finds it
  expect(atOnce.mock.calls).toEqual([['sêv'], ['hirmî']]);
});
