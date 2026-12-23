// The website below the demo. The same SSD travels down the page with you: it comes apart, you work the press yourself, and it shows what it never touches.
const mix = (a, b, t) => a + (b - a) * t, smooth = t => t * t * (3 - 2 * t), clamp = t => Math.max(0, Math.min(1, t));

export function story({ $, view, hero, squeezed, note }) {
  const scenes = [...document.querySelectorAll('[data-scene]')].map(e => ({ name: e.dataset.scene, hold: e.querySelector('.hold') ?? $('hold') })); let active = 'hero', slide = 0, turned = false, page = { k: 1, left: 0 }; const narrow = matchMedia('(max-width:820px)');
  document.body.classList.add('web');

  // Measured on one ordinary laptop: 665 random pieces of its programs, 650 MB together.
  const BEFORE = { room: 650, speed: 593 }, AFTER = { room: 348, speed: 548 };
  const POSES = { how: { explode: 1, yaw: -.32, low: .45, shade: 0 }, cost: { yaw: -.2, low: .28, zoom: 1.12 }, proof: { yaw: .16, low: .2, zoom: 1.12 }, leave: { yaw: -.2, low: .1 }, get: { yaw: .13, low: .3 } };
  const big = (id, name, v, rest, k, left) => [{ id, name, v, k, left, skin: 'chip' }, { id: id + '-', name: '', v: rest, k: 1, left: 0, skin: 'free' }];
  const show = (list, more = {}) => view()?.show(list, { inside: true, lines: true, plain: true, text: '', ...more });
  const SETS = {
    hero: () => { view()?.hand(null); hero(); }, how: () => { view()?.hand(null); hero(true); },
    cost: () => { show(big('cost', 'Programs', 60, 40, 1, mix(BEFORE.room, AFTER.room, squeeze()) * 1e6)); view()?.hand(slide, AFTER.room / BEFORE.room); },
    proof: () => { view()?.hand(null); show(big('page', 'This page', 60, 40, page.k, page.left || bytes().length)); },
    leave: () => { view()?.hand(null); show([['Windows', 26], ['Your photos', 19], ['Your documents', 13], ['Browser data', 11], ['Drivers', 9], ['Virus scanner', 9], ['Databases', 8]].map(([name, v]) => ({ id: name, name, v, k: 1, left: 0, off: true, skin: 'chip' }))); },
    get: () => { view()?.hand(null); show(squeezed()); },
  };
  const squeeze = () => clamp((slide - .34) / .26);

  // Halfway between two sections the stick is halfway between their two boxes. It is tied to the page, so it never lags behind your finger.
  function room() {
    const b = $('board').getBoundingClientRect(), at = scenes.map(s => { const r = s.hold.getBoundingClientRect(); return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }; }), middle = b.height / 2, centre = at.map(r => r.y + r.h / 2);
    let i = 0; while (i < at.length - 1 && centre[i + 1] <= middle) i++; const j = Math.min(i + 1, at.length - 1), t = i === j || centre[i] > middle ? 0 : smooth(clamp(((middle - centre[i]) / (centre[j] - centre[i]) - .22) / .56));
    const now = scenes[t > .5 ? j : i].name; if (now !== active) { active = now; SETS[now](); } const A = POSES[scenes[i].name] ?? view().home, B = POSES[scenes[j].name] ?? view().home, home = view().home, pose = {}; for (const n in home) pose[n] = mix(A[n] ?? home[n], B[n] ?? home[n], t); view().pose(pose);
    const one = at[i], two = at[j], y = mix(one.y, two.y, t);
    // On a phone the words stand above the SSD, so there the press comes out from under them and not down through them.
    const cut = narrow.matches && active === 'cost' ? `inset(${Math.max(0, Math.round(y - innerWidth * .09))}px 0 0)` : ''; if ($('board').style.clipPath !== cut) $('board').style.clipPath = cut;
    return { x: mix(one.x, two.x, t), y, w: mix(one.w, two.w, t), h: mix(one.h, two.h, t) };
  }
  // The three names in the exploded view follow the parts they belong to.
  const tags = [...document.querySelectorAll('.tag')], frame = () => { const on = active === 'how'; for (const t of tags) { const p = on && view()?.where(t.dataset.at); t.classList.toggle('on', !!p); if (p) t.style.transform = `translate(${p.x}px,${p.y}px)`; } };

  // Working the press by hand.
  const cost = () => { const e = squeeze(); $('mb').textContent = Math.round(mix(BEFORE.room, AFTER.room, e)); $('mbs').textContent = Math.round(mix(BEFORE.speed, AFTER.speed, e)); $('mbar').style.transform = `scaleX(${mix(1, AFTER.room / BEFORE.room, e)})`; $('sbar').style.transform = `scaleX(${mix(1, AFTER.speed / BEFORE.speed, e)})`; if (active === 'cost') SETS.cost(); };
  const stroke = to => { cancelAnimationFrame(stroke.id); const from = slide, t0 = performance.now(), step = now => { const t = clamp((now - t0) / 1500); slide = mix(from, to, t); $('pull').value = slide; cost(); if (t < 1) stroke.id = requestAnimationFrame(step); }; stroke.id = requestAnimationFrame(step); };
  $('pull').oninput = () => { cancelAnimationFrame(stroke.id); turned = true; slide = +$('pull').value; cost(); }; $('before').onclick = () => { turned = true; stroke(0); }; $('after').onclick = () => { turned = true; stroke(1); }; cost();

  // The proof. This is no simulation: the browser squeezes the code of this very page, puts it back, and compares the fingerprints.
  let text; const bytes = () => text ??= new TextEncoder().encode([...document.scripts].at(-1).textContent);
  const through = async (data, way) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(way)).arrayBuffer()), print = async data => new Uint8Array(await crypto.subtle.digest('SHA-256', data)), hex = p => [...p].map(b => b.toString(16).padStart(2, '0')).join('');
  const draw = (el, p) => el.replaceChildren(...(p ? [...p] : Array(32).fill(null)).map(b => { const i = document.createElement('i'); if (b !== null) i.style.background = `hsl(${b * 1.41} ${60 + b % 30}% ${38 + b % 34}%)`; return i; })), wait = ms => new Promise(r => setTimeout(r, ms)), size = n => `${Math.round(n / 1000).toLocaleString('en')} KB`;
  draw($('p1')); draw($('p2')); $('prove').onclick = async () => {
    $('prove').disabled = true; try {
      const data = bytes(), one = await print(data); draw($('p1'), one); draw($('p2')); $('h1').textContent = hex(one).slice(0, 16); $('h2').textContent = ''; $('verdict').textContent = `This page is ${size(data.length)} of code. Squeezing it…`; const packed = await through(data, new CompressionStream('gzip')); page = { k: packed.length / data.length, left: packed.length }; if (active === 'proof') { show(big('page', 'This page', 60, 40, page.k, page.left), { press: true }); await wait(1300); }
      $('verdict').textContent = `Squeezed to ${size(packed.length)}. Putting it back…`; await wait(900); const back = await through(packed, new DecompressionStream('gzip')), two = await print(back), same = hex(one) === hex(two) && back.length === data.length; page = { k: 1, left: back.length }; if (active === 'proof') SETS.proof(); await wait(350); draw($('p2'), two); $('h2').textContent = hex(two).slice(0, 16); $('verdict').textContent = same ? `${size(data.length)} became ${size(packed.length)}, and came back the same, byte for byte.` : 'The two do not match. Please tell me about it on GitHub.';
    } catch { $('verdict').textContent = 'This browser is too old to do this here.'; } $('prove').disabled = false; };

  // On a phone the program cannot run, so the useful button is the one that sends the link to a PC.
  if (!/Windows/.test(navigator.userAgent)) { $('wrong').hidden = false; $('send').onclick = async () => { const url = location.href.split('#')[0]; try { if (navigator.share) await navigator.share({ title: 'Download More SSD', url }); else { await navigator.clipboard.writeText(url); note('The link is copied. Paste it wherever your PC can see it.'); } } catch { } }; }
  new IntersectionObserver(l => { if (l.some(e => e.isIntersecting) && !turned) { turned = true; setTimeout(() => stroke(1), 700); } }, { threshold: .6 }).observe($('pull'));
  return { room, frame, get hero() { return active === 'hero'; }, get active() { return active; }, again: () => SETS[active]() };
}
