// Turns "Keep it squeezed" on for real: the copy in Program Files, the task that Windows runs, an update, an ordinary program that tries to get at it, and off again.
// It changes the computer, so it is meant for the throwaway Windows machines of GitHub Actions only.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exe, run, wait } from './run.mjs';

if (!process.env.GITHUB_ACTIONS) throw new Error('This is for GitHub Actions only.');
const shelf = 'C:\\Program Files', home = join(shelf, 'Download More SSD'), copy = join(home, 'DownloadMoreSSD.exe'), key = 'HKLM\\SOFTWARE\\DownloadMoreSSD Keep', mine = join(shelf, 'Keep Test'), other = join(shelf, 'Keep Other'), old = new Date('2024-05-06T07:08:09Z'), words = 'the quick brown fox jumps over the lazy dog '.repeat(250000);
// PowerShell 7 started this and tells the older one where its own modules are, which that one cannot load.
const { PSModulePath, ...env } = process.env, ps = c => execFileSync('powershell', ['-NoProfile', '-Command', "$ErrorActionPreference = 'Stop'; " + c], { encoding: 'utf8', env }).trim(), reg = n => { const r = spawnSync('reg', ['query', key, '/v', n], { encoding: 'utf8' }); return r.status ? null : r.stdout.trim().split(/ {4}/).at(-1); };
const put = (d, n, date = old) => { const p = join(d, n); mkdirSync(d, { recursive: true }); writeFileSync(p, n + words); utimesSync(p, date, date); return p; }, whole = (p, n) => assert.ok(readFileSync(p, 'utf8') === n + words, p + ' is different');
const takes = p => Number(ps(`$t=Add-Type -PassThru -Name Z -Namespace Q -MemberDefinition '[DllImport("kernel32.dll",CharSet=CharSet.Unicode)] public static extern uint GetCompressedFileSizeW(string n, out uint h);'; $h=[uint32]0; $t::GetCompressedFileSizeW('${p}',[ref]$h)`)), small = p => takes(p) < 6e6;
const task = async () => { const at = Date.now(); execFileSync('schtasks', ['/run', '/tn', 'Download More SSD']); await wait(1500); while (ps(`(Get-ScheduledTask 'Download More SSD').State`) === 'Running') { assert.ok(Date.now() - at < 300000, 'the task does not end'); await wait(1000); } const r = ps(`(Get-ScheduledTaskInfo 'Download More SSD').LastTaskResult`); assert.equal(r, '0', 'the task ended with ' + r); return Date.now() - at; };
const open = () => run(null, { ms: 600000 }), item = (a, n) => a.last.items.find(i => i.name === n);


// The task is ended half way, as when the computer is switched off. The next start has to go on, although a week has not passed.
const cutKey = 'HKLM\\SOFTWARE\\DownloadMoreSSD', cut = () => spawnSync('reg', ['query', cutKey, '/v', 'Working'], { encoding: 'utf8' }).status === 0, names = Array.from({ length: 60 }, (_, i) => `part ${i}.dll`), fill = () => names.map(n => put(mine, n));
const files = fill(); let a = await open(); await a.order('go ' + item(a, 'Keep Test').id, 600000); await a.order('keep on'); assert.equal(a.last.keep, true, a.last.note); await a.close(); assert.ok(!cut());
fill(); execFileSync('reg', ['add', key, '/v', 'Last', '/d', '1', '/f']); execFileSync('schtasks', ['/run', '/tn', 'Download More SSD']); let at = Date.now(); while (!cut()) { assert.ok(Date.now() - at < 120000, 'it never started to squeeze'); await wait(50); }
// Somebody opens the program while the task is at work.
const { spawn } = await import('node:child_process'), second = spawn(exe, ['--no-window', '--port', '48999']); let title = ''; for (let i = 0; i < 20 && !title; i++) { await wait(250); title = ps(`(Get-Process -Id ${second.pid} -ErrorAction SilentlyContinue).MainWindowTitle`); } console.log('opened meanwhile:', JSON.stringify(title), 'task still at work:', cut()); second.kill();
execFileSync('schtasks', ['/end', '/tn', 'Download More SSD']); await wait(1500); const done = files.filter(small).length; console.log('ended half way:', done, 'of', files.length, 'are squeezed, noted as cut off:', cut()); assert.ok(cut(), 'it was not cut off, so this shows nothing'); names.forEach((n, i) => whole(files[i], n));
execFileSync('reg', ['add', key, '/v', 'Last', '/d', String(BigInt(Date.now()) * 10000n + 621355968000000000n), '/f']); console.log('went on in', await task(), 'ms'); assert.ok(!cut()); assert.ok(files.every(small), 'not everything is squeezed'); names.forEach((n, i) => whole(files[i], n));
a = await open(); assert.equal(a.last.broken, 0); assert.equal(a.last.mended, 0, a.last.note); await a.order('keep off'); await a.close(); console.log('all', files.length, 'files are the same, and nothing is broken');
