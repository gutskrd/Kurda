#!/usr/bin/env node
/**
 * CI security gate: fail on any high/critical npm advisory EXCEPT a
 * small, documented allowlist of advisories that are (a) in build-time-only
 * tooling with no runtime/user exposure and (b) not yet cleanly fixable.
 *
 * This keeps `npm audit --audit-level=high` strong — any NEW high/critical, or
 * any advisory not on the list, still fails the build — while not blocking every
 * PR on a known, non-exploitable, upstream-pending issue. Prefer a real fix
 * (bump / override) over adding to this list; each entry must justify itself and
 * name the condition under which it is removed.
 */
import { execSync } from 'node:child_process';

/**
 * advisoryId -> why it's accepted + when to drop it. An entry given as
 * `{ why, only }` is accepted only while every vulnerable copy lies under one
 * of the `only` paths: the same advisory anywhere else (a runtime copy) still
 * fails the build.
 */
const ALLOWLIST = {
  // zod can exhaust memory validating an oversized collection with a size
  // constraint. The API's own zod, which checks what strangers send, is on
  // 4.6.7, the fixed release, and is not covered by this entry: only the copy
  // the Expo command line carries for itself is. That one is zod 3, which
  // checks Expo's and this project's own config files on a developer's
  // machine, is not bundled into the app, and has no fixed release (the
  // advisory's patched range starts at 4.6.6; the CLI is written against 3).
  //
  // Since expo 57.0.31 the command line sits inside the expo package's own
  // node_modules rather than at the root, because the peers of its router
  // server no longer fit beside the root react, and npm places its zod there
  // beside it. Nothing else under that folder asks for zod, so the copy there
  // is the same build-only one and is accepted under either path.
  //
  // REMOVE once an Expo release moves @expo/cli to a patched zod.
  'GHSA-mrhx-c7xc-m3w5': {
    why: 'zod memory exhaustion — only the copy inside @expo/cli (build-only, zod 3, no fixed 3.x); the API runs the fixed 4.6.7',
    only: ['node_modules/@expo/cli/', 'node_modules/expo/node_modules/'],
  },
};

function auditJson() {
  try {
    // npm audit exits non-zero when advisories exist; capture stdout regardless.
    return JSON.parse(execSync('npm audit --json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch (err) {
    if (err.stdout) return JSON.parse(err.stdout);
    throw err;
  }
}

const report = auditJson();
const vulns = report.vulnerabilities ?? {};

/** Collect distinct advisory ids at high/critical severity (leaf advisory objects), and where each vulnerable copy is. */
const seen = new Map(); // id -> { title, severity, packages:Set, nodes:Set }
for (const [pkg, v] of Object.entries(vulns)) {
  if (v.severity !== 'high' && v.severity !== 'critical') continue;
  for (const via of v.via ?? []) {
    if (typeof via === 'object' && via.url) {
      const id = via.url.split('/').pop();
      if (!seen.has(id)) seen.set(id, { title: via.title, severity: via.severity ?? v.severity, packages: new Set(), nodes: new Set() });
      seen.get(id).packages.add(pkg);
      for (const node of v.nodes ?? []) seen.get(id).nodes.add(node);
    }
  }
}

/** Whether an advisory is accepted: on the list, and, for an entry limited to some paths, found nowhere else. */
function allowed(id, info) {
  const entry = ALLOWLIST[id];
  if (entry === undefined) return false;
  if (typeof entry === 'string') return true;
  return [...info.nodes].every((node) => entry.only.some((path) => node.startsWith(path)));
}

const unexpected = [...seen.entries()].filter(([id, info]) => !allowed(id, info));

console.log('npm audit high/critical advisories:');
for (const [id, info] of seen) {
  const status = allowed(id, info) ? 'ALLOWLISTED' : 'BLOCKING';
  console.log(`  [${status}] ${id} (${info.severity}) — ${info.title}`);
  if (!allowed(id, info) && id in ALLOWLIST) console.log(`    accepted only under ${ALLOWLIST[id].only.join(', ')}; found at ${[...info.nodes].join(', ')}`);
}

if (unexpected.length > 0) {
  console.error(`\n✖ ${unexpected.length} high/critical advisory(ies) not on the allowlist — failing.`);
  console.error('  Fix them (npm audit fix / an override) or, if truly unfixable + non-exploitable, add a justified entry to scripts/ci-audit.mjs.');
  process.exit(1);
}

console.log(`\n✓ No blocking advisories (${seen.size} allowlisted, documented in scripts/ci-audit.mjs).`);
