import { board, gb } from './board.js';
import { demo } from './demo.js';
import { inside } from './inside.js';

const $ = id => document.getElementById(id), key = /^#[0-9A-Za-z]{4,}$/.test(location.hash) && location.hostname === '127.0.0.1' ? location.hash.slice(1) : '', live = !!key, off = new Set(), sum = (l, f) => l.reduce((n, i) => n + f(i), 0);
let s, view, engine, aim = 0, asked = '', groups = [], gone = false, map = { on: false };

const can = i => i.save > 5e6 && !i.why, picked = () => s.items.filter(i => can(i) && !off.has(i.id)), room = i => i.size + i.kept + i.done;
const say = (a, b = '') => { if ($('say').textContent !== a) $('say').textContent = a; if ($('sub').textContent !== b) $('sub').textContent = b; };
let quiet; const note = t => { const n = $('note'); clearTimeout(quiet); n.hidden = !t; n.textContent = t || ''; if (t) quiet = setTimeout(() => n.hidden = true, Math.max(5000, t.length * 70)); };
const label = (text, on = true) => { const b = $('go'); b.lastElementChild.textContent = text; b.firstElementChild.toggleAttribute('hidden', !/^Down|^Now/.test(text)); b.disabled = !on; }, only = (...ids) => { for (const e of $('more').children) e.hidden = !ids.includes(e.id); };

// Programs too small to see share one chip.
function group() {
  const all = sum(s.items, room) || 1, big = s.items.filter(i => room(i) / all > .0035).sort((a, b) => room(b) - room(a)).slice(0, 64), ids = new Set(big.map(i => i.id)), rest = s.items.filter(i => !ids.has(i.id)); groups = big.map(i => ({ id: i.id, name: i.name, of: [i] })); if (rest.length) groups.push({ id: -1, name: rest.length === 1 ? rest[0].name : `${rest.length} small ones`, of: rest });
}
function draw() {
  const list = groups.map(g => { const v = sum(g.of, room), left = sum(g.of, i => i.size + i.kept); return { id: g.id, name: g.name, v, k: left / v, left, off: s.phase !== 'look' && g.of.every(i => off.has(i.id) || i.why) }; }).filter(i => i.v > 0); view?.show(list, { press: s.phase === 'work', pause: live ? .55 : 0, end: s.phase === 'done', lines: s.phase !== 'look', text: live ? `${s.drive} ${gb(s.total, 0)}` : 'MADE-UP LAPTOP' });
}

const time = () => s.left < 0 ? 'working out the time' : s.left < 55 ? 'less than a minute' : `about ${s.left < 90 ? 'a minute' : s.left < 5400 ? Math.round(s.left / 60) + ' minutes' : Math.round(s.left / 3600) + ' hours'}`;
const took = n => n < 90 ? `${Math.max(1, Math.round(n))} seconds` : `${Math.round(n / 60)} minutes`;
const small = () => s.items.filter(i => can(i) && !off.has(i.id) && i.size < 2.5e9).sort((a, b) => b.save - a.save)[0]; // the one to try first
let main = '', armed = false, carry = 0, every = false;

