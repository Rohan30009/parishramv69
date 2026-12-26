import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { cpSync, existsSync, mkdirSync } from 'node:fs';

// Keep legacy URL paths intact in production without moving source folders.
function preserveLegacyRuntimeAssets(): Plugin {
  let outDir = resolve(__dirname, 'dist');
  return {
    name: 'preserve-legacy-runtime-assets',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      mkdirSync(outDir, { recursive: true });
      for (const directory of ['js', 'css', 'data', 'assets', 'study-material']) {
        const source = resolve(__dirname, directory);
        if (existsSync(source)) {
          // Answer-key scans and evidence stay in the repository but are never published.
          cpSync(source, resolve(outDir, directory), { recursive: true, force: true, filter: (from) => !from.startsWith(resolve(__dirname, 'data/papers/answer-keys')) });
        }
      }
      // Only the content the new screens read. content/legacy holds source evidence and is not published.
      for (const part of ['app', 'policies', 'blueprints', 'exams', 'papers', 'recall', 'flashcards', 'packs', 'account']) {
        cpSync(resolve(__dirname, 'content', part), resolve(outDir, 'content', part), { recursive: true, force: true });
      }
      // Classic script loaded by index.html outside js/.
      const loader = resolve(__dirname, 'data-loader.js');
      if (existsSync(loader)) {
        cpSync(loader, resolve(outDir, 'data-loader.js'), { force: true });
      }
    },
  };
}

export default defineConfig({
  base: './',
  server: { port: 5173 },
  resolve: { alias: { '@ui': resolve(__dirname, 'packages/ui/src/index.ts') } },
  build: {
    rollupOptions: {
      input: {
        app: resolve(__dirname, 'app/index.html'),
        main: resolve(__dirname, 'index.html'),
        diagnostic: resolve(__dirname, 'diagnostic.html'),
      },
    },
  },
  plugins: [react(), preserveLegacyRuntimeAssets()],
});
