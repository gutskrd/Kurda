/** The recovery codes as the console hands them over: copied, or saved as a small text file, never sent anywhere. */
import { saveFile } from './saveFile';

/** The file's words: what the codes are for and how to keep them, then the codes. */
export function recoveryCodesText(codes: readonly string[], madeOn = new Date()): string {
  const day = madeOn.toISOString().slice(0, 10);
  return [
    'Hevalo admin console: recovery codes',
    `Made on ${day}. Each code opens the console once if you lose your passkey or phone.`,
    'Keep this file private. Making a new set ends this one.',
    '',
    ...codes.map((code, i) => `${String(i + 1).padStart(2, ' ')}. ${code}`),
    '',
  ].join('\n');
}

export function saveRecoveryCodes(codes: readonly string[]): void {
  saveFile('hevalo-admin-recovery-codes.txt', recoveryCodesText(codes), 'text/plain;charset=utf-8');
}

/** Copy the codes, one to a line; false where the browser would not let the page write to the clipboard. */
export async function copyRecoveryCodes(codes: readonly string[]): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(codes.join('\n'));
    return true;
  } catch {
    return false;
  }
}
