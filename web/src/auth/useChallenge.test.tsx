import { describe, it, expect, afterEach } from 'vitest';
import { useState } from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import { renderSite } from '../test/utils';
import { installChallengeWidget, placed, removeChallengeWidget, widgetSays } from '../test/challengeWidget';
import { useChallenge, type Challenge } from './useChallenge';

/*
 * The check on a form: placed out of sight with the site's key, its token handed to the form when it comes, the box
 * shown only while the check asks for a tick, and nothing at all in a build without a key.
 */

afterEach(() => removeChallengeWidget());

let challenge: Challenge;
function Probe({ active = true }: { active?: boolean }) {
  challenge = useChallenge('signup', active);
  return <>{challenge.box}</>;
}

describe('useChallenge', () => {
  it('does nothing in a build without a key: no box, no script, no token', async () => {
    renderSite(<Probe />);
    expect(challenge.present).toBe(false);
    expect(screen.queryByTestId('challenge')).not.toBeInTheDocument();
    expect(document.querySelector('script[src*="challenges"]')).toBeNull();
    await expect(challenge.token()).resolves.toBeNull();
  });

  it('places the check out of sight in the reader’s language and hands its token over', async () => {
    const widget = installChallengeWidget();
    renderSite(<Probe />);
    await waitFor(() => expect(widget.render).toHaveBeenCalledTimes(1));
    expect(placed[0]!.host).toBe(screen.getByTestId('challenge'));
    expect(placed[0]!.options).toMatchObject({ sitekey: 'test-site-key', action: 'signup', appearance: 'interaction-only', language: 'en', size: 'flexible' });
    const waited = challenge.token();
    act(() => void widgetSays('callback', 'pass-1'));
    await expect(waited).resolves.toBe('pass-1');
  });

  it('shows the box only while the check asks for a tick', async () => {
    const widget = installChallengeWidget();
    renderSite(<Probe />);
    await waitFor(() => expect(widget.render).toHaveBeenCalled());
    const box = screen.getByTestId('challenge');
    expect(box).not.toHaveClass('challenge--asking');
    act(() => void widgetSays('before-interactive-callback'));
    expect(box).toHaveClass('challenge--asking');
    act(() => void widgetSays('after-interactive-callback'));
    expect(box).not.toHaveClass('challenge--asking');
  });

  it('answers at once, with nothing, when the check fails, and keeps it from throwing', async () => {
    const widget = installChallengeWidget();
    renderSite(<Probe />);
    await waitFor(() => expect(widget.render).toHaveBeenCalled());
    let handled: unknown;
    act(() => {
      handled = widgetSays('error-callback', '300030');
    });
    expect(handled).toBe(true);
    expect(challenge.failed).toBe(true);
    await expect(challenge.token()).resolves.toBeNull();
  });

  it('asks for a fresh token once one is spent, and takes the widget away when the form goes', async () => {
    const widget = installChallengeWidget();
    const view = renderSite(<Probe />);
    await waitFor(() => expect(widget.render).toHaveBeenCalled());
    act(() => void widgetSays('callback', 'used'));
    act(() => challenge.spend());
    expect(widget.reset).toHaveBeenCalledWith('w1');
    view.unmount();
    expect(widget.remove).toHaveBeenCalledWith('w1');
  });

  it('waits to be wanted before placing anything', async () => {
    const widget = installChallengeWidget();
    function Later() {
      const [wanted, setWanted] = useState(false);
      return (
        <>
          <Probe active={wanted} />
          <button onClick={() => setWanted(true)}>want</button>
        </>
      );
    }
    renderSite(<Later />);
    expect(screen.queryByTestId('challenge')).not.toBeInTheDocument();
    await expect(challenge.token()).resolves.toBeNull();
    expect(widget.render).not.toHaveBeenCalled();
    act(() => screen.getByRole('button', { name: 'want' }).click());
    await waitFor(() => expect(widget.render).toHaveBeenCalledTimes(1));
  });
});
