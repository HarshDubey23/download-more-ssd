// The game: guess how much of a real thing is air, then the press shows it. The numbers are in air.json, measured by test/air.mjs.
import all from '../air.json';
import { gb } from './board.js';

const ROUNDS = 5, FIRST = Date.UTC(2026, 11, 25) / 864e5, link = 'https://harshdubey23.github.io/download-more-ssd/#guess', list = all.filter(p => p.air !== undefined);
const hash = text => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h ^ h >>> 13) >>> 0; };
// Most programs are about half air, and always saying 50 would be a dull way to win. So three of the five are further from that.
// shortcut: there are enough of those for 8 days before they come back; every new line in air.json that is far from half makes it longer.
const odd = list.filter(p => Math.abs(p.air - 48) > 8), usual = list.filter(p => !odd.includes(p));
// The same five for everybody on the same day, and nothing comes back before the others have had their turn.
const five = day => { const turns = Math.floor(Math.min(odd.length / 3, usual.length / 2)), turn = Math.floor(day / turns), order = l => l.map(p => [hash(turn + p.name), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]), some = (l, n) => order(l).slice(day % turns * n, day % turns * n + n); return [...some(odd, 3), ...some(usual, 2)].sort((a, b) => hash(day + a.name) - hash(day + b.name)); };
const today = () => Math.max(0, Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5) - FIRST);

export function guess({ $, show, active, sound, share }) {
  let day = today(), set = five(day), said = [], stage = 'ask'; // then 'shown', and after the last one 'end'
  const at = () => set[said.length - (stage === 'ask' ? 0 : 1)], size = p => p.size * 1e6, small = p => size(p) * (1 - p.air / 100), off = i => Math.abs(said[i] - set[i].air);
  const marks = () => said.map((_, i) => off(i) <= 3 ? '🎯' : off(i) <= 10 ? '🟩' : off(i) <= 25 ? '🟨' : '🟥').join(''), score = () => said.reduce((n, _, i) => n + Math.max(0, 100 - 4 * off(i)), 0), worst = () => said.reduce((w, _, i) => off(i) > off(w) ? i : w, 0);
  // The drawing for this moment: one program and the room next to it, or all five when the game is over.
  const chip = (p, v, squeezed) => ({ id: 'air-' + p.name, name: p.name, v, k: squeezed ? 1 - p.air / 100 : 1, left: squeezed ? small(p) : size(p), skin: 'chip' });
  const board = press => stage === 'end' ? show(set.map(p => chip(p, Math.max(p.size, 50) ** .4, true))) : show([chip(at(), 60, stage === 'shown'), { id: 'air-free', name: '', v: 40, k: 1, left: 0, skin: 'free' }], { press });
  function tell(press) {
    const p = at(), n = said.length, w = worst(); $('bet').style.visibility = stage === 'ask' ? '' : 'hidden'; /* It keeps its room, so the button stays where it is. */ $('ends').hidden = stage !== 'end'; $('mine').classList.toggle('real', stage === 'shown');
    $('count').textContent = stage === 'end' ? marks() : `${n + (stage === 'ask' ? 1 : 0)} of ${ROUNDS}`;
    $('mine').textContent = stage === 'end' ? `${score()} of ${ROUNDS * 100}` : `${stage === 'ask' ? $('bet').value : p.air}% air`;
    $('ask').textContent = stage === 'ask' ? `${p.name} takes ${gb(size(p))}. How much of that is air?` : stage === 'shown' ? `You said ${said.at(-1)}%. Windows can store ${p.name} in ${gb(small(p))} and not lose a byte.` : off(w) ? `Furthest off: ${set[w].name}. You said ${said[w]}%, it is ${set[w].air}%.` : 'You got every single one right.';
    $('drop').textContent = stage === 'ask' ? 'Drop the press' : stage === 'end' ? 'Share it' : n < ROUNDS ? 'Next one' : 'See your score'; if (active()) board(press);
  }
  const fresh = () => { stage = 'ask'; $('bet').value = 50; };
  $('bet').oninput = () => { $('mine').textContent = $('bet').value + '% air'; };
  $('drop').onclick = () => {
    // Everybody has the same five today, so that text gives no answer away.
    if (stage === 'end') { const w = worst(), got = `${marks()} ${score()}/${ROUNDS * 100}`; return share($('drop'), day !== null ? `Guess the air #${day + 1}\n${got}\n${link}` : `Guess the air\n${got}\n${off(w) ? `I said ${set[w].name} is ${said[w]}% air. It is ${set[w].air}%.\n` : ''}${link}`); }
    if (stage === 'ask') { sound(); said.push(Number($('bet').value)); stage = 'shown'; return tell(true); }
    said.length < ROUNDS ? fresh() : stage = 'end'; tell();
  };
  $('five').onclick = () => { day = null; const seen = set; do set = five(Math.floor(Math.random() * 1e6)); while (set.some(p => seen.includes(p))); said = []; fresh(); tell(); $('drop').focus({ preventScroll: true }); };
  $('many').textContent = list.length; $('all').replaceChildren(...[...list].sort((a, b) => b.air - a.air).map(p => { const li = document.createElement('li'), name = document.createElement('b'), text = document.createElement('span'), bar = document.createElement('i'); name.textContent = p.name; text.textContent = `${gb(size(p))}, ${p.air}% air`; bar.style.width = p.air + '%'; li.append(name, text, bar); return li; }));
  tell(); return board;
}