function tell(next) {
  const first = !s, was = s?.phase; s = next; if (map.on) { if (s.phase === 'ready' || s.phase === 'done') return; map.out(); } if (s.phase === 'look' || first || was !== s.phase || groups.reduce((n, g) => n + g.of.length, 0) !== s.items.length) group(); else { const by = new Map(s.items.map(i => [i.id, i])); for (const g of groups) g.of = g.of.map(i => by.get(i.id) ?? i); }
  const hurt = s.phase === 'ready' && (s.broken || s.mended); if (s.note && s.note !== asked) { asked = s.note; if (!hurt) note(asked); } else if (!s.note) asked = ''; draw(); const save = sum(picked(), i => i.save), run = sum(s.items, i => i.got), rest = aim - Math.abs(carry + run); if (!($('far').hidden = s.phase !== 'work' && s.phase !== 'back')) { $('bar').value = s.part ?? Math.abs(carry + run) / (aim || 1); $('togo').textContent = 'To go: ' + [!live || rest > 5e7 ? gb(Math.max(0, rest)) : '', live ? time() : ''].filter(Boolean).join(', '); } const got = carry + run, plus = $('plus'), where = live ? 'This SSD' : 'This made-up laptop', act = (what, text, on) => { main = what; label(text, on); };
  $('look').hidden = s.phase !== 'ready' && s.phase !== 'done';
  if (s.phase === 'look') { const so = sum(s.items.filter(can), i => i.save); say(so > 5e7 ? `${gb(so)} found so far` : 'Looking for the SSD you already own', live ? `${s.seen.toLocaleString('en')} files so far${s.now ? `, now ${s.now}` : ''}. Nothing is being changed.` : 'A made-up laptop, to show how it goes.'); plus.textContent = ''; act('arm', armed ? 'Starts by itself' : 'Start when ready'); only(); }
  else if (s.phase === 'work') { say(`Downloading ${gb(got)} of ${gb(Math.max(aim, got))}`, `What gives most goes first. You can stop at any time and keep using your programs.`); plus.textContent = '+' + gb(got); act('stop', 'Stop'); only(...(view ? ['hush'] : [])); }
  else if (s.phase === 'back') { say('Putting everything back', `${s.now ? `Now ${s.now}.` : ''}`); plus.textContent = gb(Math.abs(run)); act('stop', 'Stop'); only(); }
  else {
    const done = sum(s.items, i => i.done), freed = s.phase === 'done' && run > 0, left = s.busy + s.failed, more = save > Math.max(5e6, got * .04), one = !freed && live && picked().length > 3 && small();
    if (s.wrong) { say('Stopped: a file did not read back the same', 'It has been put back as it was. Something is wrong with this SSD or its driver, so please check it before trying again.'); plus.textContent = ''; }
    else if (hurt) { say(s.broken ? 'One of your programs needs a repair' : 'Everything is whole again', s.note); plus.textContent = ''; }
    else if (freed) { say(`You just downloaded ${gb(got)} of SSD`, `Files deleted: 0. ${s.proved ? `${s.proved} ${s.proved === 1 ? 'file' : 'files'} read in full before and after: all the same. ` : ''}${live ? `${s.drive} now has` : 'The made-up laptop now has'} ${gb(s.free)} free.${left ? ` ${left.toLocaleString('en')} ${left === 1 ? 'file was' : 'files were'} in use or out of reach and stayed as they were.` : ''}${live && !carry ? ` It took ${took(s.secs)}.` : ''}`); plus.textContent = '+' + gb(got); }
    else if (s.phase === 'done' && run < 0) { say('Everything is back as it was', `${s.drive} has ${gb(s.free)} free.`); plus.textContent = ''; }
    else if (save > 0) { say(`${where} has ${gb(save)} you never downloaded`, `Your programs get smaller and keep working. Nothing is deleted.${live && !s.admin ? ' Without administrator permission, some programs are out of reach.' : ''}`); plus.textContent = ''; }
    else { say(done > 0 ? 'This SSD is fully downloaded' : 'There is nothing to download here', done > 0 ? `${gb(done)} are already saved. Come back after your programs have updated.` : 'Everything here is small already. Try adding a folder of your own.'); plus.textContent = done > 0 ? '+' + gb(done) : ''; }
    if (!live && freed) act('get', 'Now do yours'); else if (freed && more) act('go', `Download ${gb(save)} more`); else if (freed) act('picture', 'Save the picture'); else if (save > 0) act('go', `Download ${gb(save)}`); else act('again', 'Look again');
    if (one) $('one').textContent = `Try only ${one.name} first`; $('every').textContent = `Read back every file: ${every ? 'on' : 'off'}`; $('every').setAttribute('aria-pressed', every); $('every').title = 'Reads each file in full before and after, instead of 200 of them. It takes longer.';
    only(...(live ? [...(one ? ['one'] : []), 'choose', ...(save > 0 && (more || !freed) ? ['every'] : []), ...(done > 1e9 || got !== 0 && done > 0 ? ['back'] : []), ...(freed ? more ? ['save'] : ['again'] : [])] : freed ? ['save', 'back', 'how'] : ['choose', 'how']));
    if (armed && was === 'look') { armed = false; if (save > 0) start(picked()); }
  }
  if ($('pick').open) rows(); over(...last); wide();
}
// The big title. Inside the drive it is the name of the folder.
function title(name, size) { if ($('title').textContent !== name) { $('title').textContent = name; at = 0; } $('plus').textContent = size; wide(); }
// The title is squeezed like the programs: the more room the number needs, the less it takes.
let ends, at = 0;
function wide() {
  const top = $('top'), h = top.firstElementChild, w = innerWidth, room = top.clientWidth - 2 * parseFloat(getComputedStyle(top).paddingLeft), alone = getComputedStyle(top).flexDirection === 'column'; if (at !== w) { at = w; const probe = h.cloneNode(true); probe.style.cssText = 'position:absolute;visibility:hidden;transition:none;width:max-content'; top.append(probe); ends = [50, 100, 150].map(s => { probe.style.fontStretch = s + '%'; return probe.offsetWidth; }); probe.remove(); }
  const n = $('plus').textContent ? $('plus').offsetWidth : 0, free = room * .985 - (alone || !n ? 0 : n + w * .035), [a, b, c] = ends, s = free < b ? 50 + 50 * (free - a) / (b - a) : 100 + 50 * (free - b) / (c - b); document.documentElement.style.setProperty('--squeeze', Math.max(50, Math.min(150, n && !map.on ? Math.min(s, 118 - 60 * Math.min(1, Math.abs(carry + sum(s0(), i => i.got)) / (aim || 1))) : s)).toFixed(1) + '%');
}
const s0 = () => s?.items ?? []; addEventListener('resize', wide);

