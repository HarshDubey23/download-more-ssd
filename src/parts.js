// What the SSD and the press are made of. Everything is drawn here in code: no pictures, no models to download.
import { AdditiveBlending, BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, InstancedMesh, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NormalBlending, Object3D, PlaneGeometry, RepeatWrapping, Shape, ShaderMaterial, SRGBColorSpace, Vector2 } from 'three';

export const seeded = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// Fine grain: moulded plastic and lacquer are never perfectly smooth.
export function grain(low, high, size = 256) {
  const c = sheet(size, size), g = c.getContext('2d'), d = g.createImageData(size, size), rnd = seeded(77);
  for (let i = 0; i < d.data.length; i += 4) { const v = low + (high - low) * (rnd() * .6 + rnd() * .4); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; return t;
}

// A soft rectangle: the shade where two things touch, or the glow of a hot chip. Its edge stays equally soft at every size.
export function soft(color, alpha, blur, add = false) {
  const m = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? AdditiveBlending : NormalBlending, uniforms: { color: { value: new Color(color) }, alpha: { value: alpha }, blur: { value: blur }, box: { value: new Vector2(1, 1) }, size: { value: new Vector2(1, 1) } },
    vertexShader: 'varying vec2 p; uniform vec2 size; void main() { p = position.xy * size; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 p; uniform vec3 color; uniform float alpha, blur; uniform vec2 box; void main() { vec2 q = abs(p) - box; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.); float a = alpha * pow(1. - smoothstep(-blur * .5, blur, d), 1.7); if (a < .003) discard; gl_FragColor = vec4(color, a);\n#include <colorspace_fragment>\n}' }));
  m.rotation.x = -Math.PI / 2; const u = m.material.uniforms;
  m.fit = (w, h) => { const b = u.blur.value; u.box.value.set(w / 2, h / 2); u.size.value.set(w + b * 2.2, h + b * 2.2); m.scale.set(w + b * 2.2, h + b * 2.2, 1); };
  m.set = (a, c) => { u.alpha.value = a; if (c) u.color.value.copy(c); m.visible = a > .004; }; return m;
}

// The lacquer of the board: copper traces under it in bundles, vias with a gold ring, white print on top. `relief` is the same drawing as height.
export function lacquer(L, W, k) {
  const paint = sheet(Math.round(L * k), Math.round(W * k)), relief = sheet(paint.width >> 1, paint.height >> 1), g = paint.getContext('2d'), r = relief.getContext('2d'), rnd = seeded(9), w = paint.width, h = paint.height;
  const deep = g.createLinearGradient(0, 0, w, h); deep.addColorStop(0, '#07593a'); deep.addColorStop(.5, '#064a2d'); deep.addColorStop(1, '#075636'); g.fillStyle = deep; g.fillRect(0, 0, w, h); r.scale(.5, .5); r.fillStyle = '#5a5a5a'; r.fillRect(0, 0, w, h);
  for (const x of [g, r]) { x.lineJoin = 'round'; x.lineCap = 'round'; }
  const both = f => { f(g); f(r); }, vias = [];
  for (let b = 0; b < L * .62; b++) {
    const n = 2 + (rnd() * 6 | 0), gap = k * (.2 + rnd() * .1), wide = gap * .46, steps = []; let x = rnd() * w, y = rnd() * h, a = rnd() < .75 ? (rnd() < .5 ? 0 : 4) : (rnd() < .5 ? 2 : 6);
    for (let j = 0; j < 5; j++) { const len = k * (1 + rnd() * 6.5), t = a * Math.PI / 4; x += Math.cos(t) * len; y += Math.sin(t) * len; steps.push([x, y, a]); a = (a + (rnd() < .5 ? 1 : 7)) % 8; }
    const tint = rnd() < .5 ? '#0b7146' : '#0a6740';
    for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * gap; both(c => { c.strokeStyle = c === g ? tint : '#b4b4b4'; c.lineWidth = wide; c.beginPath(); steps.forEach(([px, py, d], j) => { const t = d * Math.PI / 4, X = px - Math.sin(t) * o, Y = py + Math.cos(t) * o; j ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.stroke(); }); const [px, py, d] = steps.at(-1), t = d * Math.PI / 4; if (i % 2 === 0) vias.push([px - Math.sin(t) * o, py + Math.cos(t) * o]); }
  }
  for (let i = 0; i < L * 1.6; i++) { const top = rnd() < .5; vias.push([rnd() * w, top ? k * (.3 + rnd() * .3) : h - k * (.3 + rnd() * .3)]); }
  for (const [x, y] of vias) both(c => { const o = k * .13; c.fillStyle = c === g ? '#d9ae4c' : '#d8d8d8'; c.beginPath(); c.arc(x, y, o, 0, 7); c.fill(); c.fillStyle = c === g ? '#0b1a12' : '#101010'; c.beginPath(); c.arc(x, y, o * .5, 0, 7); c.fill(); });
  return { base: paint, relief: new CanvasTexture(relief) };
}

// The small parts between the plug and the chips: capacitors, resistors and a coil, each soldered at both ends.
export function small(L, W, tin) {
  const rnd = seeded(31), at = [], l = L / 2, w = W / 2; const put = (x, z, a, b, h, turn, color) => at.push({ x, z, a, b, h, turn, color });
  for (let z = -w + 1.5; z < w - 1.2; z += 1.05 + rnd() * .55) { const c = rnd() < .62; put(-l + 4.55 + rnd() * .12, z, .98, c ? .52 : .46, c ? .5 : .28, 0, c ? (rnd() < .5 ? '#a98457' : '#8d6b45') : '#17171a'); }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put(l - 1.05 - (i % 2) * 1.35, s * (w - 1.35 - (i >> 1) * 1.05), .98, .5, i === 3 ? .28 : .46, 0, i === 3 ? '#17171a' : '#a98457');
  const group = new Group(), body = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ roughness: .55 }), at.length), ends = new InstancedMesh(new BoxGeometry(1, 1, 1), tin, at.length * 2), d = new Object3D(), color = new Color();
  at.forEach((p, i) => { d.position.set(p.x, .07 + p.h / 2, p.z); d.scale.set(p.a * .62, p.h * .96, p.b * .96); d.updateMatrix(); body.setMatrixAt(i, d.matrix); body.setColorAt(i, color.set(p.color)); for (const s of [0, 1]) { d.position.x = p.x + (s ? 1 : -1) * p.a * .39; d.scale.set(p.a * .22, p.h, p.b); d.updateMatrix(); ends.setMatrixAt(i * 2 + s, d.matrix); } });
  for (const m of [body, ends]) { m.castShadow = m.receiveShadow = true; group.add(m); } return group;
}

