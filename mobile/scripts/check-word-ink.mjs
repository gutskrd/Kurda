/**
 * Words have a colour, and stay in their box.
 *
 * Without one a phone writes them in its own, which is black on an iPhone and goes by the phone's own look on Android: on
 * this app's dark pages they cannot be read. A `<Text>` that stands alone therefore names its colour, in its style sheet or
 * beside it. A style handed in from elsewhere is taken to have one, and words inside other words wear theirs.
 *
 * A letter or a number in a small box of a fixed size (a step's disc, a badge) has a cap on the reader's text size, since
 * the box cannot grow with it and would cut it.
 *
 * Runs inside `npm run lint --workspace @kurda/mobile`.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

const NO_INK = {
  'an emoji has its own colours': [
    'chat/MessageRow.tsx emoji', 'joint/Thrown.tsx glyph', 'roj/FaceRound.tsx mark', 'roj/RojFaceCamera.tsx emoji',
  ],
  'each letter in it has its own': ['race/RaceText.tsx word'],
  'said to a screen reader, never seen': ['stories/ui.tsx liveRegion'],
};
const allowed = new Set(Object.values(NO_INK).flat());
const used = new Set();

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'testing') yield* files(path);
    } else if (entry.name.endsWith('.tsx') && !entry.name.includes('.test.')) yield path;
  }
}

/** Each style of the file's sheets by its name, as written. */
function sheetOf(file) {
  const styles = new Map();
  const look = (node) => {
    if (ts.isCallExpression(node) && node.expression.getText() === 'StyleSheet.create' && node.arguments[0] && ts.isObjectLiteralExpression(node.arguments[0])) {
      for (const style of node.arguments[0].properties) if (style.name) styles.set(style.name.getText(), style.getText());
    }
    ts.forEachChild(node, look);
  };
  look(file);
  return styles;
}

/** The parts a style is put together from, or null when one of them is not written here. */
function partsOf(style) {
  if (ts.isParenthesizedExpression(style)) return partsOf(style.expression);
  if (ts.isArrayLiteralExpression(style)) {
    const parts = style.elements.map(partsOf);
    return parts.includes(null) ? null : parts.flat();
  }
  if (ts.isConditionalExpression(style)) {
    const parts = [partsOf(style.whenTrue), partsOf(style.whenFalse)];
    return parts.includes(null) ? null : parts.flat();
  }
  if (ts.isBinaryExpression(style)) return partsOf(style.right);
  if (ts.isObjectLiteralExpression(style)) return style.properties.some(ts.isSpreadAssignment) ? null : [style];
  if (ts.isPropertyAccessExpression(style)) return /^(styles|dir)\.\w+$/.test(style.getText()) ? [style] : null;
  if (style.kind === ts.SyntaxKind.NullKeyword || style.kind === ts.SyntaxKind.FalseKeyword || style.getText() === 'undefined') return [];
  return null;
}

/** The largest box of a fixed size that counts as small: a fingertip's. */
const SMALL_BOX = 44;
const SMALLEST_BOX = 12;

/** The file's plain numbers by their names, for a box sized by one. */
function numbersOf(file) {
  const numbers = new Map();
  for (const statement of file.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const { name, initializer } of statement.declarationList.declarations) if (initializer && ts.isNumericLiteral(initializer)) numbers.set(name.getText(), Number(initializer.text));
  }
  return numbers;
}

/** Whether a style, as written, is a small box: a height and a width (or a least one) of so many points. */
function smallBox(written, numbers) {
  const size = (side) => {
    const value = new RegExp(`\\b${side}: ([\\w.]+)`).exec(written)?.[1];
    return value === undefined ? NaN : (numbers.get(value) ?? Number(value));
  };
  // A shadow's offset is written as a width and a height too.
  const small = (points) => points >= SMALLEST_BOX && points <= SMALL_BOX;
  return small(size('height')) && (small(size('width')) || small(size('minWidth')));
}

const wrong = [];
for (const path of files(SRC)) {
  const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const name = relative(SRC, path);
  const sheet = sheetOf(file);
  const numbers = numbersOf(file);
  const look = (node, inWords, inBox) => {
    const element = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
    const words = element !== null && /^(Text|AnimatedText)$/.test(element.tagName.getText());
    const at = (what) => `src/${name}:${file.getLineAndCharacterOfPosition(element.getStart()).line + 1}: ${what}`;
    const style = words && !inWords && element.attributes.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText() === 'style');
    const parts = style && style.initializer?.expression ? partsOf(style.initializer.expression) : null;
    if (parts) {
      const written = parts.map((part) => (ts.isPropertyAccessExpression(part) ? (sheet.get(part.name.getText()) ?? '') : part.getText()));
      // A style spread from elsewhere (`...display(size)`) is a size and a face, never a colour.
      if (!written.some((text) => /\bcolor\b|\bopacity: 0\b(?!\.)/.test(text))) {
        const own = parts.find((part) => ts.isPropertyAccessExpression(part) && part.getText().startsWith('styles.'));
        const key = `${name} ${own ? own.name.getText() : ''}`.trim();
        if (allowed.has(key)) used.add(key);
        else wrong.push(at('words without a colour (add { color: colors.textPrimary })'));
      }
    }
    if (words && !inWords && inBox && !element.attributes.properties.some((a) => ts.isJsxAttribute(a) && /^(maxFontSizeMultiplier|allowFontScaling)$/.test(a.name.getText()))) {
      wrong.push(at('a letter that outgrows its box in large text (add maxFontSizeMultiplier={fontScaleCap.fixedBox})'));
    }
    const worn = element?.attributes.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText() === 'style')?.getText() ?? '';
    const box = element === null || words ? inBox : [...worn.matchAll(/\bstyles\.(\w+)/g)].some(([, own]) => smallBox(sheet.get(own) ?? '', numbers));
    ts.forEachChild(node, (child) => look(child, inWords || words, box));
  };
  look(file, false, false);
}
for (const key of allowed) if (!used.has(key)) wrong.push(`scripts/check-word-ink.mjs: "${key}" is listed but has a colour now; take it off the list`);

if (wrong.length) {
  console.error(`${wrong.join('\n')}\n`);
  process.exit(1);
}
console.log('words: each has a colour and stays in its box.');
