import { describe, expect, it } from 'vitest';
import { emailMeant } from './emailMeant';

describe('the address probably meant', () => {
  it('finds a slip of one letter, or two that changed places, in a well-known name', () => {
    for (const slip of ['gmial.com', 'gmai.com', 'gmaill.com', 'gnail.com', 'gamil.com', 'gmali.com']) expect(emailMeant(`dilnaz@${slip}`)).toBe('dilnaz@gmail.com');
    expect(emailMeant('dilnaz@hotmial.com')).toBe('dilnaz@hotmail.com');
    expect(emailMeant('dilnaz@outlok.com')).toBe('dilnaz@outlook.com');
    expect(emailMeant('dilnaz@icoud.com')).toBe('dilnaz@icloud.com');
    // Its country stays.
    expect(emailMeant('dilnaz@hotmal.fr')).toBe('dilnaz@hotmail.fr');
    expect(emailMeant('dilnaz@yahooo.co.uk')).toBe('dilnaz@yahoo.co.uk');
  });

  it('finds a slipped ending', () => {
    expect(emailMeant('dilnaz@gmail.con')).toBe('dilnaz@gmail.com');
    expect(emailMeant('dilnaz@gmail.co')).toBe('dilnaz@gmail.com');
    expect(emailMeant('dilnaz@hotmail.cm')).toBe('dilnaz@hotmail.com');
    expect(emailMeant('dilnaz@example.con')).toBe('dilnaz@example.com');
  });

  it('keeps the part before the @ as it was written', () => {
    expect(emailMeant('Dilnaz.K+hevalo@Gmial.com')).toBe('Dilnaz.K+hevalo@gmail.com');
  });

  it('asks nothing about an address that may well be right', () => {
    for (const right of ['gmail.com', 'GMAIL.com', 'hotmail.de', 'hotmail.co.uk', 'yahoo.com.tr', 'outlook.com', 'mail.com', 'email.com', 'ymail.com', 'example.co', 'uni-koeln.de', 'live.nl', 'gmx.net']) {
      expect(emailMeant(`dilnaz@${right}`), right).toBeNull();
    }
    expect(emailMeant('dilnaz')).toBeNull();
    expect(emailMeant('')).toBeNull();
  });
});
