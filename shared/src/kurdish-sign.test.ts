import { describe, expect, it } from 'vitest';
import { KURDISH_SIGNS, LEVEL_SIGN, SIGN_LEVEL, isKurdishSign, writeKurdishTo } from './kurdish-sign.js';
import { ROAD_LEVELS } from './road-plan.js';

describe('Kurdish and you', () => {
  it('starts every road somewhere, and reads a road built before as the answer it stands for', () => {
    for (const sign of KURDISH_SIGNS) expect(ROAD_LEVELS).toContain(SIGN_LEVEL[sign]);
    for (const level of ROAD_LEVELS) expect(SIGN_LEVEL[LEVEL_SIGN[level]]).toBe(level);
  });

  it('starts whoever speaks and does not read with the letters, not with the test', () => {
    expect(SIGN_LEVEL.voice).toBe('some');
    expect(SIGN_LEVEL.speak).toBe('talk');
  });

  it('says a friend may write in Kurdish to whoever understands it, spoken or not', () => {
    expect(KURDISH_SIGNS.filter((s) => writeKurdishTo(s))).toEqual(['speak', 'hear', 'voice']);
    expect(writeKurdishTo(null)).toBe(false);
    expect(writeKurdishTo(undefined)).toBe(false);
  });

  it('knows its own four and nothing else', () => {
    expect(KURDISH_SIGNS.every(isKurdishSign)).toBe(true);
    for (const v of ['fluent', '', null, 1, 'toString']) expect(isKurdishSign(v)).toBe(false);
  });
});
