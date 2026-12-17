/**
 * Screens at the website's addresses, for the app's linking (App.tsx), so a link copied from either app opens here.
 * A screen the phone gave another address before keeps it as an alias, since old links and notifications still carry it.
 */
export const WEB_PATH_LINKS = {
  Search: { path: 'app/search', alias: ['search'] },
  Lesson: { path: 'app/learn/lesson/:lessonId', alias: ['lesson/:lessonId'] },
  // Practice opens on its hub, where every kind is one tap away.
  PracticeHub: { path: 'app/learn/practice', alias: ['practice'] },
  // The colours, numbers, days and months, and one set by name: `app/learn/words/colours?script=ckb`.
  Words: { path: 'app/learn/words', alias: ['app/words'] },
  WordSet: { path: 'app/learn/words/:set', alias: ['app/words/:set'] },
  // A riddle's answer is asked for on the riddle's own page, so a link to the answer opens the riddle.
  Riddle: { path: 'app/learn/riddles/:slug', alias: ['app/learn/riddles/:slug/answer'] },
  Dictionary: 'app/dictionary',
  // The places of the profile menu.
  Friends: 'app/friends',
  EventQuests: 'app/events',
  Saved: 'app/saved',
  Badges: 'app/badges',
  // The garden took the tree's place, so a link to the tree opens the garden.
  Garden: { path: 'app/garden', alias: ['app/tree'] },
  // Learning together, where its notifications and the website's links lead.
  Together: 'app/together',
  Shop: 'app/shop',
  Settings: 'app/settings',
  // The solo games, Peyvok at its old name's address too.
  Wordle: { path: 'app/games/peyvok', alias: ['app/games/wordle'] },
  Rhyme: 'app/games/rhyme',
  Race: 'app/games/race',
  MemoryThief: 'app/games/memory-thief',
  Detective: 'app/games/detective',
  Flight: 'app/games/flight',
  // A story game by its id, as the website shares it.
  StoryGame: 'app/games/stories/play/:id',
};
