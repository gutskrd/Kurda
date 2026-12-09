/**
 * The checks the editor shows while typing, the same `validateStory` (@kurda/shared) the API runs, and where each
 * problem is: named for a person and found as a field on the page.
 */
import { isStorySlug, storyParagraphs, validateStory, type StoryProblem } from '@kurda/shared';
import { localeName } from '../format';
import { draftFromForm, evidenceText, looksRandomSlug, type StoryForm } from './form';

export interface LiveChecks {
  /** The API would refuse to save the draft: these must go first. */
  blocking: StoryProblem[];
  /** Fine in a draft, but stop it being submitted or published. */
  beforePublish: StoryProblem[];
  /** Worth a second look; never stop anything. */
  warnings: StoryProblem[];
}

const problemKey = (p: StoryProblem): string => `${p.code}|${p.path}|${p.message}`;

/**
 * The checks shown while typing: `validateStory` at the draft stage (what a save refuses) and the publish stage, plus
 * the slug, which the API checks in its request schema. The editor adds two warnings of its own: a random or changed
 * published address, and evidence whose words were edited since it was chosen.
 */
export function liveChecks(form: StoryForm, opts: { publishedBefore?: boolean; savedSlug?: string } = {}): LiveChecks {
  const draft = draftFromForm(form);
  const atDraft = validateStory(draft, 'draft');
  const atPublish = validateStory(draft, 'publish');
  const blocking = [...atDraft.errors];
  const warnings = [...atPublish.warnings];
  if (!isStorySlug(draft.slug)) {
    blocking.unshift({
      code: 'SLUG',
      path: 'slug',
      message: 'use 3 to 80 lower-case Latin letters, digits and dashes',
    });
  } else if (looksRandomSlug(draft.slug)) {
    warnings.unshift({
      code: 'SLUG_RANDOM',
      path: 'slug',
      message: 'the address ends in random letters: replace them with a word or two in Latin letters',
    });
  } else if (opts.publishedBefore && opts.savedSlug && draft.slug !== opts.savedSlug) {
    warnings.unshift({
      code: 'SLUG_CHANGED',
      path: 'slug',
      message: `links to the old address (${opts.savedSlug}) will stop working`,
    });
  }
  // Evidence that kept its place while the words there changed may no longer hold the answer.
  const paragraphs = storyParagraphs(draft.body);
  form.questions.forEach((q, i) => {
    const now = evidenceText(paragraphs, q.evidenceParagraph, q.evidenceSentence);
    if (q.evidenceQuote === null || now === null || now === q.evidenceQuote) return;
    const sentence = q.evidenceSentence !== null;
    warnings.push({
      code: 'EVIDENCE_CHANGED',
      path: `questions[${i}].${sentence ? 'evidenceSentence' : 'evidenceParagraph'}`,
      message: `the ${sentence ? 'sentence' : 'paragraph'} it points at was changed: check it still holds the answer`,
    });
  });
  const blocked = new Set(blocking.map(problemKey));
  return {
    blocking,
    beforePublish: atPublish.errors.filter((p) => !blocked.has(problemKey(p))),
    warnings,
  };
}

