import type { MakerVoice, PostVoice } from '@kurda/shared';
import { shownName } from '../../social/format';
import type { Maker } from '../../social/Makers';

/** Who is heard on a post, in the order they are heard: its writer, or each of the people who spoke on one made together. */

export interface Speaker {
  id: string;
  /** Empty for an account that cannot be shown. */
  name: string;
  photoUrl: string | null;
  voice: PostVoice;
}

const speaker = (p: Maker, voice: PostVoice): Speaker =>
  p.unavailable ? { id: p.id, name: '', photoUrl: null, voice } : { id: p.id, name: shownName(p), photoUrl: p.avatarUrl ?? null, voice };

export function speakersOf({ author, makers = [], voice, voices }: { author: Maker; makers?: readonly Maker[]; voice?: PostVoice | null; voices?: readonly MakerVoice[] }): Speaker[] {
  if (!voices?.length) return voice ? [speaker(author, voice)] : [];
  const people = new Map([author, ...makers].map((p) => [p.id, p]));
  return voices.flatMap((one) => {
    const by = people.get(one.by);
    return by ? [speaker(by, one)] : [];
  });
}

/** How long they all speak, in seconds. */
export const spokenFor = (speakers: readonly Speaker[]): number => speakers.reduce((sum, { voice }) => sum + voice.ms, 0) / 1000;

/** Whether one of them waits for somebody of the team, so that only whoever spoke is told of it. */
export const someWait = (speakers: readonly Speaker[]): boolean => speakers.some(({ voice }) => !voice.url);
