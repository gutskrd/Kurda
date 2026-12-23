// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// react-native-web with the accessibility state kept, so the test can see the button busy.
vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('./testing/navigation'));
vi.mock('../../navigation/hardwareBack', () => import('../../navigation/testing/hardwareBack'));
import { useState } from 'react';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { navigation, swipeBack } from './testing/navigation';
import { onHaptic, resetHaptics } from '../../feedback/haptics';
import { PACING, type HapticEvent } from '../../feedback/hapticPacing';
import { TRANSLATIONS } from '../../i18n/translations';
import { pressBack, resetHardwareBack } from '../../navigation/testing/hardwareBack';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { GuideField } from './GuideField';
import { StepFlow, type FlowStep, type StepOutcome } from './StepFlow';

/*
 * One question per screen: a refused answer stays with a line under the field; a passing one gets a tick and the next
 * question; the chevron goes back a question, and out from the first; a refusal about an earlier answer goes back to
 * it; and the last step finishes the flow.
 */

patchReactNativeWeb({ reduceMotion: true });
const en = TRANSLATIONS.en;

let felt: HapticEvent[] = [];
let stop: () => void = () => undefined;

beforeEach(() => {
  resetHaptics();
  felt = [];
  // What each answer means; the soft press every button gives is tested with the buttons (theme/Pressable).
  stop = onHaptic((e) => e !== 'press' && felt.push(e));
});
afterEach(() => {
  stop();
  cleanup();
  resetHardwareBack();
});

/** A two-question flow: a name that must not be empty, then a word the server has the last say on. */
function Flow({
  onFinish,
  onExit,
  presented,
  commit,
}: {
  onFinish: () => void;
  onExit?: () => void;
  presented?: boolean;
  commit: (word: string) => Promise<StepOutcome>;
}) {
  const [name, setName] = useState('');
  const [word, setWord] = useState('');
  const steps: FlowStep[] = [
    {
      key: 'name',
      question: 'What is your name?',
      says: 'Hello there.',
      check: () => (name.trim() ? null : 'Say a name first.'),
      render: (tools) => <GuideField tools={tools} value={name} onChangeText={setName} label="Name" testID="name" />,
    },
    {
      key: 'word',
      question: 'A word?',
      says: 'Any word.',
      action: 'Send',
      render: (tools) => <GuideField tools={tools} value={word} onChangeText={setWord} label="Word" last testID="word" />,
      commit: () => commit(word),
    },
  ];
  return <StepFlow steps={steps} onFinish={onFinish} onExit={onExit} presented={presented} />;
}

/** A step on its way out has gone. */
async function turned(): Promise<void> {
  await waitFor(() => expect(document.querySelector('[data-testid^="slide-out"]')).toBeNull());
}

