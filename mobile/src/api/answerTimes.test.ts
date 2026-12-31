import { expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { READ_WAIT_MS } from './client';
import { FIRST_QUESTIONS } from './firstQuestions';

/** Node's own part, which this workspace's types do not describe: the plugin is read as the build reads it. */
const MODULE = 'node:module';
const { createRequire } = (await import(/* @vite-ignore */ MODULE)) as { createRequire(from: string): (path: string) => unknown };
const find = createRequire(import.meta.url);
const { giveLimits } = find('../../plugins/withAnswerTimes.cjs') as { giveLimits(application: string): string };

it('gives Android’s network library its time limits before the framework makes its first client', () => {
  const application = 'class MainApplication : Application(), ReactApplication {\n  override fun onCreate() {\n    super.onCreate()\n    loadReactNative(this)\n  }\n}\n';
  const limited = giveLimits(application);
  expect(limited.split('setOkHttpClientFactory')).toHaveLength(2);
  expect(limited.indexOf('super.onCreate()')).toBeLessThan(limited.indexOf('setOkHttpClientFactory'));
  expect(limited.indexOf('setOkHttpClientFactory')).toBeLessThan(limited.indexOf('loadReactNative'));
  expect(giveLimits(limited)).toBe(limited);
  expect(() => giveLimits('class MainApplication')).toThrow();
});

it('waits for what is read less long than the app does, so its dead connection is known when the app asks again', () => {
  const seconds = Number(/withReadTimeout\((\d+), seconds\)/.exec(giveLimits('    super.onCreate()\n'))?.[1]);
  expect(seconds).toBeGreaterThanOrEqual(10);
  expect((seconds + 1) * 1000).toBeLessThan(READ_WAIT_MS);
});

it('sends many questions together, but only once one connection is known to carry them all', () => {
  const limited = giveLimits('    super.onCreate()\n');
  expect(limited).toContain('.dispatcher(sending)');
  const raised = /if \(chain\.connection\(\)\?\.protocol\(\) == okhttp3\.Protocol\.HTTP_2 && .*\) sending\.maxRequestsPerHost = (\d+)/.exec(limited);
  expect(Number(raised?.[1])).toBeGreaterThan(FIRST_QUESTIONS.length);
});

it('is part of the build', () => {
  const app = find('../../app.json') as { expo: { plugins: (string | [string, unknown])[] } };
  expect(app.expo.plugins).toContain('./plugins/withAnswerTimes.cjs');
});