// One leg, bent like the legs of a real chip, standing in its drop of solder.
export const leg = () => { const s = new Shape(); [[-.08, .46], [.1, .46], [.27, .1], [.56, .1], [.62, .02], [.2, .02], [.04, .37], [-.08, .37]].forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); const g = new ExtrudeGeometry(s, { depth: .21, bevelEnabled: false }); g.translate(0, 0, -.105); return g; };
export const solder = () => new LatheGeometry([[.31, 0], [.29, .02], [.2, .07], [.1, .12], [0, .13]].map(p => new Vector2(...p)), 9).scale(1, 1, .62);
export const pad = () => new LatheGeometry([[.22, 0], [.2, .02], [.13, .045], [0, .05]].map(p => new Vector2(...p)), 10);

// The press. A chrome ram slides out of a heavy cylinder that hangs above; below it a striped block, four bolts, and the polished plate.
export function machine() {
  const steel = (color, rough, more = {}) => new MeshStandardMaterial({ color, metalness: 1, roughness: rough, ...more }), group = new Group(), add = (m, to = group) => { m.castShadow = true; m.receiveShadow = true; to.add(m); return m; };
  const stripes = (() => { const c = sheet(256, 128), g = c.getContext('2d'); g.fillStyle = '#ffd21e'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#1a1013'; for (let i = -2; i < 6; i++) { g.beginPath(); g.moveTo(i * 64, 128); g.lineTo(i * 64 + 32, 128); g.lineTo(i * 64 + 96, 0); g.lineTo(i * 64 + 64, 0); g.fill(); } g.globalAlpha = .16; g.fillStyle = '#000'; const rnd = seeded(5); for (let i = 0; i < 90; i++) g.fillRect(rnd() * 256, rnd() * 128, 2 + rnd() * 18, 1 + rnd() * 2); const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; })();
  const plate = add(new Mesh(new BoxGeometry(1, 1, 1), steel('#c9d1d8', .2, { envMapIntensity: 1.35 }))), under = add(new Mesh(new BoxGeometry(1, 1, 1), steel('#39424c', .38))), block = add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ map: stripes, roughness: .5, metalness: .1 }))), deck = add(new Mesh(new BoxGeometry(1, 1, 1), steel('#4a545f', .34)));
  const bolts = add(new InstancedMesh(new CylinderGeometry(.36, .36, .42, 6), steel('#d7dce0', .25), 4)), washers = add(new InstancedMesh(new CylinderGeometry(.52, .52, .1, 20), steel('#8f99a3', .3), 4));
  const collar = add(new Mesh(new CylinderGeometry(1.35, 1.6, 1, 48), steel('#59646f', .3))), ram = add(new Mesh(new CylinderGeometry(1, 1, 60, 48), steel('#eef2f5', .08, { envMapIntensity: 1.5 }))); ram.position.y = 31;
  // The cylinder does not move down with the plate, so the ram is seen sliding out of it.
  const hang = new Group(), paint = new MeshPhysicalMaterial({ color: '#23303c', metalness: .25, roughness: .42, clearcoat: .8, clearcoatRoughness: .22 }); group.add(hang); const barrel = add(new Mesh(new CylinderGeometry(1.9, 1.9, 200, 48), paint), hang); barrel.position.y = 100; const lip = add(new Mesh(new CylinderGeometry(2.25, 2.25, 1.1, 48), steel('#aeb8c1', .24)), hang); lip.position.y = .55; const band = add(new Mesh(new CylinderGeometry(1.96, 1.96, .8, 48), new MeshStandardMaterial({ color: '#ffd21e', roughness: .45 })), hang); band.position.y = 3.1;
  const studs = add(new InstancedMesh(new CylinderGeometry(.2, .2, .34, 6), steel('#e3e7ea', .22), 10), hang), d = new Object3D(); for (let i = 0; i < 10; i++) { d.position.set(Math.cos(i * Math.PI / 5) * 2.02, 1.2, Math.sin(i * Math.PI / 5) * 2.02); d.updateMatrix(); studs.setMatrixAt(i, d.matrix); }
  const dial = (() => { const c = sheet(256, 256), g = c.getContext('2d'); g.fillStyle = '#fffaf4'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.lineWidth = 9; for (let i = 0; i <= 10; i++) { const a = Math.PI * (.75 + i * .15); g.strokeStyle = i > 7 ? '#d2321e' : '#210b15'; g.beginPath(); g.moveTo(128 + Math.cos(a) * 82, 128 + Math.sin(a) * 82); g.lineTo(128 + Math.cos(a) * 106, 128 + Math.sin(a) * 106); g.stroke(); } const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t; })();
  const gauge = new Group(), rim = add(new Mesh(new CylinderGeometry(1.12, 1.12, .5, 40), steel('#d9dee2', .2)), gauge); rim.rotation.x = Math.PI / 2; const face = new Mesh(new CircleGeometry(.95, 40), new MeshBasicMaterial({ map: dial })); face.position.z = .26; const needle = new Mesh(new BoxGeometry(.72, .1, .03), new MeshBasicMaterial({ color: '#d2321e' })); needle.geometry.translate(.28, 0, 0); needle.position.z = .3; gauge.add(face, needle); gauge.position.set(0, 5.4, 2.2); gauge.rotation.x = -.75; hang.add(gauge);

  const box = (m, w, h, d, y) => { m.scale.set(w, h, d); m.position.y = y; }; let W = 0, H = 0; group.visible = false;
  return { group, tall: 5.2,
    // For a chip this big. y = 0 is the underside of the plate.
    size(w, h) { if (Math.abs(w - W) + Math.abs(h - H) < .01) return; W = w; H = h; const r = Math.max(.42, Math.min(1.5, .34 + Math.min(w, h) * .13)); box(plate, w, .55, h, .275); box(under, w * .97, .3, h * .97, .7); box(block, w * .94, 1.05, h * .94, 1.37); box(deck, w * .97, .34, h * .97, 2.06);
      const uv = block.geometry.attributes.uv, side = [h, h, w, w, w, w]; for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) uv.setXY(f * 4 + i, (i % 2 ? 1 : 0) * Math.max(1, Math.round(side[f] / 2.1)), i < 2 ? 1 : 0); uv.needsUpdate = true;
      const bx = w / 2 - Math.min(1, w * .2), bz = h / 2 - Math.min(1, h * .2), b = Math.min(1, Math.min(w, h) * .22); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z], i) => { d.rotation.set(0, i, 0); d.scale.setScalar(b); d.position.set(x * bx, 2.33 + .21 * b, z * bz); d.updateMatrix(); bolts.setMatrixAt(i, d.matrix); d.position.y = 2.26; d.updateMatrix(); washers.setMatrixAt(i, d.matrix); }); bolts.instanceMatrix.needsUpdate = washers.instanceMatrix.needsUpdate = true; bolts.computeBoundingSphere(); washers.computeBoundingSphere();
      collar.scale.set(r, .8, r); collar.position.y = 2.6; ram.scale.set(r, 1, r); hang.scale.set(r, r, r); },
    // How far the cylinder hangs above the plate, and how hard it presses, from 0 to 1.
    set(y, force) { hang.position.y = Math.max(3.4, 21 - y); needle.rotation.z = -Math.PI * (.75 + 1.45 * Math.min(1, force)) ; } };
}
