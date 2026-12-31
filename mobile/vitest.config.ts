import { transformAsync } from '@babel/core';
import { defineConfig, type Plugin } from 'vitest/config';
import { remembering } from './babel.config.cjs';

/** Screens are tested as they ship: with what they drew remembered by the build (`experiments.reactCompiler` in app.json). */
const remembered = (): Plugin => ({
  name: 'remembered-drawing',
  enforce: 'pre',
  async transform(code, id) {
    if (!/\/mobile\/(src\/.*|App)\.tsx?$/.test(id) || /\.test\.|\/testing\/|\/catalogues\//.test(id)) return null;
    const out = await transformAsync(code, {
      filename: id,
      babelrc: false,
      configFile: false,
      sourceMaps: true,
      parserOpts: { plugins: ['typescript', ...(id.endsWith('x') ? (['jsx'] as const) : [])] },
      plugins: [['babel-plugin-react-compiler', remembering]],
    });
    return out?.code ? { code: out.code, map: out.map } : null;
  },
});

// everything else is vitest's default; the setup only gives screens time to draw (src/testing/setup.ts)
export default defineConfig({
  plugins: [remembered()],
  test: {
    setupFiles: ['./src/testing/setup.ts'],
  },
});
