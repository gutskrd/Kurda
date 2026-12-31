/**
 * The classes that get an enlarged touch area in `styles/reach.css`: a weightless `::before` up to 44px with a mouse
 * and 48px with a finger, never past half the gap to a neighbour. Kept here so `reach.test.ts` can hold the stylesheet
 * to these lists and `pressables.test.ts` can find clickables missing from all of them. Each class is in one list:
 *
 *   - `REACH_CONTROLS`: buttons, chips, tabs and the like, on every pointer.
 *   - `STANDALONE_LINKS`: links on a line of their own, enlarged only under a coarse pointer.
 *   - `HAND_TUNED`: areas already cut by hand to the seam with their neighbour.
 *   - `LARGE_ENOUGH`: reviewed and at least 48px each way.
 *
 * `SCROLLERS` are sideways-scrolling rows of controls; they clip overflow, so each gets padding above and below,
 * offset by a negative margin.
 */

/** Controls that reach to the minimum on every pointer. */
export const REACH_CONTROLS = [
  '.btn',
  '.icon-btn',
  '.close-btn',
  '.nav-back',
  '.nav-bell',
  '.chip',
  '.seg-btn',
  '.switch-btn',
  '.note-filter',
  '.story-chip',
  '.ffilter-period',
  '.key-bar-key',
  '.wordle-key',
  '.p3d-tab',
  '.paper-paint',
  '.paper-pen',
  '.paper-tool',
  '.paper-icon-btn',
  '.chat-send',
  '.chat-run-avatar',
  '.chat-jump',
  '.yours-link',
  '.letter-sheet-report',
  '.cmp-kind-option',
  '.mkp-more',
  '.mkp-bio-add',
  '.msg-menu-btn',
  '.link-btn',
  '.link-button',
  '.back-link',
  '.lp-callout',
  '.byline-who',
  '.ab-sound',
  '.settings-search-clear',
  '.nav-search-clear',
  '.lesson-leave',
  '.lesson-play-round',
  // A lesson's hearts, a 40px pill in its header that opens what they mean (learn/hearts.css).
  '.lesson-hearts',
  // A lesson's tips, a 40px light bulb in its header.
  '.lesson-tips-btn',
  // The story player's buttons are 44px across and its speed 36px tall with a mouse.
  '.story-player-btn',
  '.story-player-rate',
  '.letters-change',
  // Today's goal on Learn, a 40px pill that opens the goal picker.
  '.learn-strip-goal',
  // Learn's letters and dictionary, the two halves of one 44px pill under the bell's (styles/shell.css).
  '.learn-tools-btn',
  // A post's line of gifts, which opens who gave them (styles/feed.css).
  '.fcard-gifts',
  // The Hevalo+ page's fine-print links, restore and the terms, side by side under its button (plus/plus.css).
  '.plus-link',
  // The front page's news pill (38px tall), its answer chips and Hamo's phrases (40 to 44px), the scenes' pause (40px)
  // and the games' stamps' steps (40px), each row setting its own room (landing/landing.css).
  '.fp-pill',
  '.fp-chip-button',
  '.fp-player-hold',
  '.fp-flip-step',
  // the apps-coming-soon card's iOS | Android switch (landing/soon.css)
  '.soon-which-btn',
  // The gift sheet's fewer and more, 44px each at the ends of the quantity pill (styles/social.css).
  '.gift-qty-step',
  // A picture's chips in the composer: try again, and its details' move, alt text and remove (composer/composer.css).
  '.cmp-chip',
  '.pc-name-link',
  // The profile's menu, a 44px disc in the banner's corner as on the app (styles/product.css).
  '.profile-menu-btn',
  // The composer's tools, 44px discs 2px apart in its footer (composer/composer.css), and the paper's clear-drawing button.
  '.cmp-tool',
  '.paper-clear',
  // A sticker's remove button, a 30px disc on its corner, and the tray's stickers, tiles 4px apart (letters/stickers.css).
  '.stk-remove',
  '.stk-pick',
  // A chat message's smiley under a mouse, its row of reactions 2px apart, and the chips under it 4px apart (styles/social.css).
  '.bubble-hover-btn',
  '.bubble-reaction',
  '.reaction-chip',
  // A comment's heart, 28px tall beside its Reply and Delete; the row's gap is all the room it takes (styles/pages.css).
  '.comment-like',
  // A game's "How to play" beside its way back, a 44px circle like it (games/game-stage.css).
  '.gs-help',
  // A friend's garden's kind words, 44px pills 8px apart that wrap (garden/garden.css).
  '.garden-word',
  // The inbox's Chats and Activity, two halves of a 40px track that meet with no gap (styles/pages.css).
  '.inbox-switch-tab',
  // The composer's "Add a title" by your name, a 24px line of text, and its Post, a 40px pill (composer/composer.css).
  '.cmp-kind-chip',
  '.cmp-post',
  // The numbered pages under a text of several pages, 34px sheets 6px apart (composer/composer.css).
  '.cmp-page',
  // Activity's Mark all read, 32px tall with a mouse (styles/shell.css).
  '.bell-read-all',
  // A notice's Undo or View, 40px tall at its end (styles/social.css).
  '.snack-action',
  // The rest day's None and seven days, 44px tall 6px apart, and a break's calendar days, 40px tall meeting their
  // neighbours side by side with 4px between weeks (daily/daily.css).
  '.rest-chip',
  '.rest-cal-day',
  // The games ring's arrows, 44px discs for a mouse, and its row of covers, 40px discs 4px apart (games/stamp-ring.css).
  '.gp-ring-arrow',
  '.gp-ring-dot',
  // A display shelf's arrows, 44px discs, and its See all, 44px tall (styles/stories.css).
  '.story-display-arrow',
  '.story-display-all',
  // The Shop's Shop and Yours, two halves of a 44px track that meet with no gap (shop/sections.css).
  '.shop-switch-tab',
  // The photo editor's ✕ for its panel, a 20px glyph alone at the end of the panel's title (styles/pages.css).
  '.editor-remove',
  // The page's own way back in a conversation or a game, a 40px disc before its title (styles/pages.css).
  '.chat-back',
] as const;

