import { Fragment, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { formatJoinCode, gameEmblemTone, parseJoinLink, PLAY_GAME_EMBLEM, type PlayGame } from '@kurda/shared';
import { OpenApp } from '../components/OpenApp';
import { GameArt } from '../games/GameArt';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { StoreButtons } from '../landing/StoreButtons';
import { read } from '../lib/api';
import { TicketArt } from './TicketArt';
import './invite-page.css';

/** A game's name as a catalogue key. */
const GAME_NAME_KEY: Record<PlayGame, MessageKey> = {
  'wordle-battle': 'games.battle.name',
  'rhyme-match': 'games.rhymeMatch.name',
  stories: 'games.stories.name',
  'last-letter': 'games.lastLetter.name',
  impostor: 'games.impostor.name',
  'who-am-i': 'games.whoAmI.name',
  quiz: 'games.quiz.name',
};

/**
 * Where an invite link lands (/join/<game>/<CODE>, shared/src/join-link.ts): the game's picture and name, who is waiting
 * when the link says, the code, and the way into the app, which joins by itself or takes the code typed in. Only the
 * game, a valid code and a person the server confirms are read from the address (`parseJoinLink`).
 */
export function InvitePage(): React.JSX.Element {
  const t = useT();
  const location = useLocation();
  const link = parseJoinLink(location.pathname, location.search);
  const [name, setName] = useState<string | null>(null);

  // Who is asking, confirmed by the server, so a name is never taken from an address.
  const from = link?.from ?? null;
  useEffect(() => {
    if (!from) return;
    let live = true;
    void read<{ displayName: string | null; username: string }>(`/users/${from}`).then((res) => {
      if (live && res.ok) setName(res.data.displayName || res.data.username);
    });
    return () => void (live = false);
  }, [from]);

  if (!link) {
    return (
      <div className="container container-narrow invite-page">
        <div className="invite-broken">
          <TicketArt className="invite-ticket" />
          <h1 className="page-title">{t('invite.broken.title')}</h1>
          <p className="page-sub">{t('invite.broken.body')}</p>
          <StoreButtons />
        </div>
      </div>
    );
  }

  // The game's stamp; a story game has none and wears the ticket.
  const emblem = PLAY_GAME_EMBLEM[link.game] ?? null;
  const chars = [...link.code];

  return (
    <div className="container container-narrow invite-page" style={emblem ? ({ '--invite-tone': gameEmblemTone(emblem) } as React.CSSProperties) : undefined}>
      <div className="invite-hero">
        {emblem ? <GameArt game={emblem} size={168} moving /> : <TicketArt className="invite-ticket" />}
        <p className="invite-hero-meta">{t('invite.kicker')}</p>
        <h1 className="invite-hero-title">{t(GAME_NAME_KEY[link.game])}</h1>
        <p className="invite-hero-line">{name ? t('invite.from', { name }) : t('invite.generic')}</p>
        <p className="invite-code" dir="ltr" aria-label={t('invite.code', { code: chars.join(' ') })}>
          {chars.map((ch, i) => (
            <Fragment key={i}>
              {i === chars.length / 2 && <span className="invite-code-gap" aria-hidden="true" />}
              <span className="invite-code-tile" aria-hidden="true">
                {ch}
              </span>
            </Fragment>
          ))}
        </p>
      </div>

      <div className="invite-actions">
        <OpenApp to={`${location.pathname}${location.search}`} />
        <StoreButtons />
      </div>

      <p className="invite-fallback">{t('invite.fallback', { code: formatJoinCode(link.code) })}</p>
    </div>
  );
}