async function press(name: string): Promise<void> {
  await turned();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

const bar = () => screen.getByRole('progressbar');
const bubble = () => screen.getByTestId('speech-bubble').textContent;

describe('StepFlow', () => {
  it('refuses an empty answer with a line under the field and Hevalo’s doubt, and stays on the question', async () => {
    renderWithProviders(<Flow onFinish={() => undefined} commit={async () => ({ ok: true })} />);
    expect(bubble()).toBe('Hello there.');
    expect(bar().getAttribute('aria-valuenow')).toBe('1');
    await press(en['common.continue']);
    expect(screen.getByTestId('step-error').textContent).toBe('Say a name first.');
    expect(bubble()).toBe(en['guide.refused.says']);
    expect(screen.getByText('What is your name?')).toBeTruthy();
    expect(felt).toEqual([]);
  });

  it('takes the line away as soon as the answer changes', async () => {
    renderWithProviders(<Flow onFinish={() => undefined} commit={async () => ({ ok: true })} />);
    await press(en['common.continue']);
    expect(screen.getByTestId('step-error')).toBeTruthy();
    fireEvent.change(screen.getByTestId('name'), { target: { value: 'R' } });
    expect(screen.queryByTestId('step-error')).toBeNull();
  });

  it('moves on when the answer passes, with a tick, the next question and the bar a step fuller', async () => {
    renderWithProviders(<Flow onFinish={() => undefined} commit={async () => ({ ok: true })} />);
    fireEvent.change(screen.getByTestId('name'), { target: { value: 'Rojda' } });
    await press(en['common.continue']);
    expect(await screen.findByText('A word?')).toBeTruthy();
    expect(felt).toEqual(['select']);
    expect(bar().getAttribute('aria-valuenow')).toBe('2');
    expect(bubble()).toBe('Any word.');
    // The step before is on its way out, to the start side, and then gone.
    await turned();
    expect(screen.queryByText('What is your name?')).toBeNull();
  });

  it('goes on from the keyboard’s return key as it does from the button', async () => {
    renderWithProviders(<Flow onFinish={() => undefined} commit={async () => ({ ok: true })} />);
    fireEvent.change(screen.getByTestId('name'), { target: { value: 'Rojda' } });
    await act(async () => {
      fireEvent.keyDown(screen.getByTestId('name'), { key: 'Enter', code: 'Enter' });
    });
    expect(await screen.findByText('A word?')).toBeTruthy();
  });

  it('goes back a question with the answer kept, and out of the flow from the first', async () => {
    const onExit = vi.fn();
    renderWithProviders(<Flow onFinish={() => undefined} onExit={onExit} commit={async () => ({ ok: true })} />);
    fireEvent.change(screen.getByTestId('name'), { target: { value: 'Rojda' } });
    await press(en['common.continue']);
    await screen.findByText('A word?');
    await press(en['common.back']);
    expect(await screen.findByText('What is your name?')).toBeTruthy();
    await turned();
    expect((screen.getByTestId('name') as HTMLInputElement).value).toBe('Rojda');
    expect(bar().getAttribute('aria-valuenow')).toBe('1');
    await press(en['common.back']);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('goes back a question on Android’s back too, and leaves Android’s back to the screen on the first', async () => {
    const onExit = vi.fn();
    renderWithProviders(<Flow onFinish={() => undefined} onExit={onExit} commit={async () => ({ ok: true })} />);
    expect(pressBack()).toBe(false);
    fireEvent.change(screen.getByTestId('name'), { target: { value: 'Rojda' } });
    await press(en['common.continue']);
    await screen.findByText('A word?');
    await act(async () => {
      expect(pressBack()).toBe(true);
    });
    expect(await screen.findByText('What is your name?')).toBeTruthy();
    await turned();
    expect((screen.getByTestId('name') as HTMLInputElement).value).toBe('Rojda');
    expect(pressBack()).toBe(false);
    expect(onExit).not.toHaveBeenCalled();
  });

  it('goes back a question on the iOS swipe too, but is pulled away whole when it was opened over the app', async () => {
    const onExit = vi.fn();
    const later = async (presented: boolean): Promise<void> => {
      renderWithProviders(<Flow onFinish={() => undefined} onExit={onExit} presented={presented} commit={async () => ({ ok: true })} />);
      fireEvent.change(screen.getByTestId('name'), { target: { value: 'Rojda' } });
      await press(en['common.continue']);
      await screen.findByText('A word?');
      await turned();
      navigation.goBack.mockClear();
      act(swipeBack);
    };
    await later(false);
    expect(await screen.findByText('What is your name?')).toBeTruthy();
    expect(navigation.goBack).not.toHaveBeenCalled();
    cleanup();
    await later(true);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('closes from the first question when it was opened over the app, and goes back a question after it', async () => {
    const onExit = vi.fn();
    renderWithProviders(<Flow onFinish={() => undefined} onExit={onExit} presented commit={async () => ({ ok: true })} />);
    expect(screen.queryByRole('button', { name: en['common.back'] })).toBeNull();
    fireEvent.change(screen.getByTestId('name'), { target: { value: 'Rojda' } });
    await press(en['common.continue']);
    await screen.findByText('A word?');
    await press(en['common.back']);
    expect(await screen.findByText('What is your name?')).toBeTruthy();
    await press(en['common.close']);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('has no way back from the first question when the flow has no way out', async () => {
    renderWithProviders(<Flow onFinish={() => undefined} commit={async () => ({ ok: true })} />);
    expect(screen.queryByRole('button', { name: en['common.back'] })).toBeNull();
  });

  it('says the server’s refusal under the field and stays, with the button busy meanwhile', async () => {
    let answer: (out: StepOutcome) => void = () => undefined;
    const commit = () => new Promise<StepOutcome>((resolve) => (answer = resolve));
    renderWithProviders(<Flow onFinish={() => undefined} commit={commit} />);
    fireEvent.change(screen.getByTestId('name'), { target: { value: 'Rojda' } });
    await press(en['common.continue']);
    await screen.findByText('A word?');
    fireEvent.change(screen.getByTestId('word'), { target: { value: 'av' } });
    await press('Send');
    expect(screen.getByRole('button', { name: 'Send' }).getAttribute('aria-busy')).toBe('true');
    // A person takes longer than the pacer's gap between two buzzes.
    await new Promise((resolve) => setTimeout(resolve, PACING.minGapMs + 10));
    await act(async () => answer({ ok: false, error: 'Not that word.', says: 'Another word, maybe?' }));
    expect(screen.getByTestId('step-error').textContent).toBe('Not that word.');
    expect(bubble()).toBe('Another word, maybe?');
    expect(screen.getByText('A word?')).toBeTruthy();
    // The server refused something that was asked for: felt as that, after the tick of the step before it.
    expect(felt).toEqual(['select', 'error']);
  });

  it('goes back to the question a refusal is about, with the line under its field', async () => {
    renderWithProviders(<Flow onFinish={() => undefined} commit={async () => ({ ok: false, error: 'Not that name.', at: 'name' })} />);
    fireEvent.change(screen.getByTestId('name'), { target: { value: 'Rojda' } });
    await press(en['common.continue']);
    await screen.findByText('A word?');
    await press('Send');
    expect(await screen.findByText('What is your name?')).toBeTruthy();
    expect(screen.getByTestId('step-error').textContent).toBe('Not that name.');
    expect(bar().getAttribute('aria-valuenow')).toBe('1');
  });

  it('finishes the flow when the last step goes through, felt as an outcome', async () => {
    const onFinish = vi.fn();
    renderWithProviders(<Flow onFinish={onFinish} commit={async () => ({ ok: true })} />);
    fireEvent.change(screen.getByTestId('name'), { target: { value: 'Rojda' } });
    await press(en['common.continue']);
    await screen.findByText('A word?');
    // A person takes longer than the pacer's gap between two taps; a test that did not lost the second buzz.
    await new Promise((resolve) => setTimeout(resolve, PACING.minGapMs + 10));
    await press('Send');
    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    // A tick for the first answer; the last, which finishes what the flow was for, is felt as an outcome.
    expect(felt).toEqual(['select', 'correct']);
  });

  it('stays a moment on a step that asks to, with nothing to press and nothing spinning, then goes on', async () => {
    const onFinish = vi.fn();
    renderWithProviders(<Flow onFinish={onFinish} commit={async () => ({ ok: true, hold: 120 })} />);
    fireEvent.change(screen.getByTestId('name'), { target: { value: 'Rojda' } });
    await press(en['common.continue']);
    await screen.findByText('A word?');
    await press('Send');
    const send = screen.getByRole('button', { name: 'Send' });
    expect(send.getAttribute('aria-disabled')).toBe('true');
    expect(send.getAttribute('aria-busy')).not.toBe('true');
    expect(onFinish).not.toHaveBeenCalled();
    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
  });
});

/** Three steps where the first two can be skipped to the third, and the second is a choice with its own buttons. */
function Skippable({ journey, onStep }: { journey?: { before: number; count: number; carriedOn?: boolean }; onStep?: (key: string) => void }) {
  const steps: FlowStep[] = [
    { key: 'one', question: 'One', says: 'First.', skipTo: 'three', render: () => null },
    {
      key: 'two',
      question: 'Two',
      says: 'Second.',
      skipTo: 'three',
      choices: true,
      render: (tools) => (
        <button type="button" onClick={() => tools.goTo('three')}>
          Pick
        </button>
      ),
    },
    { key: 'three', question: 'Three', says: 'Third.', render: () => null },
  ];
  return <StepFlow steps={steps} onFinish={() => undefined} journey={journey} onStep={onStep} />;
}

describe('StepFlow’s ways on', () => {
  it('skips to the step named, and says each step it reaches', async () => {
    const onStep = vi.fn();
    renderWithProviders(<Skippable onStep={onStep} />);
    expect(onStep).toHaveBeenLastCalledWith('one');
    await act(async () => {
      fireEvent.click(screen.getByTestId('step-skip'));
    });
    expect(await screen.findByText('Three')).toBeTruthy();
    expect(onStep).toHaveBeenLastCalledWith('three');
    expect(bar().getAttribute('aria-valuenow')).toBe('3');
    expect(screen.queryByTestId('step-skip')).toBeNull();
  });

  it('leaves the main button out of a choice, whose own buttons go on', async () => {
    renderWithProviders(<Skippable />);
    await press(en['common.continue']);
    expect(await screen.findByText('Two')).toBeTruthy();
    expect(screen.queryByTestId('step-continue')).toBeNull();
    await press('Pick');
    expect(await screen.findByText('Three')).toBeTruthy();
  });

  it('counts its steps as part of a longer journey', () => {
    renderWithProviders(<Skippable journey={{ before: 8, count: 12 }} />);
    expect(bar().getAttribute('aria-valuenow')).toBe('9');
    expect(bar().getAttribute('aria-valuemax')).toBe('12');
  });
});
