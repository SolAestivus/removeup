// Builds dist/index.html: ONE self-contained file (CSS + JS + icon inlined).
// Works from a double-click (file://), on GitHub Pages, and as Capacitor's webDir.
//   npm install && npm run build

import { build } from 'esbuild';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
await mkdir(dist, { recursive: true });

const result = await build({
  entryPoints: [join(root, 'js/main.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020', 'chrome90', 'safari14'],
  write: false,
  legalComments: 'none',
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
let css = await readFile(join(root, 'css/styles.css'), 'utf8');
// Inline the font files so the build stays one self-contained file.
for (const m of [...css.matchAll(/url\('\.\.\/fonts\/([\w-]+\.woff2)'\)/g)]) {
  const data = await readFile(join(root, 'fonts', m[1]));
  css = css.replace(m[0], `url(data:font/woff2;base64,${data.toString('base64')})`);
}
const favicon = await readFile(join(root, 'favicon.svg'), 'utf8');
const faviconUri = `data:image/svg+xml;base64,${Buffer.from(favicon).toString('base64')}`;

let html = await readFile(join(root, 'index.html'), 'utf8');
html = html
  .replace('<link rel="icon" href="favicon.svg" type="image/svg+xml">', `<link rel="icon" href="${faviconUri}" type="image/svg+xml">`)
  .replace('<link rel="stylesheet" href="css/styles.css">', () => `<style>\n${css}\n</style>`)
  .replace('<script type="module" src="js/main.js"></script>', () => `<script>\n${js}\n</script>`);

if (html.includes('js/main.js') || html.includes('css/styles.css')) throw new Error('Inlining failed');
await writeFile(join(dist, 'index.html'), html);
await copyFile(join(root, 'favicon.svg'), join(dist, 'favicon.svg'));
console.log(`dist/index.html written (${(html.length / 1024).toFixed(0)} KB)`);
