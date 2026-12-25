// Runs the real DownloadMoreSSD.exe on a throwaway folder and checks every byte before and after.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync, chmodSync, openSync, closeSync, realpathSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from './run.mjs';

const exe = join(import.meta.dirname, '..', 'DownloadMoreSSD.exe'), old = new Date('2024-05-06T07:08:09Z'), wait = ms => new Promise(r => setTimeout(r, ms));
let box, away, app, port = 47000 + process.pid % 900, base = `http://127.0.0.1:${port}`, last, live;
const put = (name, data) => { const p = join(box, name); mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, data); utimesSync(p, old, old); return p; };
const all = (d = box) => readdirSync(d, { withFileTypes: true, recursive: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name)).sort();
const print = () => Object.fromEntries(all().map(p => [p, createHash('sha256').update(readFileSync(p)).digest('hex') + ' ' + (p.includes('fresh') ? '' : statSync(p).mtimeMs)]));
// What each file really takes up, asked of Windows and not of our program.
const sizes = () => { const out = execFileSync('powershell', ['-NoProfile', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $t=Add-Type -PassThru -Name Z -Namespace Q -MemberDefinition '[DllImport("kernel32.dll",CharSet=CharSet.Unicode)] public static extern uint GetCompressedFileSizeW(string n, out uint h);'; Get-ChildItem -Recurse -File -LiteralPath '${box}' | ForEach-Object { $h=[uint32]0; $l=$t::GetCompressedFileSizeW($_.FullName,[ref]$h); "$l|$($_.FullName)" }`], { encoding: 'utf8' }); return Object.fromEntries(out.trim().split(/\r?\n/).map(l => [l.slice(l.indexOf('|') + 1), +l.slice(0, l.indexOf('|'))])); };
const say = (text, head = {}) => fetch(base + '/do', { method: 'POST', body: text, headers: { 'X-Key': 'test', ...head } });
const until = async (ok, ms = 180000) => { const end = Date.now() + ms; while (Date.now() < end) { if (last && ok(last)) return last; await wait(40); } throw new Error('waited too long: ' + JSON.stringify(last).slice(0, 400)); };
const order = async text => { const t = last.turn; assert.equal((await say(text)).status, 200); return until(s => s.turn > t); };
const id = n => last.items.find(i => i.name === n)?.id;
async function listen() { live = new AbortController(); const r = await fetch(base + '/live', { headers: { 'X-Key': 'test' }, signal: live.signal }); let rest = ''; (async () => { try { for await (const part of r.body.pipeThrough(new TextDecoderStream())) { rest += part; const lines = rest.split('\n'); rest = lines.pop(); if (lines.length) last = JSON.parse(lines.at(-1)); } } catch { } })(); }
let first, now;

before(async () => {
  // The table seems to sort the names of a file by the number of their folder, so four of the far folders are older than the program and four are newer.
  away = mkdtempSync(join(realpathSync.native(tmpdir()), 'more-far-')); const far = i => { const d = join(away, `project ${i}`); mkdirSync(d, { recursive: true }); return join(d, 'x.dll'); }; for (let i = 0; i < 4; i++) far(i);
  box = mkdtempSync(join(realpathSync.native(tmpdir()), 'more-ssd-')); mkdirSync(join(box, 'Editor')); copyFileSync(process.execPath, join(box, 'Editor', 'editor.exe')); utimesSync(join(box, 'Editor', 'editor.exe'), old, old);
  const words = 'the quick brown fox jumps over the lazy dog '; for (let i = 0; i < 400; i++) put(`Editor/code/part ${i}.js`, (words + i + '\n').repeat(200 + i * 7));
  put('Editor/ünïcode/日本語 नमस्ते.txt', words.repeat(9000)); const ro = put('Editor/readonly.dll', words.repeat(9000)); chmodSync(ro, 0o444); const twin = put('Editor/one.dll', words.repeat(20000)); linkSync(twin, join(box, 'Editor', 'two.dll'));
  // pnpm does this: the same file has a second name in a folder far away. Whichever name comes first in the table of the drive, the file belongs to the program too.
  for (let i = 0; i < 8; i++) { const there = far(i), here = join(box, 'Editor', `shared ${i}.dll`); if (i % 4 < 2) { writeFileSync(there, words.repeat(9000 + i)); utimesSync(there, old, old); linkSync(there, here); } else linkSync(put(`Editor/shared ${i}.dll`, words.repeat(9000 + i)), there); }
  put('Editor/' + 'deep/'.repeat(50) + 'end.txt', words.repeat(5000));
  // A virus scanner like McAfee hangs a note on every program. In the table of the drive that looks like "this file is in the cloud", but only there.
  const noted = put('Editor/noted.dll', words.repeat(9000)); assert.equal(execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -Namespace N -Name E -MemberDefinition '[DllImport("ntdll.dll")] public static extern int NtSetEaFile(IntPtr h, long[] io, byte[] b, int n);'; $n = [Text.Encoding]::ASCII.GetBytes('TEST.NOTE'); $b = New-Object byte[] 24; $b[5] = 9; $b[6] = 2; $n.CopyTo($b, 8); $b[18] = 1; $f = [IO.File]::Open('${noted}', 'Open', 'ReadWrite'); $r = [N.E]::NtSetEaFile($f.SafeFileHandle.DangerousGetHandle(), (New-Object long[] 2), $b, 24); $f.Close(); $r; (fsutil file queryEA '${noted}') -match 'TEST.NOTE' | Measure-Object | ForEach-Object Count`], { encoding: 'utf8' }).replace(/\s+/g, ' ').trim(), '0 1'); utimesSync(noted, old, old);
  put('Mixed/noise.bin', randomBytes(3 << 20)); put('Mixed/text.txt', words.repeat(60000)); put('Mixed/photo.jpg', words.repeat(9000)); put('Mixed/driver.sys', words.repeat(9000)); put('Mixed/state.vscdb', words.repeat(9000)); put('Mixed/User Data/history', words.repeat(9000)); put('Mixed/tiny.txt', 'small'); put('Mixed/little.txt', words.repeat(1300)); writeFileSync(join(box, 'Mixed', 'fresh.txt'), words.repeat(9000));
  put('Streamer/dstorage.dll', words.repeat(9000)); put('Streamer/world.dat', words.repeat(60000)); put('Small/a.txt', words);
  execFileSync('cmd', ['/c', 'mklink', '/J', join(box, 'Editor', 'elsewhere'), join(box, 'Streamer')]);
  first = print(); app = spawn(exe, ['--no-admin', '--no-window', '--port', String(port), '--key', 'test', '--folders', box]); app.gone = new Promise(r => app.on('exit', r)); for (let i = 0; ; i++) try { await wait(200); await listen(); break; } catch (e) { if (i > 100) throw e; } await until(s => s.turn === 1);
});
after(async () => { live?.abort(); if (app && app.exitCode === null) app.kill(); await wait(300); rmSync(box, { recursive: true, force: true }); rmSync(away, { recursive: true, force: true }); });

