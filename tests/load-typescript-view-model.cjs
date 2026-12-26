'use strict';
/** Test-only loader: transpile source TypeScript without modifying production modules. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

function loadTypeScriptViewModel(sourceName) {
  if (!/^[a-z-]+-view-model\.ts$/.test(sourceName)) throw new Error('Unexpected model filename');
  const root = path.resolve(__dirname, '..');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'parishram-parity-'));
  fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}\n');
  const compiler = require.resolve('typescript/bin/tsc');
  const args = [
    '--target', 'ES2020', '--module', 'ESNext', '--moduleResolution', 'bundler',
    '--lib', 'ES2020,DOM', '--outDir', temp,
    path.join(root, 'engine', sourceName), path.join(root, 'engine', 'state-store.ts'),
  ];
  try {
    execFileSync(process.execPath, [compiler, ...args], {cwd:root, stdio:'pipe'});
  } catch (error) {
    const details = error.stderr?.toString() || error.message;
    throw new Error(`TypeScript test compilation failed: ${details}`);
  }
  // Compiled ES modules need explicit .js suffixes under Node ESM.
  for (const file of fs.readdirSync(temp).filter(name => name.endsWith('.js'))) {
    const location = path.join(temp, file);
    const js = fs.readFileSync(location, 'utf8').replace(/(from\s+['"]\.\/[a-z-]+)(['"])/g, '$1.js$2');
    fs.writeFileSync(location, js);
  }
  return import(pathToFileURL(path.join(temp, sourceName.replace(/\.ts$/, '.js'))).href);
}
module.exports = { loadTypeScriptViewModel };
