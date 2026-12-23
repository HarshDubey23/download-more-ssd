// The page, clicked through in Edge: as the website (made-up laptop) and with the real program behind it, on a throwaway folder.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const page0 = pathToFileURL(join(import.meta.dirname, '../index.html')).href, exe = join(import.meta.dirname, '../DownloadMoreSSD.exe'); let edge;
before(async () => edge = await chromium.launch({ channel: 'msedge' })); after(() => edge.close());
const open = async (url, { w = 1280, h = 800, on = edge, ...more } = {}) => { const page = await (await on.newContext({ viewport: { width: w, height: h }, ...more })).newPage(); page.bad = []; page.asked = []; page.on('console', m => m.type() === 'error' && page.bad.push(m.text())); page.on('pageerror', e => page.bad.push(e.message)); page.on('request', r => page.asked.push(r.url())); await page.goto(url); await phase(page, 'ready'); return page; };
const phase = (page, p) => page.waitForFunction(p => globalThis.more?.state()?.phase === p, p, { timeout: 60000 }), say = page => page.textContent('#say').then(t => t.replace(/\u00a0/g, ' ')), go = page => page.textContent('#go').then(t => t.trim().replace(/\u00a0/g, ' '));

test('the website: the promised number is the number you get, and it can be put back', async () => {
  const page = await open(page0), want = (await go(page)).replace('Download ', ''); assert.match(want, /^\d+\.\d GB$/); await page.click('#go'); await phase(page, 'work'); assert.equal(await go(page), 'Stop'); await phase(page, 'done');
  assert.equal(await say(page), `You just downloaded ${want} of SSD`); assert.match(await page.textContent('#sub'), /Files deleted: 0/); await page.waitForFunction(() => more.view().chips().some(c => c.k < .95) && more.view().rest(), null, { timeout: 10000 }); await page.click('#back'); await page.waitForFunction(() => more.state().phase === 'done' && more.state().items.every(i => !i.done), null, { timeout: 60000 }); assert.equal(await say(page), 'Everything is back as it was'); assert.equal(await go(page), 'Download ' + want);
  assert.deepEqual(page.bad, []); assert.ok(page.asked.every(u => /^(file|data|blob):/.test(u)), page.asked.find(u => !/^(file|data|blob):/.test(u))); await page.context().close();
});

test('nobody has to wait: pressed while it is still looking, it starts by itself', async () => {
  const page = await (await edge.newContext()).newPage(); await page.goto(page0); await page.waitForFunction(() => globalThis.more?.state()?.phase === 'look'); await page.click('#go'); assert.equal(await go(page), 'Starts by itself'); await phase(page, 'work'); assert.match(await page.textContent('#sub'), /You can stop at any time/); await page.click('#go'); await phase(page, 'done'); assert.match(await say(page), /You just downloaded/); await page.context().close();
});

test('the list: works with the keyboard, and what is unticked is left alone', async () => {
  const page = await open(page0), was = parseFloat((await go(page)).slice(9)); await page.focus('#choose'); await page.keyboard.press('Enter'); await page.waitForSelector('#pick[open]'); await page.focus('#list input'); await page.keyboard.press('Space'); await page.keyboard.press('Escape'); await page.waitForSelector('#pick', { state: 'hidden' }); assert.equal(await page.evaluate(() => document.activeElement.id), 'choose');
  assert.ok(parseFloat((await go(page)).slice(9)) < was - 5); await page.click('#go'); await phase(page, 'done'); const s = await page.evaluate(() => more.state().items.filter(i => more.off.has(i.id)).map(i => i.done)); assert.deepEqual(s, [0]); await page.context().close();
});

test('it fits: small windows, phones, big screens, less motion', async () => {
  await Promise.all([[360, 640], [390, 844], [768, 1024], [1024, 600], [1920, 1080]].map(async ([w, h]) => { const page = await open(page0, { w, h, reducedMotion: w === 768 ? 'reduce' : 'no-preference' }), r = await page.evaluate(() => { const b = document.getElementById('go').getBoundingClientRect(), t = document.querySelector('h1').getBoundingClientRect(), c = document.getElementById('board').getBoundingClientRect(); return { wide: document.documentElement.scrollWidth, right: b.right, bottom: b.bottom, title: t.right, board: c.height }; }); assert.ok(r.wide <= w && r.right <= w && r.bottom <= h && r.title <= w + 1 && r.board > 150, `${w}x${h} ${JSON.stringify(r)}`); assert.deepEqual(page.bad, []); await page.context().close(); }));
});

test('a computer that cannot draw 3D can still do everything', async () => {
  const plain = await chromium.launch({ channel: 'msedge', args: ['--disable-3d-apis'] }); try { const page = await open(page0, { on: plain }); assert.equal(await page.isVisible('#board'), false); await page.click('#go'); await phase(page, 'done'); assert.match(await say(page), /You just downloaded/); await page.click('#save'); await page.waitForSelector('#note:not([hidden])'); } finally { await plain.close(); }
});