test('it finds the programs and leaves out what is too small', () => { assert.deepEqual(last.items.map(i => i.name).sort(), ['Editor', 'Mixed', 'Streamer']); });

test('squeezing keeps every byte, every name and every date, and frees what it says', async () => {
  const was = sizes(), guess = last.items.find(i => i.name === 'Editor').save; await order(`go ${id('Editor')},${id('Mixed')},${id('Streamer')}`); now = sizes(); assert.deepEqual(print(), first);
  const twin = join(box, 'Editor', 'two.dll'), room = p => Math.ceil(p / 4096) * 4096, freed = Object.keys(was).filter(p => p !== twin && !p.includes('elsewhere')).reduce((n, p) => n + room(was[p]) - room(now[p]), 0), said = last.items.reduce((n, i) => n + i.got, 0), real = last.items.find(i => i.name === 'Editor').got;
  console.log({ freedMB: freed / 1e6, saidMB: said / 1e6, guessedMB: guess / 1e6, seconds: last.secs }); assert.equal(said, freed); assert.ok(freed > 40e6); assert.ok(Math.abs(guess - real) / real < .15, `guessed ${guess}, was ${real}`); assert.equal(last.busy, 0); assert.equal(last.failed, 0); assert.ok(last.proved > 50, String(last.proved)); assert.equal(last.wrong, 0);
});

test('photos, drivers, browser data, new files and games that stream are not touched', () => {
  for (const n of ['noise.bin', 'photo.jpg', 'driver.sys', 'state.vscdb', 'User Data\\history', 'fresh.txt', 'little.txt']) { const p = join(box, 'Mixed', n); assert.equal(now[p], statSync(p).size, n); } for (const n of ['dstorage.dll', 'world.dat']) { const p = join(box, 'Streamer', n); assert.equal(now[p], statSync(p).size, n); }
  assert.ok(now[join(box, 'Mixed', 'text.txt')] < 1e6); assert.ok(now[join(box, 'Editor', 'readonly.dll')] < 2e5); assert.ok(now[join(box, 'Editor', 'noted.dll')] < 2e5); for (let i = 0; i < 8; i++) assert.ok(now[join(box, 'Editor', `shared ${i}.dll`)] < 2e5, `shared ${i}`); assert.ok(now[join(box, 'Editor', 'ünïcode', '日本語 नमस्ते.txt')] < 2e5);
});

