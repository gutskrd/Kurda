import { describe, expect, it } from 'vitest';
import {
  SIGNUP_AGES,
  SOCIAL_PARTS,
  SOCIAL_RULES,
  childProfileUntil,
  closedHere,
  inForce,
  isChildAgeUntil,
  ruleCountry,
  signupAgeIn,
  signupRefusalOf,
  socialRuleFor,
} from './country-rules.js';
import { PARENTAL_SWITCHES } from './parental.js';

const NOW = new Date('2026-12-18T12:00:00Z');
/** Born in a month that makes them `age` at NOW, the birthday already past this year. */
const aged = (age: number) => ({ year: 2026 - age, month: 1 });

describe('country rules', () => {
  it('names the social parts as a parent’s switches name them, never purchases', () => {
    for (const part of SOCIAL_PARTS) expect(PARENTAL_SWITCHES).toContain(part);
    expect(SOCIAL_PARTS).not.toContain('purchases');
  });

  it('keeps one rule per country, with real dates and ages above 13', () => {
    const countries = SOCIAL_RULES.map((r) => r.country);
    expect(new Set(countries).size).toBe(countries.length);
    for (const rule of [...SOCIAL_RULES, ...SIGNUP_AGES]) {
      expect(rule.country).toMatch(/^[A-Z]{2}$/);
      if (rule.from) expect(Number.isNaN(Date.parse(`${rule.from}T00:00:00Z`))).toBe(false);
    }
    for (const rule of SOCIAL_RULES) expect(rule.opensAt).toBeGreaterThan(13);
  });

  it('closes every social part in Turkey under 15, and opens them at 15', () => {
    const rule = socialRuleFor('TR', aged(14), false, NOW);
    expect(rule?.closes).toEqual([...SOCIAL_PARTS]);
    expect(rule?.opensAt).toBe(15);
    expect(socialRuleFor('TR', aged(15), false, NOW)).toBeNull();
    // a parent’s link does not open what the law closes outright
    expect(socialRuleFor('TR', aged(14), true, NOW)).not.toBeNull();
  });

  it('counts the birth month as not yet, as every age in Hevalo does', () => {
    expect(socialRuleFor('TR', { year: 2011, month: 12 }, false, NOW)).not.toBeNull();
    expect(socialRuleFor('TR', { year: 2011, month: 11 }, false, NOW)).toBeNull();
  });

  it('starts Greece on 1 January 2027 and India on 13 May 2027', () => {
    expect(socialRuleFor('GR', aged(14), false, NOW)).toBeNull();
    expect(socialRuleFor('GR', aged(14), false, new Date('2027-01-01T00:00:00Z'))?.opensAt).toBe(15);
    expect(socialRuleFor('IN', aged(16), false, new Date('2027-05-12T23:59:59Z'))).toBeNull();
    expect(socialRuleFor('IN', aged(16), false, new Date('2027-05-13T00:00:00Z'))?.opensAt).toBe(18);
    expect(inForce(null, NOW)).toBe(true);
  });

  it('keeps the UAE and Azerbaijan closed to every minor', () => {
    for (const country of ['AE', 'AZ']) {
      expect(socialRuleFor(country, aged(17), false, NOW)?.closes).toEqual([...SOCIAL_PARTS]);
      expect(socialRuleFor(country, aged(18), false, NOW)).toBeNull();
    }
  });

  it('gives Australians of 13 to 15 a wall with an end and no letters to strangers, and keeps the rest', () => {
    const rule = socialRuleFor('AU', aged(15), false, NOW);
    expect(rule?.closes).toEqual(['letters']);
    expect(rule?.feedEnds).toBe(true);
    expect(closedHere(rule, 'letters')).toBe(true);
    for (const part of ['chat', 'posts', 'games', 'friends'] as const) expect(closedHere(rule, part)).toBe(false);
    expect(socialRuleFor('AU', aged(16), false, NOW)).toBeNull();
  });

  it('opens Korea and Canada below 14 once a parent is linked', () => {
    for (const country of ['KR', 'CA']) {
      expect(socialRuleFor(country, aged(13), false, NOW)?.parentOpens).toBe(true);
      expect(socialRuleFor(country, aged(13), true, NOW)).toBeNull();
      expect(socialRuleFor(country, aged(14), false, NOW)).toBeNull();
    }
  });

  it('applies nothing without a country, a birth month or a rule there', () => {
    expect(socialRuleFor(null, aged(13), false, NOW)).toBeNull();
    expect(socialRuleFor('XX', aged(13), false, NOW)).toBeNull();
    expect(socialRuleFor('T1', aged(13), false, NOW)).toBeNull();
    expect(socialRuleFor('TR', null, false, NOW)).toBeNull();
    expect(socialRuleFor('NL', aged(13), false, NOW)).toBeNull();
    expect(socialRuleFor(' tr ', aged(13), false, NOW)?.country).toBe('TR');
    expect(closedHere(null, 'chat')).toBe(false);
    expect(ruleCountry('de')).toBe('DE');
    expect(ruleCountry('D')).toBeNull();
  });

  it('raises the age of one’s own account in Korea and Canada now, and India from May 2027', () => {
    expect(signupAgeIn('KR', NOW)).toBe(14);
    expect(signupAgeIn('ca', NOW)).toBe(14);
    expect(signupAgeIn('IN', NOW)).toBe(13);
    expect(signupAgeIn('IN', new Date('2027-05-13T00:00:00Z'))).toBe(18);
    expect(signupAgeIn('TR', NOW)).toBe(13);
    expect(signupAgeIn(null, NOW)).toBe(13);
  });

  it('lets a parent in Korea or Canada make a profile for a 13-year-old, and nowhere else', () => {
    expect(childProfileUntil('KR', NOW)).toBe(14);
    expect(childProfileUntil('CA', NOW)).toBe(14);
    expect(childProfileUntil('IN', new Date('2027-06-01T00:00:00Z'))).toBe(13);
    expect(childProfileUntil('NL', NOW)).toBe(13);
    expect(isChildAgeUntil(aged(13), 14, NOW)).toBe(true);
    expect(isChildAgeUntil(aged(13), 13, NOW)).toBe(false);
    expect(isChildAgeUntil(aged(5), 14, NOW)).toBe(false);
  });

  it('reads a refused sign-up’s age line and whether a parent’s profile is the way in', () => {
    expect(signupRefusalOf({ minimumAge: 14, country: 'KR' }, NOW)).toEqual({ minimumAge: 14, parentMakes: true });
    expect(signupRefusalOf({ minimumAge: 18, country: 'IN' }, new Date('2027-06-01T00:00:00Z'))).toEqual({ minimumAge: 18, parentMakes: false });
    expect(signupRefusalOf({ minimumAge: 13, country: null }, NOW)).toEqual({ minimumAge: 13, parentMakes: true });
    expect(signupRefusalOf(undefined, NOW)).toEqual({ minimumAge: 13, parentMakes: true });
    expect(signupRefusalOf({ minimumAge: '14' }, NOW)).toEqual({ minimumAge: 13, parentMakes: true });
    expect(signupRefusalOf({ minimumAge: 99 }, NOW)).toEqual({ minimumAge: 13, parentMakes: true });
  });
});
