import { describe, expect, it } from 'vitest';
import { limitConcurrency } from './upload-queue.js';

describe('uploads a few at a time', () => {
  it('runs at most n at once, the rest in the order added, each answering its own caller', async () => {
    const run = limitConcurrency(2);
    const started: number[] = [];
    const finish: Array<() => void> = [];
    const answers = [1, 2, 3, 4].map((n) =>
      run(
        () =>
          new Promise<number>((resolve) => {
            started.push(n);
            finish.push(() => resolve(n * 10));
          }),
      ),
    );
    await Promise.resolve();
    expect(started).toEqual([1, 2]);
    finish.shift()!();
    await answers[0];
    await Promise.resolve();
    expect(started).toEqual([1, 2, 3]);
    while (finish.length > 0) {
      finish.shift()!();
      await new Promise((r) => setTimeout(r, 0));
    }
    expect(await Promise.all(answers)).toEqual([10, 20, 30, 40]);
    expect(started).toEqual([1, 2, 3, 4]);
  });

  it('moves on past a task that fails', async () => {
    const run = limitConcurrency(1);
    const failed = run(() => Promise.reject(new Error('offline')));
    const next = run(async () => 'next');
    await expect(failed).rejects.toThrow('offline');
    expect(await next).toBe('next');
  });
});
