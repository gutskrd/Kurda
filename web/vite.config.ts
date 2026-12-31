/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { LOCALES_IN_REVIEW } from '../shared/src/locales';
import { pressStyles } from './src/lib/pressStyles';
import { trimIconWeights } from './src/lib/iconWeights';
import { isFrontKey, sliceModule } from './src/i18n/slice';

const require = createRequire(import.meta.url);

// The router's package points every import at its build with development warnings; the build ships the other one. It is
// found through react-router-dom, as npm may keep the router inside it rather than beside it.
const routerDom = createRequire(require.resolve('react-router-dom/package.json'));
const ROUTER_BUILD = join(dirname(routerDom.resolve('react-router/package.json')), 'dist', 'production');

// React, its renderer and the router change with a dependency update, not with a deploy, so they get a chunk of their
// own that a returning browser still has after the app's code changes.
const VENDOR = /\/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom)\//;

/** Icon modules keep only the weights the app draws (src/lib/iconWeights.ts). */
function iconWeights(): Plugin {
  return {
    name: 'icon-weights',
    apply: 'build',
    transform(code, id) {
      if (!id.includes('/@phosphor-icons/react/dist/defs/')) return null;
      const trimmed = trimIconWeights(code);
      return trimmed === null ? null : { code: trimmed, map: null };
    },
  };
}

const WEB = dirname(fileURLToPath(import.meta.url));
/** Where the catalogues live, for their front-page slices. */
const I18N = join(WEB, 'src', 'i18n');
const FRONT_SLICE = 'virtual:front-catalogue/';

/** Each language's slice of the words the front page draws, `virtual:front-catalogue/<locale>` (src/i18n/slice.ts). */
function frontSlices(): Plugin {
  return {
    name: 'front-slices',
    resolveId(id) {
      return id.startsWith(FRONT_SLICE) ? '\0' + id : null;
    },
    load(id) {
      if (!id.startsWith('\0' + FRONT_SLICE)) return null;
      const locale = id.slice(FRONT_SLICE.length + 1);
      if (!/^[a-z]+$/.test(locale)) throw new Error(`front slice: no catalogue named ${locale}`);
      const file = join(I18N, `${locale}.ts`);
      this.addWatchFile(file);
      return sliceModule(readFileSync(file, 'utf8'), isFrontKey);
    },
  };
}

/**
 * Names the built files public/early.js fetches ahead: each language's catalogue and its front-page slice, and the code
 * and sheets of the front page and the wall beyond what the shell already loads. They go into the shell as a data block,
 * which is never run.
 */
function earlyFiles(): Plugin {
  const PAGES: Record<string, string> = { '/': '/src/pages/Landing.tsx', '/app': '/src/pages/Civak.tsx' };
  return {
    name: 'early-files',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle, path }) {
        // Only the app's shell: Kevok's page for the phone (flight.html) needs none of this.
        if (!bundle || path !== '/index.html') return [];
        const chunks = Object.values(bundle).filter((c) => c.type === 'chunk');
        const named = (end: string) => chunks.find((c) => c.facadeModuleId?.endsWith(end));
        const entry = chunks.find((c) => c.isEntry && c.facadeModuleId?.endsWith('/index.html'));
        // What the shell already asks for: the entry and the chunks it imports.
        const shell = new Set([entry?.fileName, ...(entry?.imports ?? [])]);
        const filesOf = (chunk: (typeof chunks)[number]): string[] => {
          const seen = new Set<string>();
          const files: string[] = [];
          const visit = (name: string): void => {
            const c = bundle[name];
            if (seen.has(name) || shell.has(name) || !c || c.type !== 'chunk') return;
            seen.add(name);
            files.push('/' + name, ...[...(c.viteMetadata?.importedCss ?? [])].map((css) => '/' + css));
            c.imports.forEach(visit);
          };
          visit(chunk.fileName);
          return files;
        };
        // Each catalogue is its own chunk, named after its module (src/i18n/catalogues.ts).
        const catalogues = Object.fromEntries(
          chunks.flatMap((c) => {
            const locale = /\/src\/i18n\/([a-z]+)\.ts$/.exec(c.facadeModuleId ?? '')?.[1];
            return locale && !c.isEntry ? [[locale, '/' + c.fileName]] : [];
          }),
        );
        // And each one's front-page slice, fetched instead on a first visit to the front page (src/i18n/slice.ts).
        const slices = Object.fromEntries(
          chunks.flatMap((c) => {
            const id = c.facadeModuleId ?? '';
            return id.startsWith('\0' + FRONT_SLICE) ? [[id.slice(FRONT_SLICE.length + 1), '/' + c.fileName]] : [];
          }),
        );
        const pages = Object.fromEntries(
          Object.entries(PAGES).flatMap(([path, source]) => {
            const c = named(source);
            return c ? [[path, filesOf(c)]] : [];
          }),
        );
        // `<` is escaped so no file name could ever close the block early.
        const data = JSON.stringify({ catalogues, slices, pages, inReview: LOCALES_IN_REVIEW }).replace(/</g, '\\u003c');
        return [
          { tag: 'script', attrs: { type: 'application/json', id: 'early-files' }, children: data, injectTo: 'head' },
          // Async, so it runs as soon as it arrives rather than waiting for the app's sheet like a plain script would.
          { tag: 'script', attrs: { src: '/early.js', async: true }, injectTo: 'head' },
        ];
      },
    },
  };
}

// The app talks to the API cross-origin via VITE_API_URL (src/lib/config.ts); point it at http://localhost:3000 for a
// local API. There is no build-time secret.
export default defineConfig(({ command }) => ({
  plugins: [react(), iconWeights(), frontSlices(), earlyFiles()],
  // Pressed looks only for real presses, hover looks only where something can hover (src/lib/pressStyles.ts).
  css: { postcss: { plugins: [pressStyles()] } },
  server: { port: 5174 },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      // The app, and Kevok's page for phone apps that do not carry it themselves (src/games/flight/embed.ts).
      input: { index: join(WEB, 'index.html'), flight: join(WEB, 'flight.html') },
      output: {
        manualChunks: (id: string) => (VENDOR.test(id) ? 'vendor' : undefined),
        // A language's front-page slice is named apart from its whole catalogue, which shares the locale's name.
        chunkFileNames: (chunk: { facadeModuleId: string | null }) =>
          chunk.facadeModuleId?.startsWith('\0' + FRONT_SLICE) ? 'assets/front-[name]-[hash].js' : 'assets/[name]-[hash].js',
      },
    },
  },
  resolve: {
    // Mobile pins a different React patch, so tests could load two copies (null hook dispatcher); force one.
    dedupe: ['react', 'react-dom', 'react-router-dom'],
    alias:
      command === 'build'
        ? [
            { find: /^react-router$/, replacement: join(ROUTER_BUILD, 'index.mjs') },
            { find: /^react-router\/dom$/, replacement: join(ROUTER_BUILD, 'dom-export.mjs') },
          ]
        : [],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
}));
