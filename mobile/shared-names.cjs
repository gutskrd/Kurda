/**
 * As the app is built for phones, whatever it takes from the shared workspace is taken from the very file that holds it.
 * Code is woken where it is first used, and the workspace's index hands most things on with `export *`: asked for one, it
 * woke every file it has, at every opening of the app.
 */
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { parseSync, types: t } = require('@babel/core');

const SHARED = '@kurda/shared';
const INDEX = path.join(__dirname, '../shared/src/index.ts');

const known = new Map();
/** Everything a file gives that is there when the app runs, so not its types: by name, the file that holds it and its name there. */
function placesOf(file) {
  if (known.has(file)) return known.get(file);
  const { program } = parseSync(readFileSync(file, 'utf8'), { filename: file, babelrc: false, configFile: false, parserOpts: { plugins: ['typescript'] } });
  const places = new Map();
  known.set(file, places);
  const given = program.body.filter((node) => node.exportKind !== 'type');
  const next = (node) => (node.source?.value.startsWith('.') ? path.join(path.dirname(file), node.source.value.replace(/\.js$/, '.ts')) : null);
  for (const node of given.filter((one) => t.isExportNamedDeclaration(one))) {
    for (const one of node.specifiers) {
      if (one.exportKind === 'type') continue;
      const from = t.isExportSpecifier(one) && next(node);
      places.set(one.exported.name, (from && placesOf(from).get(one.local.name)) || { file, name: one.exported.name });
    }
    if (t.isTSEnumDeclaration(node.declaration)) places.set(node.declaration.id.name, { file, name: node.declaration.id.name });
    else if (node.declaration) for (const name of Object.keys(t.getOuterBindingIdentifiers(node.declaration))) places.set(name, { file, name });
  }
  // What a file names itself comes before what it hands on whole.
  for (const node of given.filter((one) => t.isExportAllDeclaration(one))) for (const [name, place] of placesOf(next(node))) if (!places.has(name)) places.set(name, place);
  return places;
}

/** The build keeps what it has made of a file until that file changes, and none changes when something it asks for is moved. */
const fingerprint = () =>
  createHash('sha1')
    .update(readFileSync(__filename))
    .update(JSON.stringify([...placesOf(INDEX)].map(([name, place]) => [name, path.relative(__dirname, place.file), place.name])))
    .digest('hex')
    .slice(0, 12);

/** For the build: what a file takes from the workspace, or hands on from it, by the file that holds it. A type stays where it is and is left out later. */
const fromItsFile = () => ({
  visitor: {
    Program(program, { filename }) {
      let moved = false;
      for (const at of program.get('body')) {
        const { node } = at;
        const taking = t.isImportDeclaration(node) && node.importKind !== 'type';
        if ((!taking && !(t.isExportNamedDeclaration(node) && node.exportKind !== 'type')) || node.source?.value !== SHARED) continue;
        const files = new Map();
        const left = node.specifiers.filter((one) => {
          const place = t.isImportSpecifier(one) || t.isExportSpecifier(one) ? placesOf(INDEX).get((one.imported ?? one.local).name) : undefined;
          if (!place || (one.importKind ?? one.exportKind) === 'type') return true;
          const there = t.identifier(place.name);
          files.set(place.file, [...(files.get(place.file) ?? []), taking ? t.importSpecifier(one.local, there) : t.exportSpecifier(there, one.exported)]);
          return false;
        });
        if (files.size === 0) continue;
        moved = true;
        const asked = [...files].map(([file, names]) => {
          const source = t.stringLiteral(path.relative(path.dirname(filename), file).split(path.sep).join('/').replace(/\.ts$/, '').replace(/^(?!\.)/, './'));
          return taking ? t.importDeclaration(names, source) : t.exportNamedDeclaration(null, names, source);
        });
        if (left.length > 0) asked.push(taking ? t.importDeclaration(left, node.source) : t.exportNamedDeclaration(null, left, node.source));
        at.replaceWithMultiple(asked);
      }
      if (moved) program.scope.crawl();
    },
  },
});

module.exports = { INDEX, fingerprint, fromItsFile, placesOf };
