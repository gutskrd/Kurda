import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import { OfflinePill } from './OfflinePill';
import { renderApp } from '../test/utils';

afterEach(() => vi.restoreAllMocks());

describe('the offline pill', () => {
  it('says there is no connection while there is none, and goes when it comes back', () => {
    renderApp(<OfflinePill />);
    expect(screen.queryByText('No internet connection')).not.toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    // Said to a screen reader as it changes, without taking focus.
    expect(screen.getByRole('status')).toHaveTextContent('No internet connection');
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByText('No internet connection')).not.toBeInTheDocument();
  });

  it('shows at once on a page opened without a connection', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    renderApp(<OfflinePill />);
    expect(screen.getByText('No internet connection')).toBeInTheDocument();
  });
});
