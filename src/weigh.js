// How much of some files is air: the part Windows could give back with its own compression, without changing a byte.
// It looks at 8 KB pieces, as Windows does, spread evenly over everything. The same code runs in the browser and in test/air.mjs.
// A browser only knows deflate, which packs better than what Windows uses. TABLE and TAIL make up for that: the table Windows puts
// in front of every piece, and the 4 KB blocks a file ends in. How close it comes is measured on every program in air.json.
const PIECE = 8192, TABLE = 256, TAIL = 2048, BLOCK = 4096;
export async function weigh(files, { most = 3000, tick } = {}) {
  const full = files.filter(f => f.size > 0), size = full.reduce((n, f) => n + f.size, 0), all = full.reduce((n, f) => n + Math.ceil(f.size / PIECE), 0), step = Math.max(1, all / most), todo = [];
  let first = 0, next = step / 2; for (const f of full) { const n = Math.ceil(f.size / PIECE); for (; next < first + n; next += step) todo.push([f, Math.floor(next - first) * PIECE]); first += n; }
  let read = 0, packed = 0, lost = 0, done = 0; const count = todo.length;
  await Promise.all(Array.from({ length: 16 }, async () => { for (let job; job = todo.pop();) {
    try {
      const data = await job[0].slice(job[1], job[1] + PIECE).arrayBuffer(), small = await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
      const n = data.byteLength, of = job[0].size; read += n; packed += of <= BLOCK ? n : Math.min(n, small.byteLength + TABLE + TAIL * n / of);
    } catch (e) { if (e instanceof TypeError || e instanceof ReferenceError) throw e; lost++; } // a file that cannot be read is left out
    tick?.(++done / count);
  } }));
  return { files: full.length, size, air: read ? 1 - packed / read : 0, lost };
}
