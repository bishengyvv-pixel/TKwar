import { context } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

await mkdir(dist, { recursive: true });
await copyFile(path.join(root, 'index.html'), path.join(dist, 'index.html'));

const ctx = await context({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  outfile: path.join(dist, 'game.js'),
  sourcemap: 'inline',
  logLevel: 'info'
});
await ctx.watch();
const { port } = await ctx.serve({ servedir: dist, host: '127.0.0.1', port: 5173 });
console.log('dev server: http://localhost:' + port);
