// The things that go wrong in real life: the program is killed half way, the drive is full, the drive disappears.
// npm run hard. The last two make a small virtual drive, so they need an administrator and are skipped without one.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, symlinkSync, existsSync, fsyncSync, linkSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, rmSync, statfsSync, statSync, truncateSync, utimesSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run, wait } from './run.mjs';

const box = mkdtempSync(join(realpathSync.native(tmpdir()), 'more-ssd-hard-')), old = new Date('2024-05-06T07:08:09Z'), admin = spawnSync('fltmc').status === 0, node = readFileSync(process.execPath), report = [];
const fill = (root, programs, files, size) => { for (let p = 0; p < programs; p++) { const d = join(root, 'Program ' + p); mkdirSync(d, { recursive: true }); for (let i = 0; i < files; i++) { const n = size(i), f = join(d, `${i}.dll`); writeFileSync(f, i % 9 === 8 ? randomBytes(n) : mixed(i, Buffer.concat([node.subarray((p * files + i) * 700001 % (node.length - n), (p * files + i) * 700001 % (node.length - n) + n)])), { flush: true }); utimesSync(f, old, old); } } };
// In every third file, one 64 KB in four is noise. Windows keeps such pieces as they are, so nothing would complain if they got lost.
const mixed = (i, b) => { if (i % 3 === 1) for (let at = 0; at + 65536 <= b.length; at += 262144) randomBytes(65536).copy(b, at); return b; };
const print = root => Object.fromEntries(readdirSync(root, { withFileTypes: true, recursive: true }).filter(f => f.isFile() && /\.dll$/.test(f.name)).map(f => { const p = join(f.parentPath, f.name); return [p, createHash('sha256').update(readFileSync(p)).digest('hex') + ' ' + statSync(p).mtimeMs]; }));
const disk = text => { const f = join(box, 'disk.txt'); writeFileSync(f, text.join('\r\n')); try { return execFileSync('diskpart', ['/s', f], { encoding: 'utf8' }); } catch (e) { if (e.status === 0xC0000374 && /successfully detached/.test(e.stdout)) return e.stdout; throw e; } }; // on Server 2022 diskpart sometimes crashes after its work is done
const letter = 'TUVWXYZ'.split('').find(l => !existsSync(l + ':\\')), vhd = join(box, 'drive.vhdx'), T = letter + ':\\', make = mb => { if (existsSync(vhd)) { try { unplug(); } catch { } rmSync(vhd); } disk([`create vdisk file="${vhd}" maximum=${mb} type=expandable`, `select vdisk file="${vhd}"`, 'attach vdisk', 'create partition primary', 'format fs=ntfs quick label=hard', `assign letter=${letter}`]); wof(); }, unplug = () => disk([`select vdisk file="${vhd}"`, 'detach vdisk']);
const plug = async () => { disk([`select vdisk file="${vhd}"`, 'attach vdisk']); for (let i = 0; i < 60 && !existsSync(T); i++) await wait(250); if (!existsSync(T)) { disk([`select vdisk file="${vhd}"`, 'select partition 1', `assign letter=${letter}`]); await wait(500); } wof(); };
function wof() { spawnSync('fltmc', ['attach', 'wof', letter + ':']); } // Windows Server does not do this by itself for a drive that was just plugged in
const seed = Number(process.env.SEED) || Date.now() % 1e6; let state = seed; const chance = (a, b) => { state = (state * 1103515245 + 12345) % 2147483648; return a + state / 2147483648 * (b - a); };
before(() => console.log('seed', seed)); after(() => { if (existsSync(vhd)) try { unplug(); } catch { } rmSync(box, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, report.map(l => `- ${l}\n`).join(''), { flag: 'a' }); });


// The drive is pulled out while somebody squeezes programs that were updated two days ago, and then only the weekly task gets to look at them.
const root = join(T, 'Programs'), key = 'HKLM\\SOFTWARE\\DownloadMoreSSD', noted = () => spawnSync('reg', ['query', key, '/v', 'Working']).status === 0, note = () => spawnSync('reg', ['add', key, '/v', 'Working', '/t', 'REG_MULTI_SZ', '/d', root, '/f']);
const keep = exe => { const r = spawnSync(exe, ['--no-admin', '--no-window', '--keep'], { timeout: 180000 }); assert.equal(r.status, 0); }, now = join(import.meta.dirname, '..', 'DownloadMoreSSD.exe'), was = join(import.meta.dirname, '..', 'old.exe');
test('the weekly task mends after a power cut', async t => {
  make(2600); const day = new Date(Math.floor(Date.now() / 1000) * 1000 - 2 * 864e5); fill(root, 3, 20, i => 300_000 + i * 900_000); const first = print(root); for (const f in first) utimesSync(f, day, day); const want = Object.fromEntries(Object.entries(first).map(([k, v]) => [k, v.split(' ')[0]]));
  const bad = () => { const o = []; for (const f in want) try { if (createHash('sha256').update(readFileSync(f)).digest('hex') !== want[f]) o.push('different'); else if (statSync(f).mtimeMs !== +day) o.push('date'); } catch (e) { o.push(e.code); } return o; };
  spawnSync('reg', ['add', key + ' Keep', '/v', 'Programs', '/t', 'REG_MULTI_SZ', '/d', [0, 1, 2].map(i => join(root, 'Program ' + i)).join('\\0'), '/f']); spawnSync('reg', ['add', key + ' Keep', '/v', 'Last', '/d', String(BigInt(Date.now()) * 10000n + 621355968000000000n), '/f']);
  unplug(); let cuts = 0, broke = [], left = []; const end = Date.now() + 14 * 60000;
  while (Date.now() < end) { await plug(); const a = await run(root); await a.give('go ' + a.ids()); await a.until(s => s.phase === 'work' || s.phase === 'done'); await wait(chance(20, 900)); unplug(); await a.kill(); await plug(); cuts++; const n = bad(); broke.push(...n);
    if (n.length) { if (!noted()) note(); keep(was); const l = bad(); left.push(...l); if (!noted()) note(); }
    keep(now); assert.deepEqual(bad(), [], `cut ${cuts}: ${n}`); assert.ok(!noted(), 'the note is still there'); spawnSync('compact', ['/u', '/exe', '/i', '/q', '/s:' + root]); unplug(); }
  t.diagnostic(`${cuts} cuts, ${broke.length} files broke: ${[...new Set(broke)].map(k => k + ' ' + broke.filter(x => x === k).length)}. Left by the version before: ${left.length} (${[...new Set(left)]}). Left by this one: 0`); assert.ok(broke.length > 0, 'nothing broke, so this shows nothing');
});
