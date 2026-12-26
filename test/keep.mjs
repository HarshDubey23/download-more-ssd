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

const first = put(mine, 'first.dll'); put(other, 'first.dll');
let a = await open(); assert.equal(a.last.keep, null, 'nothing is squeezed, so there is nothing to keep'); await a.order('go ' + item(a, 'Keep Test').id); assert.ok(small(first)); assert.equal(a.last.keep, false, 'it has to be off until somebody turns it on'); assert.ok(!existsSync(home));
await a.order('keep on'); assert.equal(a.last.keep, true, a.last.note); assert.match(a.last.note, /Task Scheduler/); await a.close();
assert.deepEqual(readFileSync(copy), readFileSync(exe)); assert.equal(reg('Programs'), mine, 'only what was squeezed');
assert.equal(ps(`(Get-ScheduledTask 'Download More SSD').Principal.UserId`), 'SYSTEM'); console.log('on: the copy, the list and the task are there.');

// An update: one file is replaced and one is new, in both programs. One more was written today, and stays as it is until it is a week old.
const files = d => [put(d, 'first.dll'), put(d, 'second.dll')], here = files(mine), there = files(other), today = put(mine, 'today.dll', new Date());
await task(); assert.ok(here.every(p => !small(p)), 'it ran again although a week has not passed');
execFileSync('reg', ['add', key, '/v', 'Last', '/d', '1', '/f']); console.log('squeezed again in', await task(), 'ms');
assert.ok(here.every(small), 'what the update brought is not squeezed'); here.forEach((p, i) => whole(p, ['first.dll', 'second.dll'][i])); assert.ok(there.every(p => !small(p)), 'it squeezed a program that nobody chose'); assert.ok(!small(today), 'it touched a file from today'); assert.ok(Number(reg('Got')) > 1e7); assert.ok(Number(reg('Last')) > 1); assert.equal(reg('Week'), reg('Got'));
// A week in which no update came: the last time won nothing, and the total stays.
const total = reg('Got'); execFileSync('reg', ['add', key, '/v', 'Last', '/d', '1', '/f']); await task(); assert.equal(reg('Week'), '0'); assert.equal(reg('Got'), total);

// An ordinary program, without administrator rights, tries to get its hands on what Windows runs.
const dir = mkdtempSync(join(tmpdir(), 'keep-')), out = join(dir, 'out.txt'), cmd = join(dir, 'try.cmd');
writeFileSync(cmd, ['@echo off', `whoami /groups | find "S-1-5-32-544" > "${out}"`, `copy /y "%~f0" "${copy}" && echo COPY >> "${out}"`, `ren "${copy}" x.exe && echo REN >> "${out}"`, `copy /y "%~f0" "${join(home, 'version.dll')}" && echo DLL >> "${out}"`, `ren "${home}" x && echo FOLDER >> "${out}"`, `reg add "${key}" /v Programs /t REG_MULTI_SZ /d C:\\ /f && echo LIST >> "${out}"`, 'schtasks /run /tn "Download More SSD" && echo RUN >> "' + out + '"', 'schtasks /change /tn "Download More SSD" /tr cmd.exe /ru "" && echo CHANGE >> "' + out + '"', 'schtasks /delete /f /tn "Download More SSD" && echo DELETE >> "' + out + '"', `echo end >> "${out}"`].join('\r\n'));
const r = spawnSync('runas', ['/trustlevel:0x20000', `cmd /c "${cmd}"`], { encoding: 'utf8', windowsVerbatimArguments: false }); let said = ''; for (let i = 0; i < 60 && !/end/.test(said); i++) { await wait(500); if (existsSync(out)) said = readFileSync(out, 'utf8'); }
console.log('the ordinary program:', said.replace(/\s+/g, ' ') || r.stdout + r.stderr); assert.match(said, /deny only/, 'it did have administrator rights, so this shows nothing'); assert.match(said, /end/); assert.doesNotMatch(said, /COPY|REN|DLL|FOLDER|LIST|RUN|CHANGE|DELETE/);
const rights = where => ps(`$bad = 'S-1-5-18','S-1-5-32-544','S-1-3-0','S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464'; foreach ($p in ${where.map(w => `'${w}'`)}) { foreach ($x in (Get-Acl $p).GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) { $s = $x.IdentityReference.Value; $m = if ($x.RegistryRights) { [int64]$x.RegistryRights -band 0x500D0026 } else { [int64]$x.FileSystemRights -band 0x500D0156 }; if ($x.AccessControlType -eq 'Allow' -and $bad -notcontains $s -and $m) { "$p $s $m" } } }`);
execFileSync('icacls', [dir, '/grant', '*S-1-5-32-545:(M)']); assert.match(rights([dir]), /S-1-5-32-545/, 'this check has to see it when others may write'); assert.equal(rights([home, copy, 'HKLM:\\SOFTWARE\\DownloadMoreSSD Keep']), '', 'others may write there');

// The copy is gone, say by a cleaner: opening the program brings it back. What is put back is not squeezed again, and off leaves nothing behind.
rmSync(copy); a = await open(); assert.ok(existsSync(copy), a.last.note); assert.equal(a.last.keep, true); assert.ok(a.last.kept > 1e7); assert.equal(a.last.week, 0); await a.order('back ' + item(a, 'Keep Test').id); assert.ok(!small(here[0])); assert.doesNotMatch(reg('Programs') ?? '', /Keep Test/); assert.equal(a.last.keep, true);
await a.order('keep off'); assert.equal(a.last.keep, null, a.last.note); await a.close(); assert.ok(!existsSync(home)); assert.notEqual(spawnSync('reg', ['query', key]).status, 0); assert.notEqual(spawnSync('schtasks', ['/query', '/tn', 'Download More SSD']).status, 0); console.log('off: nothing is left'); for (const d of [mine, other]) rmSync(d, { recursive: true });
