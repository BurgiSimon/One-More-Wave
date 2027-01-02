// npm run build        -> dist/: the folder build, for shipping (itch.io, a website)
// npm run build:single -> dist-single/index.html: one file with everything
//                         inlined, which every check opens from disk
// Vitest reads the test block; Playwright has its own config.
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync } from 'node:fs';

/** The licences of everything that ships, at the end of the page: the build strips them from the code. */
const licences = {
  name: 'licences',
  apply: 'build' as const,
  transformIndexHtml: (html: string): string => `${html}\n<!--\nOne More Wave is made with the works below.\n\n${[['three.js', 'node_modules/three'], ['Young Serif', 'node_modules/@fontsource/young-serif'], ['Figtree', 'node_modules/@fontsource/figtree'], ['Claude Code Game Studios (parts of the test hook)', '.claude']].map(([name, at]) => `=== ${name} ===\n${readFileSync(`${at}/LICENSE`, 'utf8').trim().replaceAll('--', '- -')}`).join('\n\n')}\n\n=== Hash without Sine (in the shaders) ===\nCopyright (c) 2014 David Hoskins, MIT License, same terms as above. shadertoy.com/view/4djSRW\n-->\n`,
};

/**
 * What the published page may load: only its own files. A second wall, should a later change bring foreign text into the page
 * (SEC-013). The one-file build has its script inside the page and goes without.
 */
const policy = {
  name: 'policy',
  apply: 'build' as const,
  transformIndexHtml: (html: string): string => html.replace('<meta charset="utf-8">', `$&\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'">`),
};

export default defineConfig(({ mode }) => ({
  // Relative paths, so the build works from any folder, itch.io included.
  base: './',
  // Assets are imported in the code (new URL('../assets/x.png', import.meta.url)),
  // so Vite hashes them and the single file inlines them. A public folder would
  // not be inlined, so there is none.
  publicDir: false,
  plugins: mode === 'single' ? [viteSingleFile(), licences] : [policy, licences],
  // The game's page only: other pages in the project (one-shots in prototypes/)
  // are not scanned for packages.
  optimizeDeps: { entries: ['index.html'] },
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    emptyOutDir: true,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    testTimeout: 120_000, // some tests ride for minutes; a busy machine needs longer
  },
}));
