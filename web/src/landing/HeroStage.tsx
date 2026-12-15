import { useMemo } from 'react';
import { GARDEN_KINDS, fireLevel, signatureLayout, signatureSvg, storyCoverPath } from '@kurda/shared';
import { pictureUrl } from '../garden/GardenScene';
import { useT } from '../i18n/I18nProvider';
import { CheckIcon } from '../components/icons';
import { Fire } from '../components/Fire';
import { FIRST_WORDS, PEOPLE } from './samples';
import { Ku } from './parts';

/**
 * Hevalo as it is used, laid around a phone on the front page: on its screen a lesson's question just answered, and
 * floating round it a picture a member posted with the mark the server puts on it, a letter from a pen pal, the
 * streak's fire and the tree a lesson waters. Every piece is the app's own art and words; it is a picture of the app,
 * so it is hidden from assistive technology, and the sections below show each part properly.
 */

/** The size the posted picture is stored at, so its mark is drawn as the server would draw it. */
const POSTED = { width: 1280, height: 720 } as const;

/** The posted picture's mark, placed as a share of the picture so it scales with the card. */
function useMark(handle: string): { src: string; style: React.CSSProperties } {
  return useMemo(() => {
    const layout = signatureLayout(POSTED.width, POSTED.height, handle);
    return {
      src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(signatureSvg(layout, handle))}`,
      style: {
        width: `${(layout.w / POSTED.width) * 100}%`,
        right: `${((POSTED.width - layout.x - layout.w) / POSTED.width) * 100}%`,
        bottom: `${((POSTED.height - layout.y - layout.h) / POSTED.height) * 100}%`,
      },
    };
  }, [handle]);
}

export function HeroStage(): React.JSX.Element {
  const t = useT();
  const word = FIRST_WORDS[0]!;
  const mark = useMark('rojin');

  return (
    <div className="fp-hs" aria-hidden="true">
      <figure className="fp-hs-card fp-hs-post">
        <div className="fp-hs-who">
          <img className="fp-hs-face" src={PEOPLE.rojin.avatar} alt="" width={28} height={28} decoding="async" />
          <span className="fp-hs-name">{PEOPLE.rojin.name}</span>
          <span className="fp-hs-handle">@rojin</span>
        </div>
        <div className="fp-hs-picture">
          {/* Lazy, as the post is hidden on a phone, where a hidden lazy picture is never fetched. */}
          <img src={storyCoverPath('siyabend') ?? undefined} alt="" width={640} height={360} loading="lazy" decoding="async" />
          <img className="fp-hs-mark" src={mark.src} alt="" style={mark.style} />
        </div>
        <figcaption className="fp-hs-caption">
          <Ku>Siyabend û Xecê</Ku>
        </figcaption>
      </figure>

      <div className="fp-hs-phone">
        <div className="fp-hs-screen">
          <span className="fp-hs-island" />
          <div className="fp-hs-bar">
            <span className="fp-hs-close" />
            <span className="fp-hs-progress">
              <span />
            </span>
          </div>
          <div className="fp-hs-lesson">
            <span className="fp-hs-ask">{t('landing.words.ask')}</span>
            <Ku className="fp-hs-word">{word.ku}</Ku>
            <ul className="fp-hs-options">
              {word.options.map((o) => (
                <li key={o} className={o === word.right ? 'is-right' : undefined}>
                  {t(o)}
                  {o === word.right && <CheckIcon size={16} />}
                </li>
              ))}
            </ul>
          </div>
          <div className="fp-hs-sheet">
            <strong className="fp-hs-right">
              <CheckIcon size={18} />
              {t('landing.words.right')}
            </strong>
            <span className="fp-hs-note">{t('landing.words.note.heval')}</span>
            <span className="fp-hs-continue">{t('lesson.continue')}</span>
          </div>
        </div>
      </div>

      <div className="fp-hs-card fp-hs-letter">
        <span className="fp-hs-from">
          <img className="fp-hs-face" src={PEOPLE.dilan.avatar} alt="" width={24} height={24} decoding="async" />
          {t('landing.story.letter.from', { name: PEOPLE.dilan.name })}
        </span>
        <Ku className="fp-hs-ku">Silav heval! Tu çawa yî?</Ku>
        <span className="fp-hs-gloss">
          {t('landing.gloss.silavHeval')} {t('landing.gloss.tuCawaYi')}
        </span>
      </div>

      <div className="fp-hs-card fp-hs-chip fp-hs-streak">
        <Fire size={22} level={fireLevel(4)} still />
        {t('landing.story.road.streak', { n: 4 })}
      </div>

      <div className="fp-hs-card fp-hs-chip fp-hs-garden">
        <img className="fp-hs-garden-art" src={pictureUrl('pumpkin')} alt="" draggable={false} />
        {t('garden.daily.gems', { count: GARDEN_KINDS.pumpkin.yields })}
      </div>

      <span className="fp-hs-tag fp-hs-tag--rojin">@rojin</span>
      <span className="fp-hs-tag fp-hs-tag--dilan">@dilan</span>
    </div>
  );
}
