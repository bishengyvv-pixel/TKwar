import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

await mkdir(dist, { recursive: true });
await build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'es2020',
  outfile: path.join(dist, 'game.js'),
  legalComments: 'none',
  loader: { '.ogg': 'dataurl' },
  logLevel: 'info'
});
await copyFile(path.join(root, 'index.html'), path.join(dist, 'index.html'));
console.log('built dist/index.html + dist/game.js');
