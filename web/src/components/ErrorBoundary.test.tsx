import { describe, it, expect, vi, afterEach } from 'vitest';
const stale = vi.hoisted(() => ({ reload: vi.fn(() => false) }));
vi.mock('../lib/staleBuild', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/staleBuild')>()),
  reloadForNewBuild: stale.reload,
}));
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './ErrorBoundary';
import { renderSite } from '../test/utils';

/** React and componentDidCatch both log a caught render error; that is noise in these tests. */
afterEach(() => {
  vi.restoreAllMocks();
  stale.reload.mockReset();
  stale.reload.mockReturnValue(false);
});

function Boom(): React.JSX.Element {
  throw new Error('boom from the page');
}

function renderWithBoundary(broken: () => React.JSX.Element) {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // The link sits outside the boundary, as the real navigation does, so it survives the crash.
  return renderSite(
    <>
      <Link to="/fine">go elsewhere</Link>
      <ErrorBoundary>
        <Routes>
          <Route path="/broken" element={broken()} />
          <Route path="/fine" element={<p>A working page</p>} />
        </Routes>
      </ErrorBoundary>
    </>,
    ['/broken'],
  );
}

describe('ErrorBoundary', () => {
  it('renders its children when nothing throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderSite(
      <ErrorBoundary>
        <p>A working page</p>
      </ErrorBoundary>,
      ['/fine'],
    );
    expect(screen.getByText('A working page')).toBeInTheDocument();
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument();
  });

  it('shows the crash page instead of a blank one when a page throws', () => {
    renderWithBoundary(() => <Boom />);
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });

  // A deterministically broken page throws again on retry, so navigating away must clear it.
  it('clears the error when the path changes', async () => {
    const user = userEvent.setup();
    renderWithBoundary(() => <Boom />);
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'go elsewhere' }));

    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument();
    expect(screen.getByText('A working page')).toBeInTheDocument();
  });

  function Stale(): React.JSX.Element {
    throw new TypeError('Failed to fetch dynamically imported module: https://hevalo.test/assets/Shop-a1b2.js');
  }

  it('reloads a page whose code a new release replaced, before showing any error', () => {
    renderWithBoundary(() => <Stale />);
    expect(stale.reload).toHaveBeenCalled();
  });

  // Trying again would fetch the same missing file, so the way back is a reload.
  it('offers a reload, not a retry, when the reload by itself did not happen', () => {
    renderWithBoundary(() => <Stale />);
    expect(screen.getByText('Hevalo has been updated')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument();
  });

  // Offline, the code is missing because nothing arrives, not because of a release, and it comes back with the connection.
  it('says a page could not load while offline, and reloads it once the connection returns', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    renderWithBoundary(() => <Stale />);
    expect(screen.getByText('Couldn’t load this')).toBeInTheDocument();
    expect(screen.queryByText('Hevalo has been updated')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    stale.reload.mockClear();
    window.dispatchEvent(new Event('online'));
    expect(stale.reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload for an ordinary crash', () => {
    renderWithBoundary(() => <Boom />);
    expect(stale.reload).not.toHaveBeenCalled();
  });
});