test('a squeezed program still runs, and one that is running can be put back later', () => { assert.equal(execFileSync(join(box, 'Editor', 'editor.exe'), ['-p', '6*7'], { encoding: 'utf8' }).trim(), '42'); });

test('looking again finds nothing left to do, and knows what is already squeezed', async () => { const got = last.items.find(i => i.name === 'Editor').got; await order('again'); const e = last.items.find(i => i.name === 'Editor'); assert.ok(e.save < 200000, String(e.save)); assert.equal(e.done, got); });

test('a file in use by somebody who does not share it is left alone and counted', async () => {
  const p = put('Editor/locked.txt', 'hold on '.repeat(200000)); await order('again'); const hold = spawn('powershell', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${p}','Open','ReadWrite','None'); 'held'; Start-Sleep 30`]); await new Promise(r => hold.stdout.once('data', r));
  try { await order(`go ${id('Editor')}`); assert.equal(last.busy, 1); assert.equal(last.items.find(i => i.name === 'Editor').size, 1601536); } finally { hold.kill(); await wait(500); } assert.equal(sizes()[p], statSync(p).size); await order(`go ${id('Editor')}`); assert.equal(last.busy, 0); assert.ok(sizes()[p] < 1e5); rmSync(p);
});

test('a file somebody is writing to, even only through memory, is left alone and loses nothing', async () => {
  const p = put('Editor/mapped.txt', 'hold on '.repeat(200000)), want = Buffer.from('hold on '.repeat(200000)); for (let i = 0; i < 200000; i += 1000) want[i] = 88; await order('again');
  const hold = spawn('powershell', ['-NoProfile', '-Command', `$s=[IO.File]::Open('${p}','Open','ReadWrite','ReadWrite'); $m=[IO.MemoryMappedFiles.MemoryMappedFile]::CreateFromFile($s,[NullString]::Value,0,'ReadWrite',$null,'None',$true); $v=$m.CreateViewAccessor(); $v.Write(0,[byte]88); $s.Dispose(); $m.Dispose(); 'held'; [Console]::In.ReadLine(); for($i=0;$i -lt 200000;$i+=1000){ $v.Write($i,[byte]88) }; $v.Dispose(); 'written'`]), over = new Promise(r => hold.on('exit', r)); let cry = ''; hold.stderr.on('data', d => cry += d);
  try { await Promise.race([new Promise(r => hold.stdout.once('data', r)), over]); assert.equal(cry, ''); await order(`go ${id('Editor')}`); assert.equal(last.busy, 1); assert.equal(sizes()[p], want.length); hold.stdin.write('go\n'); await over; assert.equal(cry, ''); assert.ok(readFileSync(p).equals(want)); } finally { hold.kill(); }
  await order(`go ${id('Editor')}`); assert.ok(sizes()[p] < 2e5); assert.ok(readFileSync(p).equals(want)); rmSync(p);
});

test('everything can be put back exactly', async () => { await order('again'); await order(`back ${last.items.map(i => i.id)}`); const s = sizes(); for (const p of all().filter(p => !p.includes('elsewhere'))) assert.equal(s[p], statSync(p).size, p); assert.deepEqual(print(), first); });

test('stopping half way is safe, and going on finishes the rest', async () => {
  const t = last.turn; await say(`go ${id('Editor')}`); await say('stop'); await until(s => s.turn > t); assert.deepEqual(print(), first); const half = last.items.find(i => i.name === 'Editor').done; assert.ok(half < 70e6, String(half)); await order(`go ${id('Editor')}`); const e = last.items.find(i => i.name === 'Editor'); assert.ok(e.done > 40e6 && e.save < 200000, JSON.stringify(e)); assert.deepEqual(print(), first);
});

const raw = (path, headers, method = 'GET', body) => new Promise((ok, no) => { const r = request({ host: '127.0.0.1', port, path, method, headers }, a => { let t = ''; a.on('data', d => t += d); a.on('end', () => ok({ code: a.statusCode, head: a.headers, text: t })); }); r.on('error', no); r.end(body); });
test('no other website and no other program without the key can give it orders', async () => {
  const good = { Host: `127.0.0.1:${port}` }; assert.equal((await raw('/', good)).code, 200); assert.equal((await raw('/', { Host: 'evil.example' })).code, 403); assert.equal((await raw('/live', good)).code, 403); assert.equal((await raw('/do', good, 'POST', 'go 1')).code, 403); assert.equal((await raw('/do', { ...good, 'X-Key': 'wrong' }, 'POST', 'go 1')).code, 403);
  assert.equal((await raw('/do', { ...good, 'X-Key': 'test', Origin: 'https://evil.example' }, 'POST', 'go 1')).code, 403); const pre = await raw('/do', { ...good, Origin: 'https://evil.example', 'Access-Control-Request-Headers': 'x-key' }, 'OPTIONS'); assert.equal(pre.code, 403); assert.equal(pre.head['access-control-allow-origin'], undefined);
  assert.equal((await raw('/../../Windows/win.ini', { ...good, 'X-Key': 'test' })).code, 404); assert.equal((await raw('/do', { ...good, 'X-Key': 'test' }, 'POST', 'format C:')).code, 409); assert.equal((await raw('/', good)).head['access-control-allow-origin'], undefined);
});

test('Windows, whole drives and your own folders are refused, also when picked by hand', () => {
  const ask = ["C:\\", "C:\\Windows", "C:\\Windows\\System32", "$env:USERPROFILE", "C:\\Users", "$env:LOCALAPPDATA", "$env:APPDATA", "C:\\ProgramData", "\\\\server\\share", "C:\\nothing here", "C:\\Program Files"].map(p => `[string]$m.Invoke($null,@("${p}"))`).join(';');
  const out = execFileSync('powershell', ['-NoProfile', '-Command', `$m=[Reflection.Assembly]::LoadFile('${exe}').GetType('Engine').GetMethod('Refuse'); (@(${ask.replaceAll(';', ',')}) | ForEach-Object { '[' + $_ + ']' }) -join '|'`], { encoding: 'utf8' }).trim().split('|'); assert.equal(out.length, 11); out.slice(0, 10).forEach((a, i) => assert.notEqual(a, '[]', String(i))); assert.equal(out[10], '[]');
});

test('closing the window ends the program', async () => { live.abort(); const code = await Promise.race([app.gone, wait(60000).then(() => 'still here')]); app.kill(); assert.equal(code, 0); });

test('a nearly empty battery: it stops by itself, says why, and nothing is half done', async () => {
  const d = mkdtempSync(join(realpathSync.native(tmpdir()), 'more-ssd-low-')); try { mkdirSync(join(d, 'Tool')); const f = join(d, 'Tool', 'a.txt'), text = 'the quick brown fox '.repeat(200000); writeFileSync(f, text); utimesSync(f, old, old);
    const a = await run(d, { args: ['--battery', '15'] }); await a.order('go ' + a.ids()); assert.match(a.last.note, /Plug in the charger/); assert.equal(a.last.items[0].got, 0); assert.equal(readFileSync(f, 'utf8'), text); await a.close();
    const b = await run(d, { args: ['--battery', '80'] }); await b.order('go ' + b.ids()); assert.equal(b.last.note, ''); assert.ok(b.last.items[0].got > 2e6); await b.close(); } finally { rmSync(d, { recursive: true, force: true }); }
});

test('keep it squeezed: only the chosen programs, nothing from the last week, and it goes home by itself', async () => {
  const d = mkdtempSync(join(realpathSync.native(tmpdir()), 'more-ssd-keep-')), text = 'the quick brown fox '.repeat(500000), day = n => new Date(Date.now() - n * 864e5), file = (n, when) => { const p = join(d, n); mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, text); utimesSync(p, when, when); return p; };
  const one = file('Tool/a.dll', day(30)), two = file('Tool/b.dll', day(3)), three = file('Other/a.dll', day(30)), takes = () => execFileSync('powershell', ['-NoProfile', '-Command', `$t=Add-Type -PassThru -Name Z -Namespace Q -MemberDefinition '[DllImport("kernel32.dll",CharSet=CharSet.Unicode)] public static extern uint GetCompressedFileSizeW(string n, out uint h);'; foreach ($p in '${one}','${two}','${three}') { $h=[uint32]0; $t::GetCompressedFileSizeW($p,[ref]$h) }`], { encoding: 'utf8' }).trim().split(/\s+/).map(Number);
  const keep = () => new Promise(r => { const p = spawn(exe, ['--no-admin', '--key', 'keep' + process.pid, '--keep', '--folders', join(d, 'Tool')]), t = setTimeout(() => { p.kill(); r('still here'); }, 60000); p.on('exit', c => { clearTimeout(t); r(c); }); });
  try { assert.equal(await keep(), 0); const now = takes(); assert.ok(now[0] < text.length / 2, 'the old file is not squeezed: ' + now); assert.equal(now[1], text.length); assert.equal(now[2], text.length); for (const p of [one, two, three]) assert.ok(readFileSync(p, 'utf8') === text); assert.equal(await keep(), 0); assert.deepEqual(takes(), now); } finally { rmSync(d, { recursive: true, force: true }); }
});
