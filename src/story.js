import { guess } from './guess.js';
import { weigh } from './weigh.js';
import { gb } from './board.js';

// The website below the demo. The same SSD travels down the page with you: it comes apart, you work the press yourself, and it shows what it never touches.
const mix = (a, b, t) => a + (b - a) * t, smooth = t => t * t * (3 - 2 * t), clamp = t => Math.max(0, Math.min(1, t));

export function story({ $, view, hero, squeezed, sound }) {
  const scenes = [...document.querySelectorAll('[data-scene]')].map(e => ({ name: e.dataset.scene, hold: e.querySelector('.hold') ?? $('hold') })); let active = 'hero', slide = 0, turned = false, page = { k: 1, left: 0 }; const narrow = matchMedia('(max-width:820px)');
  document.body.classList.add('web');

  // Measured on one ordinary laptop: 665 random pieces of its programs, 650 MB together.
  const BEFORE = { room: 650, speed: 593 }, AFTER = { room: 348, speed: 548 };
  const POSES = { guess: { yaw: -.12, low: .25 }, how: { explode: 1, yaw: -.32, low: .45, shade: 0 }, cost: { yaw: -.2, low: .28, zoom: 1.12 }, proof: { yaw: .16, low: .2, zoom: 1.12 }, leave: { yaw: -.2, low: .1 }, get: { yaw: .13, low: .3 } };
  const big = (id, name, v, rest, k, left) => [{ id, name, v, k, left, skin: 'chip' }, { id: id + '-', name: '', v: rest, k: 1, left: 0, skin: 'free' }];
  const show = (list, more = {}) => view()?.show(list, { inside: true, lines: true, plain: true, text: '', ...more });
  // A button that shares says so itself: the note at the top is out of sight down here.
  const share = async (b, text) => {
    const was = b.textContent, answer = t => { b.textContent = t; setTimeout(() => { if (b.textContent === t) b.textContent = was; }, 1800); }; if (/^Co(pied|uld not)/.test(was)) return;
    try { if (navigator.share && matchMedia('(pointer:coarse)').matches) return await navigator.share({ text }); await navigator.clipboard.writeText(text); answer('Copied'); } catch (e) { if (e.name !== 'AbortError') answer('Could not copy'); }
  };
  const game = guess({ $, show, active: () => active === 'guess', sound, share });
  const SETS = {
    guess: () => { view()?.hand(null); game(); },
    hero: () => { view()?.hand(null); hero(); }, how: () => { view()?.hand(null); hero(true); },
    cost: () => { show(big('cost', 'Programs', 60, 40, 1, mix(BEFORE.room, AFTER.room, squeeze()) * 1e6)); view()?.hand(slide, AFTER.room / BEFORE.room); },
    proof: () => { view()?.hand(null); show(big('page' + own, own || 'This page', 60, 40, page.k, page.left || bytes().length)); },
    leave: () => { view()?.hand(null); show([['Windows', 26], ['Your photos', 19], ['Your documents', 13], ['Browser data', 11], ['Drivers', 9], ['Virus scanner', 9], ['Databases', 8]].map(([name, v]) => ({ id: name, name, v, k: 1, left: 0, off: true, skin: 'chip' }))); },
    get: () => { view()?.hand(null); show(squeezed()); },
  };
  const squeeze = () => clamp((slide - .34) / .26);

  // Halfway between two sections the stick is halfway between their two boxes. It is tied to the page, so it never lags behind your finger.
  function room() {
    const b = $('board').getBoundingClientRect(), at = scenes.map(s => { const r = s.hold.getBoundingClientRect(); return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }; }), middle = b.height / 2, centre = at.map(r => r.y + r.h / 2);
    let i = 0; while (i < at.length - 1 && centre[i + 1] <= middle) i++; const j = Math.min(i + 1, at.length - 1), [from, to] = scenes[i].name === 'guess' ? [.66, .96] : [.22, .78] /* The answer stands under the SSD, which waits until it has been read. */, t = i === j || centre[i] > middle ? 0 : smooth(clamp(((middle - centre[i]) / (centre[j] - centre[i]) - from) / (to - from)));
    const now = scenes[t > .5 ? j : i].name; if (now !== active) { active = now; SETS[now](); } const A = POSES[scenes[i].name] ?? view().home, B = POSES[scenes[j].name] ?? view().home, home = view().home, pose = {}; for (const n in home) pose[n] = mix(A[n] ?? home[n], B[n] ?? home[n], t); view().pose(pose);
    const one = at[i], two = at[j], y = mix(one.y, two.y, t);
    // Where the words stand above the SSD, the press comes out from under them and not down through them.
    const over = active === 'guess' ? 12 : narrow.matches && active === 'cost' ? innerWidth * .09 : null, cut = over !== null ? `inset(${Math.max(0, Math.round(y - over))}px 0 0)` : ''; if ($('board').style.clipPath !== cut) $('board').style.clipPath = cut;
    return { x: mix(one.x, two.x, t), y, w: mix(one.w, two.w, t), h: mix(one.h, two.h, t) };
  }
  // The three names in the exploded view follow the parts they belong to, once that view is on the screen.
  const tags = [...document.querySelectorAll('.tag')], frame = () => { const on = active === 'how' && scenes.find(s => s.name === 'how').hold.getBoundingClientRect().top < innerHeight * .8; for (const t of tags) { const p = on && view()?.where(t.dataset.at); t.classList.toggle('on', !!p); if (p) t.style.transform = `translate(${p.x}px,${p.y}px)`; } };

  // Working the press by hand.
  const cost = () => { const e = squeeze(); $('mb').textContent = Math.round(mix(BEFORE.room, AFTER.room, e)); $('mbs').textContent = Math.round(mix(BEFORE.speed, AFTER.speed, e)); $('mbar').style.transform = `scaleX(${mix(1, AFTER.room / BEFORE.room, e)})`; $('sbar').style.transform = `scaleX(${mix(1, AFTER.speed / BEFORE.speed, e)})`; if (active === 'cost') SETS.cost(); };
  const stroke = to => { cancelAnimationFrame(stroke.id); const from = slide, t0 = performance.now(), step = now => { const t = clamp((now - t0) / 1500); slide = mix(from, to, t); $('pull').value = slide; cost(); if (t < 1) stroke.id = requestAnimationFrame(step); }; stroke.id = requestAnimationFrame(step); };
  $('pull').oninput = () => { cancelAnimationFrame(stroke.id); turned = true; slide = +$('pull').value; cost(); }; $('before').onclick = () => { turned = true; stroke(0); }; $('after').onclick = () => { turned = true; stroke(1); }; cost();

  // The proof. This is no simulation: the browser squeezes the code of this very page, puts it back, and compares the fingerprints.
  let text, own = ''; const bytes = () => text ??= new TextEncoder().encode([...document.scripts].at(-1).textContent);
  const through = async (data, way) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(way)).arrayBuffer()), print = async data => new Uint8Array(await crypto.subtle.digest('SHA-256', data)), hex = p => [...p].map(b => b.toString(16).padStart(2, '0')).join('');
  const draw = (el, p) => el.replaceChildren(...(p ? [...p] : Array(32).fill(null)).map(b => { const i = document.createElement('i'); if (b !== null) i.style.background = `hsl(${b * 1.41} ${60 + b % 30}% ${38 + b % 34}%)`; return i; })), wait = ms => new Promise(r => setTimeout(r, ms)), size = n => `${Math.round(n / 1000).toLocaleString('en')} KB`;
  $('prove').onclick = async () => {
    $('prove').disabled = true; $('tell').hidden = true; own = ''; document.querySelector('.prints').hidden = false; sound(); try {
      const data = bytes(), one = await print(data); draw($('p1'), one); draw($('p2')); $('h1').textContent = hex(one).slice(0, 16); $('h2').textContent = ''; $('verdict').textContent = `This page is ${size(data.length)} of code. Squeezing it…`; const packed = await through(data, new CompressionStream('gzip')); page = { k: packed.length / data.length, left: packed.length }; if (active === 'proof') { show(big('page', 'This page', 60, 40, page.k, page.left), { press: true }); await wait(1300); }
      $('verdict').textContent = `Squeezed to ${size(packed.length)}. Putting it back…`; await wait(900); const back = await through(packed, new DecompressionStream('gzip')), two = await print(back), same = hex(one) === hex(two) && back.length === data.length; page = { k: 1, left: back.length }; if (active === 'proof') SETS.proof(); await wait(350); draw($('p2'), two); $('h2').textContent = hex(two).slice(0, 16); $('verdict').textContent = same ? `${size(data.length)} became ${size(packed.length)}, and came back the same, byte for byte.` : 'The two do not match. Please tell me about it on GitHub.';
    } catch { $('verdict').textContent = 'This browser is too old to do this here.'; } $('prove').disabled = false; };

  // A folder of your own. The browser reads pieces of it; nothing is written and nothing is sent.
  const percent = n => Math.round(n * 100);
  async function mine(name, files) {
    $('tell').hidden = true; document.querySelector('.prints').hidden = true; if (!files.length) { $('verdict').textContent = 'There are no files in there.'; return; } sound(); $('verdict').textContent = `Reading ${name}…`;
    try {
      const r = await weigh(files, { tick: t => { $('verdict').textContent = `Reading ${name}: ${percent(t)}%`; } }), air = percent(r.air); if (!r.size || r.lost && !r.air) { $('verdict').textContent = 'Your browser could not read those files.'; return; }
      own = name; page = { k: 1, left: r.size }; if (active === 'proof') { SETS.proof(); await wait(700); } page = { k: 1 - r.air, left: r.size * (1 - r.air) }; if (active === 'proof') show(big('page' + own, own, 60, 40, page.k, page.left), { press: true });
      $('verdict').textContent = `${name} is about ${air}% air: ${gb(r.size)} in ${r.files.toLocaleString('en')} ${r.files === 1 ? 'file' : 'files'}, which could be ${gb(r.size * (1 - r.air))}.${air < 5 ? ' Photos, videos and zip files are squeezed already.' : ''}`;
      $('tell').hidden = false; $('tell').scrollIntoView({ block: 'nearest' }); $('tell').onclick = () => share($('tell'), `My ${name} folder is ${air}% air. How much of yours is?\nhttps://harshdubey23.github.io/download-more-ssd/#own`);
    } catch { $('verdict').textContent = 'This browser is too old to do this here.'; }
  }
  $('folder').onchange = () => { const f = [...$('folder').files]; $('folder').value = ''; if (f.length) mine(f[0].webkitRelativePath.split('/')[0] || f[0].name, f); };
  const zone = document.querySelector('.proof'), inside = async e => { if (e.isFile) return [await new Promise((ok, no) => e.file(ok, no))]; const r = e.createReader(), all = []; for (let some; (some = await new Promise((ok, no) => r.readEntries(ok, no))).length;) for (const x of some) all.push(...await inside(x).catch(() => [])); return all; };
  for (const [name, on] of [['dragover', true], ['dragleave', false], ['drop', false]]) zone.addEventListener(name, e => { e.preventDefault(); zone.classList.toggle('over', on); });
  zone.addEventListener('drop', async e => { const list = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean); if (!list.length) return; $('verdict').textContent = 'Looking through it…'; mine(list.length === 1 ? list[0].name : `${list.length} things`, (await Promise.all(list.map(x => inside(x).catch(() => [])))).flat()); });

  // On a phone the program cannot run, so the useful button is the one that sends the link to a PC.
  if (!/Windows/.test(navigator.userAgent)) { $('wrong').hidden = false; $('send').onclick = () => share($('send'), location.href.split('#')[0]); }
  new IntersectionObserver(l => { if (l.some(e => e.isIntersecting) && !turned) { turned = true; setTimeout(() => stroke(1), 700); } }, { threshold: .6 }).observe($('pull'));
  return { room, frame, get hero() { return active === 'hero'; }, get active() { return active; }, again: () => SETS[active]() };
}