/** `list` without repeats, as the live checks and the server's reply often name the same problem. */
export function dedupeProblems(list: readonly StoryProblem[]): StoryProblem[] {
  const seen = new Set<string>();
  return list.filter((p) => {
    const k = problemKey(p);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** The questions open at first, by key: all of a short bank, else the ones a save would be refused for. */
export function questionsOpenAtFirst(form: StoryForm): Set<string> {
  if (form.questions.length <= 3) return new Set(form.questions.map((q) => q.key));
  const blocking = liveChecks(form).blocking;
  return new Set(form.questions.filter((_, i) => problemsAt(blocking, `questions[${i}]`).length > 0).map((q) => q.key));
}

/**
 * The problems at `path` or inside it: 'questions[3]' takes
 * 'questions[3].options[1]' but not 'questions[30]'. With `exact`, only those
 * at the path itself.
 */
export function problemsAt(problems: readonly StoryProblem[], path: string, exact = false): StoryProblem[] {
  return problems.filter(
    (p) => p.path === path || (!exact && (p.path.startsWith(`${path}.`) || p.path.startsWith(`${path}[`))),
  );
}

const FIELD_NAME: Record<string, string> = {
  dialect: 'Variety',
  level: 'Level',
  language: 'Language',
  title: 'Title',
  slug: 'Address',
  summary: 'Summary',
  body: 'Text',
  category: 'Category',
  tradition: 'Tradition',
  author: 'Author',
  source: 'Source',
  sourceUrl: 'Source address',
  attributionNote: 'Attribution note',
  cover: 'Cover',
  readingMinutes: 'Reading time',
  translations: 'Translation',
  metaTranslations: 'Title and summary',
  translationReview: 'Review',
  text: 'text',
  url: 'address',
  type: 'kind',
  note: 'note',
  glossary: 'Glossary',
  questions: 'Questions',
  meanings: 'meaning',
  prompt: 'prompt',
  promptEn: 'prompt in English',
  options: 'options',
  correctIndex: 'right answer',
  explanation: 'explanation',
  explanationEn: 'English explanation',
  evidenceParagraph: 'evidence',
  evidenceSentence: 'evidence sentence',
  kind: 'kind',
};

/** The names a language follows ("Translation (German)"). */
const BY_LANGUAGE = new Set(['meaning', 'Translation', 'Title and summary', 'Review']);

/** Where a problem is, for a person: 'questions[2].options[0]' → "Question 3 · option 1". */
export function describePath(path: string): string {
  const parts: string[] = [];
  for (const segment of path.split('.')) {
    const m = /^(\w+)\[(\d+)\]$/.exec(segment);
    if (m) {
      const n = Number(m[2]) + 1;
      parts.push(
        m[1] === 'questions'
          ? `Question ${n}`
          : m[1] === 'glossary'
            ? `Glossary word ${n}`
            : m[1] === 'paragraphs'
              ? `Paragraph ${n}`
              : m[1] === 'options'
                ? `option ${n}`
                : m[1] === 'reflections'
                  ? `To think about ${n}`
                  : m[1] === 'notes'
                    ? `Note ${n}`
                    : m[1] === 'sources'
                      ? `Source ${n}`
                      : `${m[1]} ${n}`,
      );
    } else if (parts.length > 0 && BY_LANGUAGE.has(parts[parts.length - 1]!)) {
      // 'translations.de' reads as "Translation (German)", 'glossary[0].meanings.de' as "meaning (German)".
      parts[parts.length - 1] = `${parts[parts.length - 1]} (${localeName(segment)})`;
    } else if (segment === 'body' && /^notes\[\d+\](\.translations\.[a-z]+)?\.body$/.test(path)) {
      parts.push('text');
    } else if ((segment === 'body' && path !== 'body') || segment === 'term') {
      // 'body.paragraphs[1]' reads as "Paragraph 2", 'glossary[0].term' as "Glossary word 1".
      continue;
    } else {
      parts.push(FIELD_NAME[segment] ?? segment);
    }
  }
  return parts.join(' · ');
}

/** The element id of the field a path names, so a problem can take the editor to it. */
export function fieldId(path: string): string {
  return `story-${path.replace(/[^A-Za-z0-9]+/g, '-').replace(/-+$/, '')}`;
}

/** The ids to try for a path, nearest first: a field, then what holds it ('questions[2].options' → 'questions[2]'). */
export function fieldIdsFor(path: string): string[] {
  const ids: string[] = [];
  let p = path;
  for (;;) {
    ids.push(fieldId(p));
    const cut = Math.max(p.lastIndexOf('.'), p.lastIndexOf('['));
    if (cut <= 0) break;
    p = p.slice(0, cut);
  }
  return ids;
}
