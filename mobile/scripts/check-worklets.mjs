/**
 * What runs on the phone's own thread may only call what lives there.
 *
 * A finger is followed by functions that run beside the app's JavaScript. One of them that calls an ordinary function
 * closes the app on a phone, and nowhere else: neither the types nor a component test see it. So, in every such function:
 * - a function it calls is its own, one of the engine's, built into the language, or marked `'worklet'` where it is
 *   written, here, in another file of the app or in the shared package;
 * - app code is reached through `scheduleOnRN(code, …)`, whose `code` is made outside, never on the spot;
 * - a ref's `.current` is not read: that thread keeps the copy it was first given. What changes goes in a shared value;
 * - what it uses is written above it. It is made ready with everything it needs where it stands, and it is no longer
 *   lifted to the top of its file as an ordinary function is: a name from further down closes the app as it starts;
 * - a function handed to one of the app's own marked functions is marked too: the engine only moves by itself what is
 *   written in its own calls, and it is on that thread that it will be called. So too inside a marked function, which
 *   ordinary code may call as well: there what it hands on is made beside the app's JavaScript;
 * - a style that follows a shared value reads it itself. The engine draws it again only when a value it names has changed:
 *   one that is read by a function it calls stands still on a phone, though it moves in a browser and in a test;
 * - a parameter's default is a plain value: what the function carries with it is unpacked in its body, after the defaults.
 *
 * Runs inside `npm run lint --workspace @kurda/mobile`.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHARED_SRC = join(ROOT, '..', 'shared', 'src');
const SHARED = join(SHARED_SRC, 'index.ts');
const ENGINE = new Set(['react-native-gesture-handler', 'react-native-reanimated', 'react-native-worklets']);
/** The engine moves a function written in one of these calls to the phone's thread by itself. */
const HOOKS = new Set(['useAnimatedStyle', 'useAnimatedProps', 'useDerivedValue', 'useAnimatedReaction', 'useAnimatedScrollHandler', 'useFrameCallback', 'withTiming', 'withSpring', 'withDecay', 'scheduleOnUI']);
/** Those that run again when a shared value they read has changed; of a reaction, only its first function. */
const FOLLOW = new Set(['useAnimatedStyle', 'useAnimatedProps', 'useDerivedValue', 'useAnimatedReaction']);
const GESTURE_STEPS = /^on(Begin|Start|Update|Change|End|Finalize|Touches(Down|Move|Up|Cancelled))$/;
const BUILT_IN = new Set(['Number', 'String', 'Boolean', 'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'requestAnimationFrame', 'cancelAnimationFrame']);

const parsed = new Map();
/** A file with its imports, exports and the functions written at its top. */
function read(path) {
  if (parsed.has(path)) return parsed.get(path);
  const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  const info = { file, imports: new Map(), again: new Map(), all: [], top: new Map() };
  parsed.set(path, info);
  for (const node of file.statements) {
    const from = node.moduleSpecifier?.text;
    if (ts.isImportDeclaration(node) && node.importClause) {
      if (node.importClause.name) info.imports.set(node.importClause.name.text, { from, name: 'default' });
      const named = node.importClause.namedBindings;
      if (named && ts.isNamedImports(named)) for (const one of named.elements) info.imports.set(one.name.text, { from, name: (one.propertyName ?? one.name).text });
    } else if (ts.isExportDeclaration(node) && from) {
      if (node.exportClause && ts.isNamedExports(node.exportClause)) for (const one of node.exportClause.elements) info.again.set(one.name.text, { from, name: (one.propertyName ?? one.name).text });
      else info.all.push(from);
    }
    for (const [name, made] of declared(node)) info.top.set(name, made);
  }
  return info;
}

/** The names a statement declares, each with the function it holds or null. */
function declared(node) {
  if (ts.isFunctionDeclaration(node) && node.name) return [[node.name.text, node]];
  if (!ts.isVariableStatement(node)) return [];
  return node.declarationList.declarations.flatMap((one) => names(one.name).map((name) => [name, functionIn(one.initializer)]));
}
const names = (binding) => (ts.isIdentifier(binding) ? [binding.text] : binding.elements.flatMap((one) => (ts.isOmittedExpression(one) ? [] : names(one.name))));
const isFunction = (node) => ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node);
/** The function a name is given, also through `useCallback`. */
const functionIn = (node) => {
  const held = node && ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'useCallback' ? node.arguments[0] : node;
  return held && isFunction(held) ? held : null;
};
const marked = (fn) => Boolean(fn?.body && ts.isBlock(fn.body) && fn.body.statements[0] && ts.isExpressionStatement(fn.body.statements[0]) && fn.body.statements[0].expression.text === 'worklet');

function fileOf(from, beside) {
  if (from === '@kurda/shared') return SHARED;
  if (!from.startsWith('.')) return null;
  const base = join(dirname(beside), from.replace(/\.js$/, ''));
  return [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find((path) => existsSync(path)) ?? null;
}

/** The function another file gives out under a name, through as many files as pass it on. */
function given(path, name, seen = new Set()) {
  if (!path || seen.has(path)) return undefined;
  seen.add(path);
  const info = read(path);
  if (info.top.has(name)) return info.top.get(name);
  const passed = info.again.get(name);
  if (passed) return given(fileOf(passed.from, path), passed.name, seen);
  for (const from of info.all) {
    const found = given(fileOf(from, path), name, seen);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** Whether a function is one the engine runs on the phone's thread. */
function runsThere(fn) {
  if (marked(fn)) return true;
  let node = fn.parent;
  if (node && ts.isPropertyAssignment(node)) node = node.parent.parent;
  if (!node || !ts.isCallExpression(node) || !node.arguments.some((one) => one === fn || ts.isObjectLiteralExpression(one))) return false;
  const called = node.expression;
  if (ts.isIdentifier(called)) return HOOKS.has(called.text);
  return ts.isPropertyAccessExpression(called) && GESTURE_STEPS.test(called.name.text) && fromGesture(called.expression);
}
/** A chain that starts at `Gesture.Pan()` or its like. */
function fromGesture(node) {
  for (let at = node; at; at = at.expression) if (ts.isIdentifier(at)) return at.text === 'Gesture';
  return false;
}

/** The shared values a function reads that are not its own to begin with. */
function reads(fn) {
  const found = new Set();
  const look = (node) => {
    const got = ts.isCallExpression(node) && node.arguments.length === 0 && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'get' ? node.expression.expression : null;
    if (got && ts.isIdentifier(got) && !declaration(got, got.text, fn)?.inside) found.add(got.text);
    ts.forEachChild(node, look);
  };
  look(fn);
  return found;
}
const follows = (fn) => ts.isCallExpression(fn.parent) && fn.parent.arguments[0] === fn && ts.isIdentifier(fn.parent.expression) && FOLLOW.has(fn.parent.expression.text);

/** Where a name is declared, looking outwards from where it is used: the function it holds, or null, and whether that is inside `there`. */
function declaration(use, name, there) {
  for (let at = use.parent; at; at = at.parent) {
    const inside = at === there || isWithin(at, there);
    if (isFunction(at) && at.parameters.some((one) => names(one.name).includes(name))) return { fn: null, inside, parameter: true };
    if (ts.isBlock(at) || ts.isSourceFile(at)) for (const one of at.statements) for (const [said, fn] of declared(one)) if (said === name) return { fn, inside };
    if ((ts.isForStatement(at) || ts.isForOfStatement(at)) && at.initializer && ts.isVariableDeclarationList(at.initializer) && at.initializer.declarations.some((one) => names(one.name).includes(name))) return { fn: null, inside };
  }
  return null;
}
function isWithin(node, outer) {
  for (let at = node; at; at = at.parent) if (at === outer) return true;
  return false;
}

/** Whether a name stands for a value here, rather than for a type, a property or the thing being declared. */
function isUse(node) {
  if (!ts.isIdentifier(node)) return false;
  const { parent } = node;
  if (ts.isPropertyAccessExpression(parent) || ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent)) return parent.name !== node;
  if (ts.isBindingElement(parent) || ts.isVariableDeclaration(parent) || ts.isParameter(parent) || ts.isFunctionDeclaration(parent)) return parent.initializer === node;
  return !ts.isImportSpecifier(parent) && !ts.isExportSpecifier(parent) && !ts.isTypeNode(parent) && !ts.isQualifiedName(parent) && !ts.isPropertySignature(parent) && !ts.isInterfaceDeclaration(parent) && !ts.isTypeAliasDeclaration(parent);
}

/**
 * A name used by something made at `at` that is written further down in the same run of code: where a function lies in
 * between, that run is over before the function is called. Plain functions are lifted to the top; marked ones are not.
 */
function comesLater(use, at) {
  for (let node = at.parent, from = at; node; from = node, node = node.parent) {
    if (ts.isBlock(node) || ts.isSourceFile(node)) {
      for (const one of node.statements) {
        for (const [said, fn] of declared(one)) {
          if (said !== use.text || one === from) continue;
          const lifted = ts.isFunctionDeclaration(one) && !marked(fn);
          return !lifted && one.getStart() > at.getStart();
        }
      }
    }
    if (isFunction(node)) return false;
  }
  return false;
}

function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((one) => {
    const path = join(dir, one.name);
    if (one.isDirectory()) return one.name === 'testing' ? [] : sources(path);
    return /\.tsx?$/.test(one.name) && !one.name.includes('.test.') ? [path] : [];
  });
}

const wrong = [];
let looked = 0;
for (const path of [...sources(join(ROOT, 'src')), ...sources(SHARED_SRC)]) {
  if (![...ENGINE].some((name) => readFileSync(path, 'utf8').includes(name)) && !readFileSync(path, 'utf8').includes("'worklet'")) continue;
  const { file, imports } = read(path);
  const say = (node, text) => wrong.push(`${relative(ROOT, path)}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}  ${text}`);

  const check = (call, there) => {
    const called = call.expression;
    if (!ts.isIdentifier(called)) return;
    const name = called.text;
    if (name === 'scheduleOnRN' || name === 'runOnJS') {
      const code = call.arguments[0];
      if (code && isFunction(code)) say(code, `${name} is given a function made on the phone's thread: make it outside and pass its name.`);
      else if (code && ts.isIdentifier(code) && declaration(code, code.text, there)?.inside) say(code, `${name}(${code.text}) is made on the phone's thread: make it outside.`);
      return;
    }
    const here = declaration(called, name, there);
    if (here?.fn && !here.inside && follows(there)) {
      const own = reads(there);
      const missed = [...reads(here.fn)].filter((one) => !own.has(one));
      if (missed.length > 0) say(call, `${name}() reads ${missed.join(', ')}, which this does not name and so does not follow: read it here, or in a useDerivedValue.`);
    }
    if (here?.inside || (here && marked(here.fn)) || (here?.fn && runsThere(here.fn))) return;
    if (!here) {
      const from = imports.get(name);
      if (!from && BUILT_IN.has(name)) return;
      if (from && ENGINE.has(from.from)) return;
      if (from && marked(given(fileOf(from.from, path), from.name))) return;
    }
    say(call, `${name}() is ordinary app code called on the phone's thread: mark it 'worklet' where it is written, or reach it with scheduleOnRN.`);
  };

  /** What is handed on to a marked function of the app, such as what to do once a movement is over, from where ordinary code may be running. */
  const checkHanded = (call) => {
    const called = call.expression;
    if (!ts.isIdentifier(called)) return;
    const from = imports.get(called.text);
    const fn = declaration(called, called.text, null)?.fn ?? (from && !ENGINE.has(from.from) ? given(fileOf(from.from, path), from.name) : null);
    if (!marked(fn)) return;
    for (const one of call.arguments) {
      const handed = ts.isIdentifier(one) ? declaration(one, one.text, null)?.fn : isFunction(one) ? one : null;
      if (handed && !runsThere(handed)) say(one, `${called.text}() calls this on the phone's thread, where it does not live: mark it 'worklet'.`);
    }
  };

  /** Names from outside in a parameter's default, on its own or inside a pattern. */
  const checkDefaults = (node, fn) => {
    if (isUse(node) && (imports.has(node.text) || declaration(node, node.text, fn)?.inside === false)) {
      say(node, `${node.text} is a parameter's default on the phone's thread, which does not know it yet there: leave the parameter optional and fill it in the body.`);
    }
    if (!ts.isTypeNode(node)) ts.forEachChild(node, (child) => checkDefaults(child, fn));
  };

  const walk = (node, there) => {
    const next = isFunction(node) && !there && runsThere(node) ? node : there;
    if (next !== there) looked += 1;
    if (isFunction(node) && runsThere(node)) for (const one of node.parameters) checkDefaults(one, node);
    if (ts.isCallExpression(node)) {
      if (next) check(node, next);
      if (!next || marked(next)) checkHanded(node);
    }
    if (isUse(node)) {
      const own = next && declaration(node, node.text, next)?.inside;
      const lifted = !next && marked(declaration(node, node.text, file)?.fn);
      if ((next && !own && comesLater(node, next)) || (lifted && comesLater(node, node))) say(node, `${node.text} is written further down: move it above what uses it on the phone's thread.`);
    }
    if (next && ts.isPropertyAccessExpression(node) && node.name.text === 'current') say(node, `${node.getText()} is read on the phone's thread, which keeps the first copy: use a shared value.`);
    ts.forEachChild(node, (child) => walk(child, next));
  };
  walk(file, null);
}

if (wrong.length > 0) {
  console.error(`Called on the phone's thread, where it does not live (${wrong.length}):\n${wrong.map((one) => `  ${one}`).join('\n')}`);
  process.exit(1);
}
console.log(`${looked} functions on the phone's thread call only what lives there.`);
