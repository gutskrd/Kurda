/** The learner’s road at the head of Learn, and the invitation to build one. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RoadCard, RoadInvite } from './RoadCard';
import { renderApp, jsonResponse } from '../test/utils';
import { en } from '../i18n/en';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('RoadCard', () => {
  it('carries their name, their goal and who it is for, with their initial in the seal', () => {
    const onEdit = vi.fn();
    const { container } = renderApp(<RoadCard road={{ name: 'êzîda', title: null, for: 'children' }} goal={50} onEdit={onEdit} />);
    const card = screen.getByRole('region', { name: en['road.label'] });
    expect(card).toHaveTextContent('êzîda’s road');
    expect(card).toHaveTextContent(`${en['road.goal.five']} · ${en['road.for.children']}`);
    expect(container.querySelector('.road-seal-letter text')?.textContent).toBe('Ê');
  });

  it('shows the name they gave the road instead', async () => {
    const onEdit = vi.fn();
    renderApp(<RoadCard road={{ name: 'Rojda', title: 'For my grandmother', for: 'family' }} goal={10} onEdit={onEdit} />);
    expect(screen.getByRole('heading', { name: 'For my grandmother' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: en['road.edit'] }));
    expect(onEdit).toHaveBeenCalledOnce();
  });
});

describe('RoadInvite', () => {
  it('invites a signed-in learner to build their road, and stays away once put away', async () => {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.endsWith('/me') ? jsonResponse(200, { user: { id: 'u1', username: 'rojda', displayName: null, emailVerified: true, road: null } }) : jsonResponse(200, {}))));
    const first = renderApp(<RoadInvite />);
    const go = await screen.findByRole('link', { name: en['road.invite.go'] });
    expect(go).toHaveAttribute('href', '/start');
    await userEvent.click(screen.getByRole('button', { name: en['road.invite.hide'] }));
    expect(screen.queryByRole('link', { name: en['road.invite.go'] })).not.toBeInTheDocument();
    first.unmount();

    renderApp(<RoadInvite />);
    await waitFor(() => expect(screen.queryByRole('link', { name: en['road.invite.go'] })).not.toBeInTheDocument());
  });
});
