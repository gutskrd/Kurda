import { act } from '@testing-library/react';
import { onTestFinished, vi } from 'vitest';
import type { AlertButton } from 'react-native';
import { Alert } from '../theme/Alert';

/**
 * Records the questions asked during the current test, among them a list of actions where no app sheet is mounted
 * (theme/actionSheet.ts): each one's title, message and buttons, and a way to press a button by its words.
 */
export function watchDialogs() {
  const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  onTestFinished(() => alert.mockRestore());
  const buttonsOf = (call: number): AlertButton[] => (alert.mock.calls[call]?.[2] as AlertButton[] | undefined) ?? [];
  return {
    count: () => alert.mock.calls.length,
    title: (call: number) => alert.mock.calls[call]?.[0],
    message: (call: number) => alert.mock.calls[call]?.[1],
    choices: (call: number) => buttonsOf(call).map((b) => b.text ?? ''),
    press: (call: number, text: string) => {
      const button = buttonsOf(call).find((b) => b.text === text);
      if (!button) throw new Error(`no "${text}" in dialog ${call}`);
      act(() => button.onPress?.());
    },
  };
}
