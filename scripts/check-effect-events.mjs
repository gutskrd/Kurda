/**
 * Keeps useEffectEvent out of components wrapped in memo() or forwardRef(). React 19.2 never renews such a function
 * there: it goes on seeing the props and state of the first render. `useSteady` (mobile/src/theme/useSteady.ts) does the
 * same work and is renewed everywhere. Hooks are followed, since the function may lie several of them deep.
 *
 *   node ../scripts/check-effect-events.mjs mobile
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const workspace = process.argv[2] ?? 'mobile';
const root = join(dirname(fileURLToPath(import.meta.url)), '..', workspace, 'src');
const HOOK = /^use[A-Z]/;
const EVENT = 'useEffectEvent';

const nameOf = (call) => (ts.isIdentifier(call.expression) ? call.expression.text : ts.isPropertyAccessExpression(call.expression) ? call.expression.name.text : '');

/** The hooks called anywhere inside a function. */
function hooksIn(node) {
  const found = new Set();
  const visit = (n) => {
    if (ts.isCallExpression(n) && HOOK.test(nameOf(n))) found.add(nameOf(n));
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

/** Every hook by its name with what it calls, and every wrapped component. */
const hooks = new Map();
const wrapped = [];

function read(path) {
  const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  const named = new Map();
  const visit = (n) => {
    const body = ts.isFunctionDeclaration(n) ? n : ts.isVariableDeclaration(n) && n.initializer && (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer)) ? n.initializer : null;
    if (body && n.name && ts.isIdentifier(n.name)) {
      named.set(n.name.text, body);
      if (HOOK.test(n.name.text)) hooks.set(n.name.text, hooksIn(body));
    }
    if (ts.isCallExpression(n) && ['memo', 'forwardRef'].includes(nameOf(n)) && n.arguments[0]) wrapped.push({ path, call: n, file, named });
    ts.forEachChild(n, visit);
  };
  visit(file);
}

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'testing' && entry.name !== 'i18n') walk(path);
    } else if (/\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name)) read(path);
  }
}
walk(root);

/** The way from these hooks to a useEffectEvent, or null. */
function wayTo(names, seen = new Set()) {
  for (const name of names) {
    if (name === EVENT) return [EVENT];
    if (seen.has(name)) continue;
    seen.add(name);
    const further = hooks.has(name) ? wayTo(hooks.get(name), seen) : null;
    if (further) return [name, ...further];
  }
  return null;
}

let wrong = 0;
for (const { path, call, file, named } of wrapped) {
  const [of] = call.arguments;
  const way = wayTo(hooksIn(ts.isIdentifier(of) ? (named.get(of.text) ?? of) : of));
  if (!way) continue;
  wrong += 1;
  const { line } = file.getLineAndCharacterOfPosition(call.getStart());
  console.error(`${relative(join(root, '..', '..'), path)}:${line + 1} ${nameOf(call)}() reaches ${way.join(' > ')}: use useSteady instead`);
}
if (wrong > 0) process.exit(1);
console.log(`effect events: ${wrapped.length} wrapped components are free of them`);
