import { createContext, useContext } from 'react';

/**
 * What Return does on a one-line answer in a lesson: checks it, when it can be checked, as Enter does on the website.
 * Outside a lesson there is none, and Return only closes the keyboard.
 */
export const SubmitAnswerContext = createContext<(() => void) | null>(null);

export function useSubmitAnswer(): (() => void) | null {
  return useContext(SubmitAnswerContext);
}
