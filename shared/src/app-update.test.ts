import { describe, expect, it } from 'vitest';
import { appUpdateFor, appUpdateOf, appVersionHeader, appVersionRuleProblem, compareAppVersions, isAppVersion, parseAppVersionHeader } from './app-update.js';

describe('app versions', () => {
  it('takes the stores’ numbering and nothing else', () => {
    for (const ok of ['1', '1.4', '1.4.2', '10.0.11']) expect(isAppVersion(ok)).toBe(true);
    for (const bad of ['', 'v1.4', '1.4.2.1', '1.4-beta', '1..4', '1.4 ', 12, null, '99999.0']) expect(isAppVersion(bad)).toBe(false);
  });

  it('compares part by part, as numbers', () => {
    expect(compareAppVersions('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareAppVersions('1.4', '1.4.0')).toBe(0);
    expect(compareAppVersions('1.4', '1.4.1')).toBeLessThan(0);
    expect(compareAppVersions('2', '1.99.99')).toBeGreaterThan(0);
  });

  it('reads the header the phone app sends, and only that', () => {
    expect(appVersionHeader('ios', '1.4.0')).toBe('ios/1.4.0');
    expect(parseAppVersionHeader('ios/1.4.0')).toEqual({ platform: 'ios', version: '1.4.0' });
    expect(parseAppVersionHeader('android/2')).toEqual({ platform: 'android', version: '2' });
    for (const bad of [undefined, '', 'web/1.0.0', 'ios', 'ios/', 'ios/1.0/x', 'ios/latest', 'IOS/1.0', 'ios/1.0.0'.padEnd(40, '0')]) {
      expect(parseAppVersionHeader(bad)).toBeNull();
    }
  });
});

describe('what an app is told', () => {
  const rule = { minimum: '1.2.0', latest: '1.5.0' };

  it('must update below the oldest allowed version, may below the newest, and is left alone after', () => {
    expect(appUpdateFor('1.1.9', rule)).toEqual({ required: true, latest: '1.5.0' });
    expect(appUpdateFor('1.2', rule)).toEqual({ required: false, latest: '1.5.0' });
    expect(appUpdateFor('1.5.0', rule)).toBeNull();
    expect(appUpdateFor('1.6.0', rule)).toBeNull();
  });

  it('asks nothing when nothing is set', () => {
    expect(appUpdateFor('0.1', { minimum: null, latest: null })).toBeNull();
    expect(appUpdateFor('0.1', { minimum: '1.0', latest: null })).toEqual({ required: true, latest: null });
  });

  it('names what is wrong with versions an admin types', () => {
    expect(appVersionRuleProblem(rule)).toBeNull();
    expect(appVersionRuleProblem({ minimum: null, latest: null })).toBeNull();
    expect(appVersionRuleProblem({ minimum: 'one', latest: null })).toMatch(/oldest/);
    expect(appVersionRuleProblem({ minimum: null, latest: '1.x' })).toMatch(/newest/);
    expect(appVersionRuleProblem({ minimum: '2.0', latest: '1.9' })).toMatch(/cannot be newer/);
  });

  it('reads the update out of an answer, dropping anything malformed', () => {
    expect(appUpdateOf({ code: 'UPDATE_REQUIRED', update: { required: true, latest: '1.5.0' } })).toEqual({ required: true, latest: '1.5.0' });
    expect(appUpdateOf({ update: { required: false, latest: '<b>' } })).toEqual({ required: false, latest: null });
    for (const bad of [null, 'x', {}, { update: null }, { update: { required: 'yes' } }]) expect(appUpdateOf(bad)).toBeNull();
  });
});
