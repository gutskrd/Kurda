import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderSite } from '../test/utils';
import { Landing } from '../pages/Landing';
import { Faq } from '../pages/Faq';
import { en } from '../i18n/en';
import { GARDEN_LEVELS } from '@kurda/shared';
import { dropsFor } from './GardenGrowth';

/**
 * The front page's and the FAQ's promises, held to what the product does. The front page: new land opens after the
 * drops poured the shared garden rules ask and nothing in a garden dies (shared garden.ts), the phone apps are coming rather
 * than out, and nothing claims people, numbers or praise it cannot show. The FAQ: XP only from lessons, reviews, stories
 * and online games with other people, leagues optional.
 */
describe('what the front page promises', () => {
  it('opens new land after the drops poured the shared garden rules ask', () => {
    expect(dropsFor(1)).toBe(0);
    expect(dropsFor(2)).toBe(GARDEN_LEVELS[0]!.poured);
    expect(dropsFor(3)).toBe(GARDEN_LEVELS[1]!.poured);
    expect(en['landing.garden.from']).toContain('{count}');
  });

  it('says water comes from the well, not from lessons', () => {
    expect(en['landing.garden.lead']).not.toMatch(/lessons bring water/i);
    expect(en['landing.garden.title']).not.toMatch(/water/i);
  });

  it('promises nothing in a garden dies, as no garden rule takes anything away', () => {
    expect(en['landing.garden.lead']).toMatch(/Nothing in it ever dies/);
    expect(Object.keys(en).some((k) => /^garden\..*(wilt|wither|die)/i.test(k))).toBe(false);
  });

  it('claims no people, numbers, ratings or press it cannot show', () => {
    const { container } = renderSite(<Landing />);
    const text = container.textContent ?? '';
    expect(text).not.toMatch(/\d[\d,.]*\s*(k|m)?\s*(users|learners|people|members|downloads|students)/i);
    expect(text).not.toMatch(/★|rated|reviews|as seen in|award|trusted by/i);
  });

  it('names no listening or speaking exercise on the front page without saying which lessons have them', () => {
    const lines = Object.entries(en).filter(([k, v]) => k.startsWith('landing.') && /(listening|speaking) exercises|listen and speak/i.test(v));
    for (const [k, v] of lines) expect(v, k).toMatch(/in lessons (that have them|with speaking exercises)|coming soon/i);
  });
});

describe('what the FAQ promises', () => {
  it('says the leagues are a choice', () => {
    renderSite(<Faq />);
    const answer = screen.getByText('What are XP, leagues and Zêr?').closest('details')!;
    expect(within(answer).getByText(/leagues are optional, and you can leave them in settings/i)).toBeInTheDocument();
  });

  it('says where XP comes from, and that few games played alone and none on one phone earn it', () => {
    renderSite(<Faq />);
    const answer = screen.getByText('What are XP, leagues and Zêr?').closest('details')!;
    expect(answer.textContent).toMatch(/XP is what lessons, reviews, stories and games played online with other people earn you/);
    expect(answer.textContent).toMatch(/most games played alone, and all on one phone, earn none/);
    expect(answer.textContent).not.toMatch(/stories and games earn you/);
  });

  it('says what an account is for, and what is open to everyone', () => {
    renderSite(<Faq />);
    const answer = screen.getByText('Do I need an account?').closest('details')!;
    expect(answer.textContent).toMatch(/you can try the app without one/i);
    expect(answer.textContent).toMatch(/friends, messages, posts and the shop, you need a free account/i);
  });
});
