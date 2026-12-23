// The things that go wrong in real life: the program is killed half way, the drive is full, the drive disappears.
// npm run hard. The last two make a small virtual drive, so they need an administrator and are skipped without one.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statfsSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run, wait } from './run.mjs';

const box = mkdtempSync(join(realpathSync.native(tmpdir()), 'more-ssd-hard-')), old = new Date('2024-05-06T07:08:09Z'), admin = spawnSync('fltmc').status === 0, node = readFileSync(process.execPath), report = [];
const fill = (root, programs, files, size) => { for (let p = 0; p < programs; p++) { const d = join(root, 'Program ' + p); mkdirSync(d, { recursive: true }); for (let i = 0; i < files; i++) { const n = size(i), f = join(d, `${i}.dll`); writeFileSync(f, i % 9 === 8 ? randomBytes(n) : Buffer.concat([node.subarray((p * files + i) * 700001 % (node.length - n), (p * files + i) * 700001 % (node.length - n) + n)]), { flush: true }); utimesSync(f, old, old); } } };
const print = root => Object.fromEntries(readdirSync(root, { withFileTypes: true, recursive: true }).filter(f => f.isFile() && /\.dll$/.test(f.name)).map(f => { const p = join(f.parentPath, f.name); return [p, createHash('sha256').update(readFileSync(p)).digest('hex') + ' ' + statSync(p).mtimeMs]; }));
const disk = text => { const f = join(box, 'disk.txt'); writeFileSync(f, text.join('\r\n')); return execFileSync('diskpart', ['/s', f], { encoding: 'utf8' }); };
const letter = 'TUVWXYZ'.split('').find(l => !existsSync(l + ':\\')), vhd = join(box, 'drive.vhdx'), T = letter + ':\\', make = mb => { if (existsSync(vhd)) { try { unplug(); } catch { } rmSync(vhd); } disk([`create vdisk file="${vhd}" maximum=${mb} type=expandable`, `select vdisk file="${vhd}"`, 'attach vdisk', 'create partition primary', 'format fs=ntfs quick label=hard', `assign letter=${letter}`]); wof(); }, unplug = () => disk([`select vdisk file="${vhd}"`, 'detach vdisk']);
const plug = async () => { disk([`select vdisk file="${vhd}"`, 'attach vdisk']); for (let i = 0; i < 60 && !existsSync(T); i++) await wait(250); if (!existsSync(T)) { disk([`select vdisk file="${vhd}"`, 'select partition 1', `assign letter=${letter}`]); await wait(500); } wof(); };
function wof() { spawnSync('fltmc', ['attach', 'wof', letter + ':']); } // Windows Server does not do this by itself for a drive that was just plugged in
const seed = Number(process.env.SEED) || Date.now() % 1e6; let state = seed; const chance = (a, b) => { state = (state * 1103515245 + 12345) % 2147483648; return a + state / 2147483648 * (b - a); };
before(() => console.log('seed', seed)); after(() => { if (existsSync(vhd)) try { unplug(); } catch { } rmSync(box, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, report.map(l => `- ${l}\n`).join(''), { flag: 'a' }); });

const rounds = Number(process.env.ROUNDS) || 12;
test('killed at a random moment, again and again: no file is ever damaged', async t => {
  const root = join(box, 'killed'); fill(root, 3, 24, i => 200_000 + i * 650_000); const first = print(root), files = Object.keys(first).length; let middle = 0;
  for (let i = 0; i < rounds; i++) { const a = await run(root), back = i % 3 === 2; const all = () => a.last.items.reduce((n, x) => n + Math.abs(x.got), 0); await a.give((back ? 'back ' : 'go ') + a.ids()); await a.until(s => s.phase === (back ? 'back' : 'work') || s.phase === 'done'); await wait(chance(0, 700)); const busy = a.last.phase !== 'done'; if (busy && all() > 0) middle++; await a.kill(); assert.deepEqual(print(root), first, `round ${i}`); if (!busy && !back) execFileSync('compact', ['/u', '/exe', '/i', '/q', '/s:' + root]); }
  t.diagnostic(`${middle} of ${rounds} kills came half way`); assert.ok(middle > 0); const a = await run(root); await a.order('go ' + a.ids() + ' all'); assert.equal(a.last.wrong, 0); await a.close(); assert.deepEqual(print(root), first); report.push(`Killed ${rounds} times at a random moment, ${middle} of them half way through the work: ${files} files, 0 damaged`);
});

test('an almost full drive never runs out, and nothing is damaged', { skip: !admin && 'needs an administrator' }, async t => {
  make(1400); fill(join(T, 'Programs'), 2, 12, i => 3_000_000 + i * 4_000_000); const first = print(join(T, 'Programs')); writeFileSync(join(T, 'filler'), Buffer.alloc(8), {}); const room = () => { const s = statfsSync(T); return s.bavail * s.bsize; }; let n = 0; while (room() > 330e6) writeFileSync(join(T, 'filler' + n++), randomBytes(Math.min(50e6, Math.max(4096, room() - 320e6))));
  const was = room(); let least = was; const a = await run(join(T, 'Programs')), look = setInterval(() => { least = Math.min(least, room()); }, 5); await a.order('go ' + a.ids() + ' all'); await wait(400); clearInterval(look); const s = a.last; await a.close(); t.diagnostic(`free ${(was / 1e6).toFixed()} MB, lowest ${(least / 1e6).toFixed()} MB, now ${(room() / 1e6).toFixed()} MB, no room for ${s.failed}, refused ${s.busy}`);
  assert.deepEqual(print(join(T, 'Programs')), first); assert.equal(s.wrong, 0); assert.ok(least > 240e6, 'it kept 256 MB free'); assert.ok(room() > was + 50e6); report.push(`Almost full drive: started with ${(was / 1e6).toFixed()} MB free, never under ${(least / 1e6).toFixed()} MB, ended with ${(room() / 1e6).toFixed()} MB, 0 damaged`); unplug(); rmSync(vhd);
});

test('the drive is pulled out half way, like a power cut: after plugging it in, every file is whole', { skip: !admin && 'needs an administrator' }, async t => {
  make(2600); fill(join(T, 'Programs'), 3, 20, i => 300_000 + i * 900_000); const first = print(join(T, 'Programs')); unplug(); let middle = 0; const cuts = Math.max(6, rounds / 2 | 0);
  for (let i = 0; i < cuts; i++) { await plug(); const a = await run(join(T, 'Programs')), back = i % 3 === 2; await a.give((back ? 'back ' : 'go ') + a.ids()); await a.until(s => s.phase === (back ? 'back' : 'work') || s.phase === 'done'); await wait(chance(20, 600)); if (a.last.phase !== 'done') middle++; unplug(); await a.kill(); await plug(); const check = spawnSync('chkdsk', [letter + ':'], { encoding: 'utf8' }); assert.equal(check.status, 0, check.stdout?.slice(-600)); assert.deepEqual(print(join(T, 'Programs')), first, `cut ${i}`); unplug(); }
  t.diagnostic(`${middle} of ${cuts} cuts came half way`); assert.ok(middle > 0); report.push(`Drive pulled out ${cuts} times, ${middle} of them half way: ${Object.keys(first).length} files, 0 damaged, Windows' own disk check found nothing`);
});