const give = text => engine.do(text).then(ok => ok || note('Still busy with the last thing. Try again in a moment.'));
// What earlier runs in this window gave still counts.
const start = l => { try { air ??= new AudioContext(); air.resume(); } catch { } carry += s.phase === 'done' ? sum(s.items, i => i.got) : 0; if (carry < 0) carry = 0; aim = carry + sum(l, i => i.save); give('go ' + l.map(i => i.id) + (every ? ' all' : '')); };
$('every').onclick = () => { every = !every; tell(s); };
$('one').onclick = () => start([small()]);
$('go').onclick = () => {
  if (gone) return; if (map.on) return map.act(); if (main === 'arm') { armed = !armed; return tell(s); } if (main === 'stop' || main === 'again') return give(main); if (main === 'picture') return picture(); if (main === 'get') return $('get').scrollIntoView(); const l = picked(); if (l.length) start(l);
};
$('choose').onclick = () => { if (map.on) map.rows(); else { $('pt').textContent = 'Programs on this SSD'; $('pt').nextElementSibling.textContent = 'What each takes now, and what it would take. Untick the ones to leave alone.'; $('add').hidden = !live; rows(); } $('pick').showModal(); }; $('shut').onclick = () => $('pick').close(); $('pick').onclick = e => { if (e.target === $('pick')) $('pick').close(); }; $('add').onclick = () => { $('pick').close(); give('add'); };
$('again').onclick = () => { carry += Math.max(0, sum(s.items, i => i.got)); give('again'); }; $('save').onclick = () => picture(); $('back').onclick = () => { const l = s.items.filter(i => i.done > 0), need = sum(l, i => i.done); if (live && need > s.free - 1e9) return note(`Putting everything back needs ${gb(need)}, and ${s.drive} has ${gb(s.free)} free. Make some room first.`); carry = 0; aim = need; give('back ' + l.map(i => i.id)); };
function flip(list, on) { for (const i of list) on ? off.delete(i.id) : off.add(i.id); tell(s); }

function rows() {
  const l = [...s.items].filter(i => room(i) > 0).sort((a, b) => b.save - a.save), box = $('list'); if (box.childElementCount !== l.length) box.replaceChildren(...l.map(() => { const li = document.createElement('li'), la = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; la.append(c, document.createElement('span'), document.createElement('i')); li.append(la); return li; }));
  l.forEach((i, n) => { const la = box.children[n].firstElementChild, [c, name, size] = la.children; c.checked = can(i) && !off.has(i.id); c.disabled = !can(i); c.onchange = () => flip([i], c.checked); name.textContent = i.name; la.title = i.at || ''; const a = document.createElement('b'); a.textContent = gb(i.size + i.kept - (can(i) ? i.save : 0)); size.replaceChildren(gb(i.size + i.kept), ...(can(i) ? [' → ', a] : [])); let why = la.children[3]; const text = i.why || ''; if (text && !why) la.append(why = document.createElement('small')); if (why) why.textContent = text; });
}

