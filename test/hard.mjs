// The things that go wrong in real life: the program is killed half way, the drive is full, the drive disappears.
// npm run hard. The last two make a small virtual drive, so they need an administrator and are skipped without one.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, existsSync, linkSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, rmSync, statfsSync, statSync, utimesSync, writeFileSync, writeSync } from 'node:fs';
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

test('the drive is pulled out half way, like a power cut: the next look mends what broke, and every file is whole', { skip: !admin && 'needs an administrator' }, async t => {
  make(2600); fill(join(T, 'Programs'), 3, 20, i => 300_000 + i * 900_000); const first = print(join(T, 'Programs')); unplug(); let middle = 0, broke = 0, mended = 0; const cuts = Math.max(9, rounds), torn = () => { let n = 0; for (const f in first) try { readFileSync(f); } catch { n++; } return n; };
  // One in three with Windows' own command, one in three while putting everything back.
  for (let i = 0; i < cuts; i++) {
    await plug(); const how = ['go', 'compact', 'back'][i % 3], a = how === 'compact' ? null : await run(join(T, 'Programs')); let over = false;
    if (a) { await a.give(how + ' ' + a.ids()); await a.until(s => s.phase === (how === 'back' ? 'back' : 'work') || s.phase === 'done'); await wait(chance(20, 600)); over = a.last.phase === 'done'; } else { const c = spawn('compact', ['/c', '/exe:xpress8k', '/i', '/q', '/s:' + join(T, 'Programs')], { stdio: 'ignore' }); c.on('exit', () => over = true); await wait(chance(100, 900)); }
    if (!over) middle++; unplug(); await a?.kill(); await plug(); const check = spawnSync('chkdsk', [letter + ':'], { encoding: 'utf8' }); assert.equal(check.status, 0, check.stdout?.slice(-600));
    const n = torn(); const b = await run(join(T, 'Programs')); broke += n; mended += b.last.mended; assert.equal(b.last.broken, 0); assert.equal(b.last.mended, n, `cut ${i}, ${how}: ${n} broken files`); if (n) assert.match(b.last.note, /whole again/); await b.close();
    // Cut off while putting back, Windows sometimes leaves a file with today's date. Its contents have to be the same all the same.
    const now = print(join(T, 'Programs')), plain = o => how === 'back' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.split(' ')[0]])) : o; assert.deepEqual(plain(now), plain(first), `cut ${i}, ${how}`); for (const f in now) if (now[f] !== first[f]) utimesSync(f, old, old); assert.deepEqual(readdirSync(join(T, 'Programs'), { recursive: true }).filter(f => /mending/.test(f)), []); if (how === 'compact') spawnSync('compact', ['/u', '/exe', '/i', '/q', '/s:' + join(T, 'Programs')]); unplug(); }
  t.diagnostic(`${middle} of ${cuts} cuts came half way, ${broke} files broke, ${mended} mended`); assert.ok(middle > 0); report.push(`Drive pulled out ${cuts} times, ${middle} of them half way: ${broke} files could not be read any more, ${mended} of them mended by the next look, 0 lost. Windows' own disk check found nothing`);
});

test('looking while another tool squeezes the same files leaves them alone', { skip: !admin && 'needs an administrator' }, async t => {
  make(2600); fill(join(T, 'Programs'), 3, 20, i => 300_000 + i * 900_000); const first = print(join(T, 'Programs')); let looks = 0;
  for (let i = 0; i < 3; i++) { let over = false; const c = spawn('compact', ['/c', '/exe:xpress8k', '/i', '/q', '/s:' + join(T, 'Programs')], { stdio: 'ignore' }); c.on('exit', () => over = true); while (!over) { const a = await run(join(T, 'Programs')); if (!over) looks++; assert.equal(a.last.mended + a.last.broken, 0); await a.close(); } assert.deepEqual(print(join(T, 'Programs')), first); spawnSync('compact', ['/u', '/exe', '/i', '/q', '/s:' + join(T, 'Programs')]); }
  t.diagnostic(`${looks} looks in the middle of it`); assert.ok(looks > 0); unplug(); rmSync(vhd);
});

