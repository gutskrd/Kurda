import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { soundPlayer, stop } from '../lib/sound';
import { renderApp } from '../test/utils';
import { VoiceMessage, voiceBody } from './VoiceMessage';

const client = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../auth/AuthProvider', async (original) => ({ ...(await original<typeof import('../auth/AuthProvider')>()), useAuth: () => ({ client, user: { id: 'me' } }) }));

/*
 * A voice message sent from the phone app, as the website shows it: played here, never recorded here.
 */

const voice = { ms: 12_400, bars: '0123456789' };
const now = new Date().toISOString();
const show = (extra: Partial<Parameters<typeof VoiceMessage>[0]> = {}) =>
  renderApp(<VoiceMessage voice={voice} createdAt={now} from="/chat/u2/messages/m1/voice" name="Zana" {...extra} />);

afterEach(() => {
  stop();
  client.get.mockReset();
});

describe('a voice message', () => {
  it('says how long it is, and asks for its file only when it is played', async () => {
    client.get.mockResolvedValue({ ok: true, data: { url: 'https://store.example.test/m1' } });
    show();
    expect(screen.getByRole('group', { name: 'Voice message' })).toHaveTextContent('0:12');
    expect(client.get).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(client.get).toHaveBeenCalledWith('/chat/u2/messages/m1/voice');
    expect(soundPlayer()!.src).toBe('https://store.example.test/m1');
  });

  it('asks for a new link when the one it had no longer works', async () => {
    client.get.mockResolvedValue({ ok: true, data: { url: 'https://store.example.test/m1' } });
    show();
    await userEvent.click(screen.getByRole('button', { name: 'Play' }));
    act(() => void soundPlayer()!.dispatchEvent(new Event('error')));
    expect(screen.getByRole('alert')).toHaveTextContent('This recording didn’t play. Try again in a moment.');
    await userEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(client.get).toHaveBeenCalledTimes(2);
  });

  it('says after ninety days that it no longer plays, whoever sent it', async () => {
    const old = new Date(Date.now() - 91 * 86_400_000).toISOString();
    show({ createdAt: old }).unmount();
    show({ voice: { ...voice, gone: true } });
    expect(screen.getByText('This voice message no longer plays. Ask Zana to send it again.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    show({ createdAt: old, name: null });
    expect(screen.getByText('This voice message no longer plays. Voice messages are kept for 90 days.')).toBeInTheDocument();
  });

  it('learns from the server that its file is gone, or that it is only for friends', async () => {
    client.get.mockResolvedValueOnce({ ok: false, error: { kind: 'forbidden', code: 'VOICE_CLOSED', message: '' } });
    client.get.mockResolvedValueOnce({ ok: false, error: { kind: 'client', code: 'VOICE_GONE', message: '' } });
    show();
    await userEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Only friends of the person who sent it can listen to this.');
    await userEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(screen.getByText('This voice message no longer plays. Ask Zana to send it again.')).toBeInTheDocument();
  });

  it('is drawn for voices only', () => {
    const of = (kind: 'text' | 'voice') => voiceBody({ id: 'm1', kind, voice: kind === 'voice' ? voice : null, createdAt: now, senderId: 'u2' }, '/chat/u2/messages', 'me', 'Someone');
    expect(of('text')).toBeUndefined();
    expect(of('voice')!.props).toMatchObject({ from: '/chat/u2/messages/m1/voice', name: 'Someone' });
  });
});