test('the real program: squeezes, saves a picture without names, puts back, and says so when it is closed', async () => {
  const root = mkdtempSync(join(tmpdir(), 'more-ssd-page-')), key = 'k'.repeat(24), names = ['Alpha & "Co', "it's <b>".replace(/[<>"]/g, '_'), 'नमस्ते'].map(n => n.replace(/"/g, "'")), sums = () => readdirSync(root).flatMap(d => readdirSync(join(root, d)).map(f => [d, f, statSync(join(root, d, f)).mtimeMs, createHash('sha256').update(readFileSync(join(root, d, f))).digest('hex')].join()));
  names.forEach((n, i) => { mkdirSync(join(root, n)); for (let k = 0; k < 6; k++) { const f = join(root, n, k + '.dll'); writeFileSync(f, readFileSync(process.execPath).subarray(k * 9e6, k * 9e6 + 8e6 - i * 2e6)); utimesSync(f, 1.7e9, 1.7e9); } }); const first = sums(), port = 47000 + process.pid % 900, app = spawn(exe, ['--no-admin', '--no-window', '--port', port, '--key', key, '--folders', root]);
  try {
    for (let i = 0; i < 100 && !await fetch(`http://127.0.0.1:${port}/`).then(() => 1, () => 0); i++) await new Promise(r => setTimeout(r, 200)); const page = await open(`http://127.0.0.1:${port}/#${key}`, { acceptDownloads: true }); assert.deepEqual((await page.evaluate(() => more.state().items.map(i => i.name))).sort(), [...names].sort()); await page.click('#choose'); await page.click('#list li:last-child label'); await page.click('#shut'); const off = await page.evaluate(() => [...more.off]);
    await page.evaluate(() => { globalThis.told = []; const far = document.getElementById('far'); new MutationObserver(() => far.hidden || told.push(far.textContent)).observe(far, { childList: true, subtree: true, characterData: true, attributes: true }); }); await page.click('#go'); await phase(page, 'done'); const told = await page.evaluate(() => globalThis.told); assert.ok(told.length && told.every(t => /^To go: .*(time|minute)/.test(t)), 'always says how much is left: ' + told.join(' | ')); const s = await page.evaluate(() => more.state().items); assert.ok(s.filter(i => !off.includes(i.id)).every(i => i.done > 4e6)); assert.equal(s.find(i => off.includes(i.id)).done, 0); assert.match(await say(page), /^You just downloaded \d+(\.\d)? (GB|MB) of SSD$/); assert.match(await page.textContent('#sub'), /Files deleted: 0\. 12 files read in full before and after: all the same\./); assert.deepEqual(sums(), first);
    const one = parseFloat((await say(page)).slice(20)); await page.click('#choose'); await page.click('#list li:has(input:not(:checked):not(:disabled)) label'); await page.click('#shut'); assert.match(await go(page), /^Download \d+(\.\d)? MB more$/); await page.click('#go'); await page.waitForFunction(() => more.state().phase === 'done' && more.state().items.every(i => i.done), null, { timeout: 60000 }); const all = await page.evaluate(() => more.state().items.reduce((n, i) => n + i.done, 0) / 1e6), both = parseFloat((await say(page)).slice(20)); assert.ok(both > one && Math.abs(both - all) < 2, `${one} then ${both}, really ${all}`); assert.deepEqual(sums(), first);
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#go')]), png = readFileSync(await file.path()); assert.equal(file.suggestedFilename(), 'download-more-ssd.png'); assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]); if (process.env.KEEP) writeFileSync(process.env.KEEP, png);
    await page.click('#back'); await page.waitForFunction(() => more.state().phase === 'done' && more.state().items.every(i => !i.done), null, { timeout: 60000 }); assert.deepEqual(sums(), first); assert.deepEqual(page.bad, []); assert.ok(page.asked.every(u => u.startsWith(`http://127.0.0.1:${port}/`) || /^(data|blob):/.test(u)));
    app.kill(); await page.waitForFunction(() => /has closed/.test(document.getElementById('say').textContent), null, { timeout: 15000 }); assert.equal(await page.isDisabled('#go'), true);
  } finally { app.kill(); await new Promise(r => setTimeout(r, 300)); rmSync(root, { recursive: true, force: true }); }
});

test('after a power cut: it says what was mended, or what could not be, and does not hide it again', async () => {
  const items = [{ id: 1, name: 'Studio', kind: 'app', size: 4e9, save: 2e9, got: 0, worked: 0, done: 0, kept: 0, state: '', why: null, at: 'C:\\Studio' }], base = { phase: 'ready', now: '', seen: 900, turn: 1, failed: 0, busy: 0, left: -1, part: 0, proved: 0, wrong: 0, mended: 0, broken: 0, note: '', admin: true, drive: 'C:', free: 9e9, total: 5e11, secs: 3, items };
  for (const [more, head] of [[{ mended: 3, note: '3 files could not be read any more. They are whole again.' }, 'Everything is whole again'], [{ mended: 1, broken: 2, note: '2 files are broken, for example C:\\Studio\\<b>a</b>.dll. Please repair or reinstall that program.' }, 'One of your programs needs a repair']]) {
    const state = { ...base, ...more }, server = createServer((q, r) => { if (q.url === '/live') r.write(JSON.stringify(state) + '\n'); else r.end(q.url === '/' ? readFileSync(join(import.meta.dirname, '../index.html')) : ''); }); await new Promise(r => server.listen(0, '127.0.0.1', r));
    const page = await open(`http://127.0.0.1:${server.address().port}/#abcd1234`); assert.equal(await say(page), head); await page.waitForTimeout(1500); assert.equal(await page.textContent('#sub'), state.note); assert.equal(await page.isVisible('#note'), false); assert.equal(await go(page), 'Download 2.0 GB'); assert.deepEqual(page.bad, []); await page.screenshot({ path: join(tmpdir(), 'more-ssd-mended.png') }); await page.context().close(); server.closeAllConnections(); server.close(); }
});