/** Links on a line of their own, enlarged only under a coarse pointer. */
export const STANDALONE_LINKS = ['.auth-alt a', '.link', '.by-zagrosian', '.reach-line'] as const;

/** Areas already cut by hand to their seams; they keep their own rules. */
export const HAND_TUNED = [
  // A shelf's books, each spine a book tall and standing a few pixels from the next, the turned one a whole cover (landing/landing.css).
  '.fp-book-box',
  // A filter chip and its clear button meet in the middle (styles/filter.css).
  '.ffilter-chip-main',
  '.ffilter-chip-clear',
  // A picture's remove and alt-text buttons on its tile's corners (composer/composer.css).
  '.cmp-tile-remove',
  '.cmp-tile-alt',
  // Adding a member, beside its field (groups/groups.css).
  '.gadd-btn',
  // A lesson's words and its slow chip, in running text (styles/learn.css).
  '.lesson-word',
  '.lesson-slow-chip',
  // A memory game's gaps, whose ::before is their glow (games/memory-thief.css).
  '.mt-gap',
  // A story's replay and glossed words, in running text where every word is a target.
  '.story-replay',
  '.story-gloss',
  // The gift wall's most generous givers, 44px faces overlapping by 10px, each its own link (profile/gift-wall.css).
  '.gwall-face',
  // A slideshow tile's move buttons, shown on hover and focus at its two sides; a finger drags the tile instead.
  '.cmp-move-earlier',
  '.cmp-move-later',
  // A placed sticker answers on its own picture: stickers overlap, and a wider area would take presses meant for the one under it.
  '.stk-grab',
  // The garden's things answer on their painted shapes and its open squares tile the hill edge to edge, so a wider area
  // would take presses meant for a neighbour (garden/garden.css).
  '.garden-thing',
  '.garden-square',
  // A suspect's three marks in Detective, one row the photo wide and 44px tall, each meeting the next (games/detective.css).
  '.dt-mark',
  // The Shop's section tabs, 52px tall and an equal share of the row each, meeting their neighbours; the folder is
  // drawn inside with their own ::before (shop/sections.css).
  '.shop-section-tab',
] as const;

