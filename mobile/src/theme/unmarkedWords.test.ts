import { expect, it } from 'vitest';

/** Node's own part, which this workspace's types do not describe: the plugin is read as the build reads it. */
const MODULE = 'node:module';
const { createRequire } = (await import(/* @vite-ignore */ MODULE)) as { createRequire(from: string): (path: string) => unknown };
const find = createRequire(import.meta.url);
const { leaveUnmarked } = find('../../plugins/withUnmarkedWords.cjs') as { leaveUnmarked(activity: string): string };

it('tells Android’s fields once that there is no spelling checker, and leaves every other service alone', () => {
  const activity = 'import com.facebook.react.ReactActivity\n\nclass MainActivity : ReactActivity() {\n  override fun getMainComponentName(): String = "main"\n}\n';
  const told = leaveUnmarked(activity);
  expect(told.split('override fun getSystemService')).toHaveLength(2);
  expect(told).toContain('TEXT_SERVICES_MANAGER_SERVICE');
  expect(told).toContain('else super.getSystemService(name)');
  expect(told.indexOf('getSystemService')).toBeLessThan(told.indexOf('getMainComponentName'));
  expect(leaveUnmarked(told)).toBe(told);
  expect(() => leaveUnmarked('class Window')).toThrow();
});

it('is part of the build', () => {
  const app = find('../../app.json') as { expo: { plugins: (string | [string, unknown])[] } };
  expect(app.expo.plugins).toContain('./plugins/withUnmarkedWords.cjs');
});
