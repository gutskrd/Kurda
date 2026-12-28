// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { drag } from '../../testing/finger';
import { laidOut } from '../../testing/layout';
import type { Feedback } from '../player';
import type { Exercise } from '../types';
import { MultipleChoiceExercise } from './MultipleChoiceExercise';

const reply: Exercise = { id: 'r', type: 'multiple_choice', ask: 'reply', prompt: 'Ez Hamo me.', options: ['Na, spas.', 'Silav, Hamo!', 'Erê, spas!'], saidBy: 'hamo' };
const right: Feedback = { verdict: 'correct', accepted: true } as Feedback;
const wrong: Feedback = { verdict: 'wrong', accepted: false, correction: 'Silav, Hamo!' } as Feedback;

beforeEach(() => {
  patchReactNativeWeb({ reduceMotion: true });
  localStorage.clear();
});
afterEach(cleanup);

/** The question as the lesson holds it, with the choice kept above it. */
function Held({ feedback = null, first = null }: { feedback?: Feedback | null; first?: number | null }): React.JSX.Element {
  const [choice, setChoice] = useState<number | null>(first);
  return (
    <>
      <MultipleChoiceExercise exercise={reply} choice={choice} onSelect={setChoice} disabled={feedback !== null} feedback={feedback} />
      <output data-testid="choice">{String(choice)}</output>
    </>
  );
}

async function show(props: Parameters<typeof Held>[0] = {}): Promise<void> {
  renderWithProviders(<Held {...props} />);
  await act(async () => undefined);
  reply.options!.forEach((_, i) => laidOut(screen.getByTestId(`reply-place-${i}`), { width: 160, height: 60 }));
}

const answer = (name: string): HTMLElement => screen.getByRole('radio', { name });
const choice = (): string | null => screen.getByTestId('choice').textContent;

describe('a reply said in the learner’s own bubble', () => {
  it('goes up into it at a tap, and comes back at another', async () => {
    await show();
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false']);
    fireEvent.click(answer('Silav, Hamo!'));
    expect(choice()).toBe('1');
    expect(answer('Silav, Hamo!').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(answer('Erê, spas!'));
    expect(choice()).toBe('2');
    expect(answer('Silav, Hamo!').getAttribute('aria-checked')).toBe('false');
    fireEvent.click(answer('Erê, spas!'));
    expect(choice()).toBe('null');
  });

  it('is carried there by a finger, and lies back in its place when let go of too early', async () => {
    await show();
    // The second one's place is 154 under the bubble.
    await drag(answer('Silav, Hamo!'), [0, -60]);
    expect(choice()).toBe('null');
    await drag(answer('Silav, Hamo!'), [10, -140]);
    expect(choice()).toBe('1');
  });

  it('goes the rest of the way when thrown', async () => {
    await show();
    await drag(answer('Silav, Hamo!'), [0, -70], { flick: true });
    expect(choice()).toBe('1');
  });

  it('is carried out again to take it back', async () => {
    await show({ first: 1 });
    await drag(answer('Silav, Hamo!'), [0, 30]);
    expect(choice()).toBe('1');
    await drag(answer('Silav, Hamo!'), [0, 130]);
    expect(choice()).toBe('null');
  });

  it('takes a finger that hardly moved for a tap', async () => {
    await show();
    await drag(answer('Na, spas.'), [2, -8]);
    expect(choice()).toBe('0');
  });

  it('says which was right once graded, and moves no more', async () => {
    await show({ first: 0, feedback: wrong });
    expect(answer('Silav, Hamo!, Correct').getAttribute('aria-checked')).toBe('false');
    fireEvent.click(answer('Na, spas.'));
    await drag(answer('Na, spas.'), [0, 130]);
    expect(choice()).toBe('0');
    cleanup();
    await show({ first: 1, feedback: right });
    expect(answer('Silav, Hamo!, Correct').getAttribute('aria-checked')).toBe('true');
  });

  it('has whoever’s line it is at the window before it is recorded', async () => {
    await show();
    expect(screen.getByTestId('character-window')).toBeTruthy();
  });
});