/** Reviewed, and at least 48px each way already. */
export const LARGE_ENOUGH = [
  // A post sent in a chat, one link at least 200px wide and 48px tall round its words and Open post (styles/pages.css).
  '.post-link-card',
  // The garden's hill, the scene's whole width, which a click finds a thing or a square in (garden/garden.css).
  '.garden-camera',
  // Paths' tiles to pick, each a card at least 96px wide and 48px tall round its picture and price (garden/garden.css).
  '.garden-tool',
  // The well's picture on its card, 52px square, which opens the well (garden/garden.css).
  '.garden-well-figure',
  // The gift flowers to choose from, each a card the panel wide and 72px tall, and the looks to try on, each a card 96px
  // wide over its picture, name and price (garden/garden.css).
  '.garden-gift-choice',
  '.garden-looks-swatch',
  // Under an answer in Who am I, the way to report it, 48px tall under wide words, and in its sheet the answers to choose
  // from, each a row the sheet wide and 52px tall (whoami/whoami.css).
  '.wa-report-btn',
  '.wa-report-choice',
  // Out of hearts: the potion card, the panel wide and over 100px tall, and the way out under Try again, the panel wide
  // and 48px tall (learn/hearts.css).
  '.potion-card',
  '.hearts-out-leave',
  '.settings-row',
  // A memory round's "What the passage says", a row the section wide and 48px tall (games/memory-thief.css).
  '.mt-passage-toggle',
  // A chat message's options, each a row the menu wide (at least 180px) and 48px tall (styles/social.css).
  '.bubble-menu-item',
  // A post's ⋯ options, each a row the menu wide (at least 176px) and 48px tall (styles/social.css).
  '.fcard-menu-item',
  // A poll's choices to vote for, each the post wide and 48px tall; a quoted post, a card the post wide and at least
  // 48px tall; and who may reply, each a row the sheet wide and 56px tall (feed/postAnswers.css).
  '.poll-vote',
  '.qcard',
  '.reply-rule-row',
  // A section's checkbox rows, each the section wide and at least 48px tall (styles/pages.css).
  '.section-toggle',
  // Settings' two quick tiles, half the column wide and 104px tall (styles/settings.css).
  '.settings-tile',
  '.list-row-main',
  '.places-link',
  // Home's "What's new?" row, the column wide and 64px tall (styles/feed.css).
  '.whatsnew',
  '.nav-link',
  '.ab-tile',
  '.faq-q',
  '.fcard-act',
  '.story-card-bookmark',
  '.post-plus',
  // A plus menu's ways, each a 52px disc beside its name (styles/feed.css).
  '.plus-menu-way',
  '.ffilter-btn',
  '.shop-gift-btn',
  // A shop picture that can be tried on: the whole picture, as wide as its card at 16:9 (styles/pages.css).
  '.shop-thumb-try',
  // A gift on the gift sheet, at least 150px tall in a grid of 118px columns, and the gift limit's fields, each 44px
  // tall (styles/social.css).
  '.gift-tile',
  '.gift-limit-field',
  // The gift's moment and the sender's, each the whole screen, which a tap anywhere skips or closes, and the moment's
  // Skip, a 48px pill (styles/social.css).
  '.gift-moment',
  '.gift-sent',
  '.gift-skip',
  // The road's scene and sandûq: a 68px-wide character or post a tap plays with, and a 96px chest (learn/path.css).
  '.lp-scene-hit',
  '.lp-chest-hit',
  '.user-actions-btn',
  '.editor-history-btn',
  '.framer-zoom-btn',
  '.story-size-btn',
  '.chat-game-action',
  // A lesson's tile (learn/Tile.tsx).
  '.tile',
  // A character's reaction caption, a pill 48px tall (characters/characters.css).
  '.reaction-caption',
  // Who Am I's answers, 84px tall in a row of three (whoami/whoami.css).
  '.wa-answer-btn',
  // Rankings' league card, a whole card wide and over 80px tall (styles/ranks.css).
  '.league-card-mini',
  // A card of practice (review on the practice hub, today's word on the dictionary page), at least 64px tall.
  '.learn-tool-link',
  // The event card on Home, 64px tall across the column (events/events.css).
  '.event-card',
  // The games ring's stage, the column wide and taller than a stamp, which a drag turns and a tap opens; and the front
  // stamp's press, the whole stamp (games/stamp-ring.css).
  '.gp-ring-stage',
  '.gp-ring-press',
  // A display shelf's stage, the column wide and taller than a book, which a swipe moves and a tap opens (styles/stories.css).
  '.story-display-stage',
  // Home's day row: each part, and the fire beside the page's title, at least 48px each way (home/today-row.css).
  '.today-row-chip',
  '.today-title-fire',
  // The daily view's rows, its way back from the insights, and the profile figures that open a page or the daily view
  // (daily/daily.css, styles/pages.css): each at least 48px tall and wider still.
  '.daily-row',
  '.daily-back',
  '.mkp-fact--link',
  // A Hevalo+ plan, a card the column wide and over 90px tall (plus/plus.css).
  '.plus-plan',
  // A member's perk that leads where it is used, a row the card wide and at least 48px tall (plus/plus.css).
  '.plus-perk-link',
  // The gift wall's gold ribbon and its rows of givers, the column wide and at least 48px tall, and its tiles, square and
  // a quarter of the column or more (profile/gift-wall.css).
  '.gwall-plus',
  '.gwall-person',
  '.gwall-tile',
  // A full profile's icon tabs and its grid's tiles, and the line of who they know (styles/profile.css): each at least
  // 48px tall and wider still.
  // The front page's Hevalo (a figure 180px tall or more), its quiz answers, scene tabs, store buttons and garden steps
  // (each 48px tall or more and wider still), the games' stamp in its hand (172px wide or more), and the dim behind the
  // apps-coming-soon card, the whole screen (landing/*.css).
  '.fp-flip-hit',
  '.fp-answer',
  '.fp-seg',
  '.fp-store',
  '.fp-garden-step-button',
  '.soon-overlay',
  '.pg-tab',
  '.pg-tile',
  '.mkp-friends-line',
  // Your progress, a row across the column at least 52px tall.
  '.mkp-yours-row',
  // The collection's square tiles, a quarter of the sheet across a phone; its league and tree cards, at least 64px
  // tall; its way back, 48px tall; and a giver's row, 52px tall across the sheet (profile/collection.css).
  '.coll-tile',
  '.coll-card',
  '.coll-back',
  '.coll-person',
  // A badge to choose for the profile, its 60px medal and name in a tile (styles/ranks.css).
  '.showcase-pick',
  // The vault's stepper, 48px each, and its way in, a full-width row 64px tall (vault/vault.css).
  '.vault-step',
  '.vault-entry',
  // The pinned chapter banner's body, its whole 116px height and most of its width (learn/path.css).
  '.lp-pin-body',
  // A choice on the road, a 56px row or a 48px chip (road/road.css).
  '.road-choice',
  // A face in a profile popup that opens the whole profile, 84px round (styles/product.css).
  '.pc-face.is-link',
  // A quiz night's answers, 72px tall in a row of two (quiz/quiz.css).
  '.quiz-choice',
  // Learning together: a person to ask, a row the sheet wide and at least 56px tall, and the circle's card on Learn,
  // the column wide and two lines tall (together/together.css).
  '.together-pick',
  '.together-strip',
] as const;

/** Sideways-scrolling rows of controls, padded above and below for their reach. */
export const SCROLLERS = [
  '.note-filters',
  '.league-ladder',
  '.imp-cat-strip',
  '.pic-radio.is-strip .pic-radio-options',
  '.ll-cards',
  // Not `.pp-track`: each of its slides is a button the size of the strip, with no reach to keep.
  '.filter-strip',
  '.item-tabs',
] as const;
