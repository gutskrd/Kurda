import { describe, expect, it } from 'vitest';
import { asksForProof } from './no-proof.js';

describe('nobody has to prove they are Kurdish', () => {
  it.each([
    'You’re not a real Kurd.',
    'you are not even kurdish lol',
    'u aint kurdish',
    'Your Kurdish is so bad',
    'Fake Kurd!',
    'Tu ne kurd î.',
    'tu kurdê rast nînî',
    'Kurdiya te xirab e',
    'تۆ کورد نیت',
    'کوردی ڕاستەقینە نیت!',
    'کوردییەکەت خراپە',
    'Je bent geen echte Koerd',
    'Je Koerdisch is echt slecht',
    'Du bist kein echter Kurde',
    'Dein Kurdisch ist peinlich',
    'No eres un verdadero kurdo',
    'Tu kurdo es muy malo',
    'Tu n’es pas un vrai Kurde',
    'Ton kurde est nul',
    'Sen gerçek Kürt değilsin',
    'Kürtçen çok kötü',
    'أنت لست كردياً',
    'كردي مزيف',
    'تو کرد واقعی نیستی',
    'کردی‌ات بد است',
  ])('asks before %s', (text) => expect(asksForProof(text)).toBe(true));

  it.each([
    '',
    'My Kurdish is bad, sorry!',
    'I’m not Kurdish, but I love the language.',
    'Kurdiya min xirab e',
    'Ez ne kurd im, lê ez hîn dibim.',
    'Tu kurd î?',
    'Kurdiya te gelek xweş e!',
    'Your Kurdish is so good!',
    'تۆ کوردیت؟',
    'کوردییەکەت زۆر خۆشە',
    'Je Koerdisch is echt goed!',
    'Mein Kurdisch ist schlecht',
    'Kürtçen çok güzel',
    'أنا لست كردياً',
    'من کرد نیستم',
    'You are not alone. Kurdish is hard for everyone.',
  ])('lets %s go', (text) => expect(asksForProof(text)).toBe(false));
});