let last = [null]; // where the pointer was
// A press has to be heard. Nothing is loaded: the thud is made here.
let air, loud = true, blows = 0; function slam(force) {
  if (!loud || !air || document.hidden) return; const t = air.currentTime, v = force * (live && ++blows > 14 ? .3 : .8), out = air.createGain(); out.gain.value = v; out.connect(air.destination); const tone = (type, from, to, len, g) => { const o = air.createOscillator(), e = air.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(e).connect(out); o.start(t); o.stop(t + len); };
  tone('sine', 150, 38, .34, .9); tone('triangle', 420 + 90 * Math.random(), 190, .09, .22); tone('square', 1310, 870, .035, .05); const n = air.createBufferSource(), b = air.createBuffer(1, air.sampleRate * .16, air.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 5; const f = air.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700 + 500 * Math.random(); f.Q.value = .7; const e = air.createGain(); e.gain.value = .75; n.buffer = b; n.connect(f).connect(e).connect(out); n.start(t);
}
$('hush').onclick = () => { loud = !loud; $('hush').textContent = loud ? 'Sound off' : 'Sound on'; };
const over = (id, x, y) => { last = [id, x, y]; const t = $('tip'), g = groups.find(g => g.id === id); t.hidden = !g; if (!g) return; const now = sum(g.of, i => i.size + i.kept), save = sum(g.of.filter(can), i => i.save), done = sum(g.of, i => i.done), idle = s.phase === 'ready' || s.phase === 'done', no = g.of.every(i => off.has(i.id)), b = document.createElement('b'); b.textContent = g.name; const why = g.of.length === 1 && g.of[0].why; t.replaceChildren(b, why ? why : save > 5e6 ? `Takes ${gb(now)}, would take ${gb(now - save)}.${idle ? no ? ' Left alone. Click to squeeze it.' : ' Click to leave it alone.' : ''}` : done > 0 ? `Took ${gb(now + done)}, now takes ${gb(now)}.` : `Takes ${gb(now)}. Already as small as it gets.`); const r = t.getBoundingClientRect(); t.style.transform = `translate(${Math.min(innerWidth - r.width - 10, x + 16)}px,${Math.min(innerHeight - r.height - 10, y + 18)}px)`; };
const pick = id => { const g = groups.find(g => g.id === id); if (!g || !(s.phase === 'ready' || s.phase === 'done')) return; const l = g.of.filter(can); if (l.length) flip(l, l.every(i => off.has(i.id))); };

async function picture() {
  const got = carry + sum(s.items, i => i.got) || sum(s.items, i => i.done), c = document.createElement('canvas'); c.width = 1200; c.height = 630; const g = c.getContext('2d'); g.fillStyle = '#f59dbd'; g.fillRect(0, 0, 1200, 630); const b = view && await view.picture(1200, 430); if (b) g.drawImage(b, 0, 128);
  const text = (t, x, y, px, weight, wide, color, right) => { g.font = `${weight} ${px}px Anybody`; g.fontStretch = wide; g.fillStyle = color; g.textAlign = right ? 'right' : 'left'; g.fillText(t, x, y); }; text('I just downloaded', 48, 82, 54, 850, 'normal', '#210b15'); const at = 48 + g.measureText('I just downloaded ').width; text(`${gb(got)} of SSD`, at, 82, 54, 850, 'normal', '#0c6b43'); text('Files deleted: 0', 48, 138, 34, 650, 'normal', '#5b2138'); text(live ? 'github.com/HarshDubey23/download-more-ssd' : 'Demo on a made-up laptop', 48, 592, 28, 650, 'normal', '#210b15');
  c.toBlob(blob => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'download-more-ssd.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); note('Saved as download-more-ssd.png. It shows sizes, not the names of your programs.'); });
}

async function listen() {
  const head = { 'X-Key': key }; engine = { do: text => fetch('/do', { method: 'POST', headers: head, body: text }).then(r => r.ok, () => false), see: (...q) => fetch('/see', { method: 'POST', headers: head, body: q.map(x => String(x).replace(/\n/g, ' ')).join('\n') }).then(r => r.ok ? r.json() : null).catch(() => null) };
  for (let miss = 0; miss < 5; miss++) { try { const r = await fetch('/live', { headers: head }); if (!r.ok) break; let rest = ''; for await (const part of r.body.pipeThrough(new TextDecoderStream())) { rest += part; const l = rest.split('\n'); rest = l.pop(); if (l.length) { miss = 0; tell(JSON.parse(l.at(-1))); } } } catch { } await new Promise(r => setTimeout(r, 400)); }
  if (map.on) map.out(); gone = true; $('look').hidden = true; s ??= { phase: '', items: [] }; say('The program behind this window has closed', 'Open Download More SSD again to go on. Whatever was squeezed stays squeezed and works.'); label('Closed', false); only();
}

document.fonts.load('600 40px Anybody').then(() => document.fonts.ready).then(() => {
  try { view = board($('board'), { over: (...a) => map.on ? map.over(...a) : over(...a), pick: id => map.on ? map.pick(id) : pick(id), slam, room: () => ({ top: $('hold').offsetTop, ch: $('hold').offsetHeight }) }); } catch { $('board').hidden = true; note('This computer cannot draw the SSD, but everything works. See “Choose programs”.'); }
  map = inside({ $, live, view: () => view, engine: () => engine, state: () => s, say, title, label, only, note, leave: () => { title('Download more SSD', ''); tell(s); } });
  if (live) listen(); else { $('read').hidden = false; $('wrong').hidden = /Windows/.test(navigator.userAgent); engine = demo(tell); } globalThis.more = { view: () => view, state: () => s, off, map: () => map };
});
