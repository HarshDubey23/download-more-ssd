// Puts the page into one index.html: it is the website, and it is also what the program shows. Then: build.cmd
import { buildSync } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const read = (f, how = 'utf8') => readFileSync(new URL(f, import.meta.url), how);
const code = buildSync({ entryPoints: ['src/ui.js'], absWorkingDir: import.meta.dirname, bundle: true, minify: true, write: false, format: 'iife', legalComments: 'none', target: 'es2022', charset: 'utf8' }).outputFiles[0].text;
const parts = { '/*@@FONTS@@*/': `@font-face{font-family:Anybody;font-weight:100 900;font-stretch:50% 150%;font-display:block;src:url(data:font/woff2;base64,${read('node_modules/@fontsource-variable/anybody/files/anybody-latin-standard-normal.woff2', 'base64')}) format("woff2")}`, '//@@UI@@': code.trim().replaceAll('</script', '<\\/script') };
let page = read('src/page.html'); for (const [mark, text] of Object.entries(parts)) page = page.replace(mark, () => text);
// The browser runs exactly this script and this style and refuses any other, so nothing injected can run.
const hashes = tag => [...page.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`).join(' ');
writeFileSync(new URL('index.html', import.meta.url), page.replace('@@SCRIPTS@@', hashes('script')).replace('@@STYLES@@', hashes('style')));
console.log(`index.html ${(page.length / 1024).toFixed(0)} KB`);