// What Windows itself says is in a folder: names, and how many bytes the files hold.
const ask = d => new Map(readdirSync(d, { withFileTypes: true }).filter(e => !e.isSymbolicLink()).map(e => [e.name, e.isDirectory() ? 'folder' : statSync(join(d, e.name)).size]));
test('the map of a drive is right: read from the table of the drive, and compared with what Windows says', { skip: !admin && 'needs an administrator' }, async t => {
  make(2600); const root = join(T, 'Programs'); fill(root, 2, 12, i => 300_000 + i * 900_000); execFileSync('compact', ['/c', '/exe:xpress8k', '/i', '/q', '/s:' + join(root, 'Program 1')]);
  // Things that are easy to get wrong: tiny files, empty ones, odd names, two names for one file, hidden second contents, holes, NTFS's own compression, and a table in many pieces.
  const odd = join(T, 'Odd'); mkdirSync(join(odd, 'a'.repeat(200), 'नमस्ते 🎉'), { recursive: true }); writeFileSync(join(odd, 'empty'), ''); writeFileSync(join(odd, 'tiny.txt'), 'hi'); writeFileSync(join(odd, 'a'.repeat(200), 'नमस्ते 🎉', 'डेटा.bin'), randomBytes(300_000)); writeFileSync(join(odd, 'one.bin'), randomBytes(5_000_000)); linkSync(join(odd, 'one.bin'), join(odd, 'two.bin')); writeFileSync(join(odd, 'with.txt'), 'x'.repeat(9000)); writeFileSync(join(odd, 'with.txt') + ':hidden', randomBytes(3_000_000));
  writeFileSync(join(odd, 'holes.bin'), ''); execFileSync('fsutil', ['sparse', 'setflag', join(odd, 'holes.bin')]); { const h = openSync(join(odd, 'holes.bin'), 'r+'); writeSync(h, randomBytes(65536), 0, 65536, 400_000_000); closeSync(h); } writeFileSync(join(odd, 'old.txt'), 'all the same '.repeat(400_000)); execFileSync('compact', ['/c', '/q', join(odd, 'old.txt')]);
  const many = join(T, 'Many'); for (let d = 0; d < 60; d++) { mkdirSync(join(many, 'd' + d), { recursive: true }); for (let i = 0; i < 400; i++) writeFileSync(join(many, 'd' + d, `file ${i}.txt`), 'x'.repeat(i * 7)); if (d % 6 === 0) writeFileSync(join(T, 'gap' + d), randomBytes(4_000_000)); } for (let d = 0; d < 60; d += 7) rmSync(join(many, 'd' + d), { recursive: true });
  utimesSync(join(root, 'Program 0', '3.dll'), old, old); unplug(); await plug(); // so that everything is on the drive
  const b = await run(null, { ms: 120000 }), see = async (...x) => (await b.see(...[x[0] ?? -1, x[1] ?? 0, x[2] ?? ''], letter + ':')), top = await see(); assert.equal(top.at.whole, true, 'it reads the table'); const by = (j, name) => j.at.items.find(i => i.name === name); let folders = 0, count = 0;
  const same = async (id, path) => { const j = await see(id), real = ask(path); folders++; count += real.size; assert.equal(j.at.items.length + j.at.others, [...real.keys()].filter(n => n !== 'two.bin').length, path); for (const i of j.at.items) if (real.has(i.name)) { assert.equal(real.get(i.name) === 'folder', i.folder, i.name); if (i.folder) await same(i.id, join(path, i.name)); } else assert.fail(`${path}: ${i.name} is not there`); };
  for (const n of ['Programs', 'Odd', 'Many']) await same(by(top, n).id, join(T, n));
  const o = await see(by(top, 'Odd').id), takes = n => by(o, n)?.room ?? 0; assert.equal(takes('one.bin'), 5_001_216); assert.equal(by(o, 'two.bin'), undefined, 'one file with two names counts once'); assert.ok(takes('with.txt') >= 3_000_000, 'hidden contents count'); assert.ok(takes('holes.bin') < 200_000, 'holes do not count'); assert.ok(takes('old.txt') < 1_000_000);
  const p = await see(by(top, 'Programs').id), [p0, p1] = ['Program 0', 'Program 1'].map(n => by(p, n)); assert.ok(p1.room < p0.room * .8, 'squeezed files count as what they take');
  const s = statfsSync(T), used = (s.blocks - s.bfree) * s.bsize; t.diagnostic(`${folders} folders, ${count} entries the same; the map adds up to ${(top.at.room / 1e6).toFixed(1)} MB, the drive says ${(used / 1e6).toFixed(1)} MB`); assert.ok(Math.abs(top.at.room - used) < 3e6);
  const hit = await see(-1, 0, 'डेटा'); assert.equal(hit.at.best[0].name, 'डेटा.bin'); assert.equal(hit.at.hits, 1); assert.ok((await see(-1, 7)).at.hot > 100e6); await b.close(); unplug(); rmSync(vhd); report.push(`Map of a drive: ${folders} folders and ${count} entries the same as Windows says, ${(top.at.room / 1e6).toFixed(1)} of ${(used / 1e6).toFixed(1)} MB accounted for`);
});

test('the map of the whole system drive: how fast, how complete, and right in folders picked at random', { skip: !process.env.GITHUB_ACTIONS && 'only on GitHub' }, async t => {
  const t0 = Date.now(), a = await run(null, { ms: 600000 }), look = a.last.secs, t1 = Date.now(), top = await a.see(); const s = statfsSync('C:/'), used = (s.blocks - s.bfree) * s.bsize; assert.equal(top.at.whole, true); let ok = 0, off = 0; const wrong = [];
  for (let k = 0; k < 150; k++) { let j = top; for (;;) { const f = j.at.items.filter(i => i.folder); if (!f.length || Math.random() < .12 && j !== top) break; j = await a.see(f[Math.random() * f.length | 0].id); } let real; try { real = ask(j.at.path); } catch { continue; } for (const i of j.at.items) if (real.get(i.name) === undefined || (real.get(i.name) === 'folder') !== i.folder) { off++; wrong.push(j.at.path + ' > ' + i.name); } else ok++; }
  const q0 = Date.now(); const dll = await a.see(-1, 0, '.dll'), q1 = Date.now(); t.diagnostic(`${top.at.files} files; looked in ${look} s, first map after ${t1 - t0} ms, ".dll" found ${dll.at.hits} in ${q1 - q0} ms; ${(top.at.room / 1e9).toFixed(2)} of ${(used / 1e9).toFixed(2)} GB; ${ok} right, ${off} off: ${wrong.slice(0, 5).join(' | ')}`); assert.ok(Math.abs(top.at.room / used - 1) < .02); assert.ok(off <= ok * .01); await a.close(); report.push(`Whole system drive: ${top.at.files.toLocaleString('en')} files, looked at in ${look} s, ${(top.at.room / used * 100).toFixed(1)}% of the used space accounted for`);
});
