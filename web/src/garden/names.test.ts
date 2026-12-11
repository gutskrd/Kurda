import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { translator } from '../i18n/I18nProvider';
import { ku } from '../i18n/ku';
import { gardenLabel, gardenName } from './names';

/* One’s own garden is “your garden”; somebody else’s carries their name. Both in Kurdish in every language, with what it means. */

const english = translator(en);
const kurmanci = translator(ku);

describe('the garden’s name', () => {
  it('is “your garden” to its owner, with its meaning beside it', () => {
    expect(gardenName(english)).toEqual({ name: 'Baxçeyê te', meaning: 'Your garden' });
    expect(gardenLabel(english)).toBe('Your garden');
  });

  it('carries the name somebody else goes by', () => {
    expect(gardenName(english, 'Berîvan')).toEqual({ name: 'Baxçeyê Berîvan', meaning: 'Berîvan’s garden' });
    expect(gardenLabel(english, 'Berîvan')).toBe('Berîvan’s garden');
  });

  it('leaves the meaning out in Kurdish, where it is the name itself', () => {
    expect(gardenName(kurmanci)).toEqual({ name: 'Baxçeyê te', meaning: null });
    expect(gardenLabel(kurmanci, 'Berîvan')).toBe('Baxçeyê Berîvan');
  });
});
