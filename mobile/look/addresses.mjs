/** For the survey of the app's pages: prints the address of every page a link can open, one to a line, people and posts of the practice server among them. */
import pg from 'pg';

const GAMES = ['peyvok', 'rhyme', 'race', 'memory-thief', 'detective', 'last-letter', 'impostor', 'who-am-i', 'quiz', 'colouring', 'stories', 'flight'];
const PAGES = [
  ...['learn', 'garden', 'messages', 'profile'],
  ...['search', 'friends', 'together', 'events', 'badges', 'rankings', 'rankings/league', 'saved', 'shop', 'settings', 'vault'].map((page) => `app/${page}`),
  ...['words', 'words/colours', 'practice', 'practice/build-sentence', 'practice/hear-it', 'riddles', 'proverbs', 'next'].map((page) => `app/learn/${page}`),
  ...['alphabet', 'dictionary', 'letters', 'book', 'book/1', 'games'].map((page) => `app/${page}`),
  ...GAMES.map((game) => `app/games/${game}`),
];

const database = new pg.Client({ connectionString: process.env.LOOK_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54329/postgres' });
await database.connect();
/** An address with the first thing a question finds, or none. */
const found = async (address, question) => {
  const { rows } = await database.query(question);
  return rows[0] ? [`${address}/${rows[0].name}`] : [];
};
const more = [
  ...(await found('app/users', "SELECT id AS name FROM users WHERE username = 'baran.look'")),
  ...(await found('app/gardens', "SELECT id AS name FROM users WHERE username = 'baran.look'")),
  ...(await found('app/library', "SELECT id AS name FROM library_posts WHERE status = 'published' AND NOT is_meme ORDER BY comment_count DESC, published_at LIMIT 1")),
  ...(await found('app/games/stories', "SELECT slug AS name FROM stories WHERE status = 'published' ORDER BY word_count DESC LIMIT 1")),
];
await database.end();
console.log([...PAGES, ...more].join('\n'));
