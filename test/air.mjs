// Measures how much of a program, or of anything else you can download, is air: unpacks it on a fresh Windows machine and lets Windows' own compact.exe squeeze it.
// Only for the throwaway machines of GitHub Actions. node test/air.mjs [part] [of how many parts]
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, openAsBlob, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { weigh } from '../src/weigh.js';

if (!process.env.GITHUB_ACTIONS) throw new Error('This is for GitHub Actions only: it squeezes the programs in place.');
const [part = 0, parts = 1] = process.argv.slice(2).map(Number), from = process.env.AIR_LIST ?? new URL('../air.json', import.meta.url), list = JSON.parse(readFileSync(from, 'utf8'));
// In a pull request, only what is new or changed there.
const base = process.env.GITHUB_BASE_REF && spawnSync('git', ['show', `origin/${process.env.GITHUB_BASE_REF}:air.json`], { encoding: 'utf8' }), old = new Set(base && base.status === 0 ? JSON.parse(base.stdout).map(p => JSON.stringify(p)) : []);
const mine = list.filter(p => !old.has(JSON.stringify(p))).filter((_, i) => i % parts === part), out = [], bad = [], run = (file, args) => execFileSync(file, args, { stdio: ['ignore', 'ignore', 'inherit'], maxBuffer: 1e9 });
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(f => f.isDirectory() ? walk(join(dir, f.name)) : f.isFile() ? [join(dir, f.name)] : []);

function fetchIt(p, dir) {
  if (p.at) { const at = p.at.replace(/^~/, homedir()); if (!existsSync(at)) throw new Error(at + ' is not here'); return at; }
  mkdirSync(dir, { recursive: true });
  if (p.npm) { writeFileSync(join(dir, 'package.json'), '{}'); execFileSync(`npm install --ignore-scripts --no-audit --no-fund ${p.npm.split(' ').map(n => { if (!/^[@\w./-]+$/.test(n)) throw new Error('odd name: ' + n); return n; }).join(' ')}`, { cwd: dir, shell: true, stdio: 'inherit' }); return join(dir, 'node_modules'); }
  if (p.pip) { run('python', ['-m', 'pip', 'install', '--quiet', '--only-binary', ':all:', '--target', dir, ...p.pip.split(' ')]); return dir; }
  if (!/^https:\/\//.test(p.get)) throw new Error('get has to be an https address');
  const packed = p.get.match(/\.(zip|7z|msi|gz)$/), file = packed ? dir + packed[0] : join(dir, p.get.split('/').at(-1)); run('curl.exe', ['-sSfL', '--retry', '3', '-o', file, p.get]); if (!packed) return dir;
  if (file.endsWith('.msi')) run('msiexec', ['/a', file, '/qn', 'TARGETDIR=' + dir]); else run('7z', ['x', '-y', '-bd', '-o' + dir, file]);
  rmSync(file); return dir;
}

for (const p of mine) {
  const dir = join(tmpdir(), 'air-' + list.indexOf(p)), t = Date.now();
  try {
    const at = fetchIt(p, dir), guess = await weigh(await Promise.all(walk(at).map(f => openAsBlob(f)))), t2 = Date.now();
    // "/s:" wants the folder in the same word. The last lines are: 1,234 total bytes of data are stored in 567 bytes.
    const said = spawnSync('compact', ['/c', `/s:${at}`, '/a', '/i', '/f', '/q', '/exe:xpress8k'], { encoding: 'utf8', maxBuffer: 1e9 }).stdout, sum = said.match(/([\d.,\s]+) total bytes of data are stored in\s+([\d.,\s]+) bytes/); if (!sum) throw new Error('compact said: ' + said.slice(-300));
    const [size, now] = sum.slice(1).map(n => Number(n.replace(/\D/g, ''))), air = Math.round((1 - now / size) * 100), line = { ...p, size: Number((size / 1e6).toPrecision(3)), air };
    out.push(line); writeFileSync('air-out.json', JSON.stringify(out)); console.log(`${p.name}: ${line.size} MB, ${air}% air, the browser would say ${(guess.air * 100).toFixed(1)}% (${guess.files} files, ${Math.round((t2 - t) / 1000)} s to get, ${Math.round((Date.now() - t2) / 1000)} s to squeeze)`);
    if (p.air === undefined) bad.push(`${p.name} has no numbers yet. Put this line in air.json: ${JSON.stringify(line)}`); else if (Math.abs(p.air - air) > 1 || Math.abs(p.size / line.size - 1) > .02) bad.push(`${p.name} says ${p.size} MB and ${p.air}%, measured: ${JSON.stringify(line)}`);
  } catch (e) { bad.push(`${p.name}: ${e.message.slice(0, 300)}`); }
  if (!p.at) rmSync(dir, { recursive: true, force: true });
}
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, [...out.map(p => `- ${p.name}: ${p.size} MB, **${p.air}% air**`), ...bad.map(b => `- ${b}`)].join('\n') + '\n');
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
