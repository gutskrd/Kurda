/**
 * What stands side by side starts where the reader starts.
 *
 * The app mirrors itself in Arabic, Soranî and Persian (src/reports/direction.ts): the phone does it for nothing. A row
 * written without the reader's direction looks right in the other eight languages and puts its icon behind its words in
 * those three. So:
 * - a row of a style sheet that holds more than one thing is used with `flexDirection: dir.row` beside it;
 * - a bar that fills by a share of its width says which end it fills from.
 * What runs the same way for everyone is listed below, with why.
 *
 * Runs inside `npm run lint --workspace @kurda/mobile`.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

const SAME_FOR_ALL = {
  'a recording runs from left to right, and so do its controls': [
    'chat/voice/VoiceBody.tsx row', 'chat/voice/VoiceBody.tsx under', 'chat/voice/VoiceRecording.tsx live', 'composer/PostVoice.tsx bar',
    'feed/DrawnSheet.tsx player', 'games/HearItScreen.tsx wave', 'lesson/components/ListeningExercise.tsx wave', 'library/VoicePlayer.tsx row',
    'stories/NarrationBar.tsx times', 'stories/NarrationBar.tsx controls',
  ],
  'digits and codes read from left to right': ['auth/guide/CodeBoxes.tsx row', 'play/JoinByCode.tsx boxes', 'play/CodeTicket.tsx tiles', 'theme/RollingNumber.tsx rolling'],
  'less on the left and more on the right': ['gifts/QuantityField.tsx stepper', 'notifications/NotificationsScreen.tsx stepper'],
  'the same from both sides': [
    'chat/ThreadParts.tsx unread', 'chat/TypingBubble.tsx dots', 'feed/community/PostGrid.tsx skeleton', 'games/detectiveRoom.tsx plate', 'games/detectiveRoom.tsx holes', 'play/Ticket.tsx across',
  ],
  'a drawn thing, the same whoever looks at it': [
    'colouring/Pots.tsx pots', 'garden/AskBubble.tsx wants', 'garden/GardenScene.tsx hutSign', 'keyboard/KeyboardGuide.tsx platformRow',
    'keyboard/KeyboardGuide.tsx tryLetters', 'profile/TagPill.tsx pill', 'social/NewFollowers.tsx faces',
  ],
  'one thing over another, not beside it': ['games/MemoryThiefScreen.tsx gap', 'shop/Bundles.tsx show'],
  'goes by the language of its own words': [
    'book/pieces.tsx faced', 'book/pieces.tsx row', 'book/pieces.tsx abreast', 'book/pieces.tsx said', 'book/pieces.tsx talk',  'grammar/MarkdownView.tsx bulletRow', 'race/RaceText.tsx text', 'stories/StoryOverview.tsx pills',
  ],
};
const allowed = new Set(Object.values(SAME_FOR_ALL).flat());
const used = new Set();

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'testing') yield* files(path);
    } else if (entry.name.endsWith('.tsx') && !entry.name.includes('.test.')) yield path;
  }
}

/** The styles of the file's sheets that are rows. */
function rowsOf(file) {
  const rows = new Set();
  const look = (node) => {
    if (ts.isPropertyAssignment(node) && ts.isObjectLiteralExpression(node.initializer)) {
      const way = node.initializer.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === 'flexDirection');
      if (way?.initializer.getText() === "'row'") rows.add(node.name.getText());
    }
    ts.forEachChild(node, look);
  };
  look(file);
  return rows;
}

/** Whether an element holds more than one thing: several children, or a list of them. */
function holdsSeveral(element) {
  if (!ts.isJsxElement(element)) return false;
  const inside = element.children.filter((c) => !(ts.isJsxText(c) && !c.text.trim()) && !(ts.isJsxExpression(c) && !c.expression));
  return inside.length > 1 || inside.some((c) => /\.map\(|Array\.from\(/.test(c.getText()));
}

const wrong = [];
for (const path of files(SRC)) {
  const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const name = relative(SRC, path);
  const rows = rowsOf(file);
  const look = (node) => {
    if (ts.isJsxAttribute(node) && /style$/i.test(node.name.getText()) && node.initializer) {
      const style = node.initializer.getText();
      const line = `src/${name}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
      const element = ts.isJsxSelfClosingElement(node.parent.parent) ? node.parent.parent : node.parent.parent.parent;
      const row = /\brow\b|flexDirection|direction/i.test(style.replace(/styles\.\w+/g, '')) ? null : [...rows].find((r) => new RegExp(`styles\\.${r}\\b`).test(style));
      if (row && holdsSeveral(element)) {
        const key = `${name} ${row}`;
        if (allowed.has(key)) used.add(key);
        else wrong.push(`${line}: "${row}" is a row without the reader's direction (add { flexDirection: dir.row })`);
      }
      if (/width: `\$\{/.test(style) && /ackgroundColor|Fill/.test(style) && ts.isJsxSelfClosingElement(element) && !/rtl|alignSelf|transformOrigin/.test(style)) {
        wrong.push(`${line}: a bar fills from the left whatever the reader's side (add dir.rtl && { alignSelf: 'flex-end' })`);
      }
    }
    ts.forEachChild(node, look);
  };
  look(file);
}
for (const key of allowed) if (!used.has(key)) wrong.push(`scripts/check-reading-way.mjs: "${key}" is listed but no longer such a row; take it off the list`);

if (wrong.length) {
  console.error(`${wrong.join('\n')}\n`);
  process.exit(1);
}
