// Starts the real program without its window and talks to it the way the page does.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
export const exe = join(import.meta.dirname, '..', 'DownloadMoreSSD.exe'), wait = ms => new Promise(r => setTimeout(r, ms));
let next = 48000 + process.pid % 900;
export async function run(folders, { ms = 60000, args = [] } = {}) {
  const port = next++, base = `http://127.0.0.1:${port}`, head = { 'X-Key': 'test' }, me = { last: null, lowest: Infinity }, live = new AbortController();
  const app = spawn(exe, ['--no-admin', '--no-window', '--port', String(port), '--key', 'test', ...(folders ? ['--folders', folders] : []), ...args]), gone = new Promise(r => app.on('exit', r)); let said = ''; app.stderr.on('data', d => said += d); const why = e => new Error(`${e.cause?.message ?? e.message}; the program ${app.exitCode === null && app.signalCode === null ? 'is still running' : 'ended with ' + (app.exitCode ?? app.signalCode)} ${said}`);
  let r; for (let i = 0; !r; i++) { await wait(150); r = await fetch(base + '/live', { headers: head, signal: live.signal }).catch(e => { if (i > 60 || app.exitCode !== null) throw why(e); }); }
  (async () => { let rest = ''; try { for await (const part of r.body.pipeThrough(new TextDecoderStream())) { rest += part; const lines = rest.split('\n'); rest = lines.pop(); for (const l of lines) { me.last = JSON.parse(l); me.lowest = Math.min(me.lowest, me.last.free); } } } catch { } })();
  me.until = async (ok, limit = ms) => { const end = Date.now() + limit; while (Date.now() < end) { if (me.last && ok(me.last)) return me.last; await wait(20); } throw new Error('waited too long: ' + JSON.stringify(me.last)?.slice(0, 300)); };
  me.give = async text => { const a = await fetch(base + '/do', { method: 'POST', body: text, headers: head }).catch(e => { throw why(e); }); if (a.status !== 200) throw new Error(text + ': ' + a.status); };
  me.order = async (text, limit) => { const t = me.last.turn; await me.give(text); return me.until(s => s.turn > t, limit); };
  // The map: a folder by its line, how many days, a word to look for. It answers "wait" until it is ready.
  me.see = async (at = -1, days = 0, text = '', drive = 'C:') => { for (;;) { const r = await fetch(base + '/see', { method: 'POST', headers: head, body: [drive, at, days, text].join('\n') }); if (r.status !== 200) throw new Error('see: ' + r.status); const j = await r.json(); if (j.wait === undefined) return j; await wait(100); } };
  me.base = base; me.ids = () => me.last.items.map(i => i.id).join(); me.kill = async () => { app.kill('SIGKILL'); await gone; live.abort(); }; me.close = async () => { live.abort(); await Promise.race([gone, wait(20000)]); app.kill(); };
  await me.until(s => s.turn >= 1); return me;
}
