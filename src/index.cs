// Everything on a drive, in memory. NTFS keeps one table with a line for each file. Reading that table takes seconds; asking Windows about each file takes minutes.
// This only ever reads. Without administrator permission the table is out of reach, and it walks through the folders instead.
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;

sealed unsafe class Index {
  public readonly string Root; public bool Whole; public int Top, Seen; // Whole: from the table, so with everything in it. Top: the line of the root folder.
  int[] parent, name, made, wrote, start, kids, order; byte[] length; long[] size, room; uint[] attr; bool[] squeezed, held; readonly List<char[]> names = new List<char[]>(); long[] total; int[] files;
  // A file can have names in several folders. The first is kept with the file, the others here, sorted by folder.
  struct Other { public int File, Name; public byte Length; } readonly ConcurrentQueue<KeyValuePair<int, Other>> more = new ConcurrentQueue<KeyValuePair<int, Other>>(); int[] where = new int[0]; Other[] others = new Other[0];
  static readonly DateTime Zero = new DateTime(2000, 1, 1, 0, 0, 0, DateTimeKind.Utc); static readonly long ZeroTicks = Zero.ToFileTimeUtc();
  static int Seconds(long t) { return (int)Math.Max(int.MinValue + 1, Math.Min(int.MaxValue, (t - ZeroTicks) / 10000000)); }
  Index(string root) { Root = root.TrimEnd('\\'); }

  public static Index Drive(string letter) {
    var x = new Index(letter); try { if (x.Table()) { x.Whole = true; x.Tree(); return x; } } catch (Exception) { } return null;
  }

  void Room(int n) { parent = new int[n]; name = new int[n]; made = new int[n]; wrote = new int[n]; length = new byte[n]; size = new long[n]; room = new long[n]; attr = new uint[n]; squeezed = new bool[n]; held = new bool[n]; }
  // Names go into blocks of a million letters. Each thread fills its own.
  sealed class Pen { public int Block, At = 1 << 20; public char[] Page; }
  int Write(Pen p, char* s, int n) { if (p.At + n > 1 << 20) { p.Page = new char[1 << 20]; p.At = 0; lock (names) { p.Block = names.Count; names.Add(p.Page); } } for (int i = 0; i < n; i++) p.Page[p.At + i] = s[i]; int at = p.Block << 20 | p.At; p.At += n; return at; }

  bool Table() {
    Win.Flush(Root); long[] about = Win.Volume(Root); if (about == null) return false; int line = (int)about[0]; long cluster = about[1]; var runs = Win.Where(Root + @"\$MFT"); if (runs == null || line < 512 || line > 65536) return false;
    long all = Math.Min(about[2], runs.Where((n, i) => i % 2 == 0).Sum() * cluster) / line; if (all < 24 || all > int.MaxValue / 2) return false; Room((int)all);
    var jobs = new ConcurrentQueue<long[]>(); long first = 0; for (int i = 0; i < runs.Count; i += 2) for (long at = 0, n = runs[i] * cluster; at < n; at += Chunk) { jobs.Enqueue(new[] { runs[i + 1] * cluster + at, Math.Min(Chunk, n - at), first }); first += Math.Min(Chunk, n - at); }
    if (cluster % line != 0 && runs.Count > 2 && runs.Where((n, i) => i % 2 == 0).Any(n => n * cluster % line != 0)) return false; // a line cut in two by a gap in the table: too rare to be worth the code
    bool ok = true; var crew = Enumerable.Range(0, Math.Max(2, Math.Min(6, Environment.ProcessorCount / 2))).Select(k => new Thread(() => { var pen = new Pen(); var b = new byte[Chunk]; try { using (var s = Win.Raw(Root)) { long[] j; while (jobs.TryDequeue(out j)) { s.Position = j[0]; int got = 0, c; while (got < j[1] && (c = s.Read(b, got, (int)j[1] - got)) > 0) got += c; fixed (byte* p = b) for (int at = 0; at + line <= got; at += line) { long n = (j[2] + at) / line; if (n < all) Line(pen, p + at, line, (int)n); } } } } catch (Exception) { ok = false; } }) { IsBackground = true }).ToList();
    foreach (var t in crew) t.Start(); foreach (var t in crew) t.Join(); Top = 5; return ok && length[5] > 0;
  }
  const long Chunk = 4 << 20;

  void Line(Pen pen, byte* r, int line, int me) {
    if (*(uint*)r != 0x454C4946 || (*(ushort*)(r + 22) & 1) == 0) return; int fix = *(ushort*)(r + 4), fixes = *(ushort*)(r + 6); if (fix + fixes * 2 > line || (fixes - 1) * 512 > line) return;
    // The last two bytes of every 512 are kept elsewhere, so that a half written line shows.
    ushort mark = *(ushort*)(r + fix); for (int i = 1; i < fixes; i++) { var end = (ushort*)(r + i * 512 - 2); if (*end != mark) return; *end = *(ushort*)(r + fix + i * 2); }
    long to = *(long*)(r + 32) & 0xFFFFFFFFFFFF; if (to >= parent.Length) return; if (to != 0) me = (int)to; else if ((*(ushort*)(r + 22) & 2) != 0) attr[me] |= 0x10; // a file with a lot to say goes on in another line
    if (me == 8) return; // the list of bad places on the drive, which claims to be as big as the drive
    byte* a = r + *(ushort*)(r + 20), stop = r + Math.Min(line, *(int*)(r + 24)); long takes = 0;
    while (a + 24 <= stop) {
      uint what = *(uint*)a; int n = *(int*)(a + 4); if (what == 0xFFFFFFFF || n < 24 || a + n > stop) break; bool main = what == 0x80 && a[9] == 0;
      if (a[8] != 0) { if (n >= 64 && *(long*)(a + 16) == 0) { long takesNow = (*(ushort*)(a + 12) & 0x80FF) != 0 && n >= 72 ? *(long*)(a + 64) : *(long*)(a + 40); takes += takesNow; if (main) { size[me] = *(long*)(a + 48); held[me] = takesNow > 0; } } }
      else { byte* c = a + *(ushort*)(a + 20); int long_ = *(int*)(a + 16); if (long_ < 0 || c + long_ > a + n) break;
        if (main) size[me] = long_;
        else if (what == 0x10 && long_ >= 36) { made[me] = Seconds(*(long*)c); wrote[me] = Seconds(*(long*)(c + 8)); attr[me] |= *(uint*)(c + 32) & ~0x10u; }
        else if (what == 0x30 && long_ >= 66 && c[65] != 2 && c[64] > 0 && 66 + c[64] * 2 <= long_) { long up = *(long*)c & 0xFFFFFFFFFFFF; if (up > 0 && up < parent.Length) { int at = Write(pen, (char*)(c + 66), c[64]); if (Interlocked.CompareExchange(ref parent[me], (int)up, 0) == 0) { name[me] = at; length[me] = c[64]; } else more.Enqueue(new KeyValuePair<int, Other>((int)up, new Other { File = me, Name = at, Length = c[64] })); } }
        else if (what == 0xC0 && long_ >= 4 && *(uint*)c == 0x80000017) squeezed[me] = true; }
      a += n; }
    if (takes > 0) Interlocked.Add(ref room[me], takes);
  }

  // The slow way, for one folder or for a drive without the table.
  public static Index Walk(string root, Action<int> tell) {
    var x = new Index(root); var found = new List<KeyValuePair<int, Win.Entry>>(); var todo = new ConcurrentStack<KeyValuePair<int, string>>(); todo.Push(new KeyValuePair<int, string>(0, x.Root)); int open = 1;
    var crew = Enumerable.Range(0, Math.Max(4, Math.Min(16, Environment.ProcessorCount))).Select(k => new Thread(() => { KeyValuePair<int, string> d; while (Thread.VolatileRead(ref open) > 0) { if (!todo.TryPop(out d)) { Thread.Sleep(1); continue; } try {
      foreach (var e in Win.List(d.Value)) { if ((e.Attr & 0x400) != 0 && (e.Attr & 0x10) != 0) continue; var f = e; var p = d.Value + "\\" + f.Name; if ((f.Attr & 0x10) != 0) f.Takes = f.Size = 0; else if (f.Takes < f.Size) f.Takes = Math.Max(0, Win.OnDisk(p)); int me; lock (found) { found.Add(new KeyValuePair<int, Win.Entry>(d.Key, f)); me = found.Count; } int seen = Interlocked.Increment(ref x.Seen); if (seen % 4096 == 0) tell(seen); if ((f.Attr & 0x10) != 0) { Interlocked.Increment(ref open); todo.Push(new KeyValuePair<int, string>(me, p)); } } } catch (Exception) { } finally { Interlocked.Decrement(ref open); } } }) { IsBackground = true }).ToList();
    foreach (var t in crew) t.Start(); foreach (var t in crew) t.Join(); x.Room(found.Count + 1); x.Top = 0; x.attr[0] = 0x10; x.length[0] = 1; var pen = new Pen(); fixed (char* dot = ".") x.name[0] = x.Write(pen, dot, 1);
    for (int i = 0; i < found.Count; i++) { var e = found[i].Value; int me = i + 1; x.parent[me] = found[i].Key; x.length[me] = (byte)e.Name.Length; fixed (char* s = e.Name) x.name[me] = x.Write(pen, s, e.Name.Length); x.size[me] = e.Size; x.room[me] = e.Takes; x.attr[me] = e.Attr; x.made[me] = Seconds(e.Made); x.wrote[me] = Seconds(e.Written); }
    x.Tree(); return x;
  }

  // Who is in which folder, and how much is in each folder.
  void Tree() {
    int n = parent.Length; start = new int[n + 1]; Func<int, bool> real = i => length[i] > 0 && i != Top; for (int i = 0; i < n; i++) if (real(i)) start[parent[i] + 1]++; for (int i = 0; i < n; i++) start[i + 1] += start[i];
    kids = new int[start[n]]; var next = new int[n]; Array.Copy(start, next, n); for (int i = 0; i < n; i++) if (real(i)) kids[next[parent[i]]++] = i;
    order = new int[kids.Length + 1]; int end = 1; order[0] = Top; for (int i = 0; i < end; i++) for (int k = start[order[i]]; k < start[order[i] + 1]; k++) order[end++] = kids[k]; Array.Resize(ref order, end);
    total = new long[n]; files = new int[n]; for (int i = end - 1; i >= 0; i--) { int me = order[i]; total[me] += room[me]; bool folder = (attr[me] & 0x10) != 0; if (!folder) files[me]++; if (i > 0) { total[parent[me]] += total[me]; files[parent[me]] += files[me]; } } Seen = files[Top];
    where = more.Select(m => m.Key).ToArray(); others = more.Select(m => m.Value).ToArray(); Array.Sort(where, others);
  }

  public long Takes { get { return total[Top]; } }
  string Name(int i) { return i == Top ? Root : Text(name[i], length[i]); } string Text(int at, int n) { return new string(names[at >> 20], at & 0xFFFFF, n); }
  public string Path(int i) { var s = new StringBuilder(Name(i)); for (int guard = 0; i != Top && guard < 512; guard++) { i = parent[i]; s.Insert(0, Name(i) + "\\"); } return s.ToString(); }
  bool Real(int i) { return i == Top || i > 0 && i < length.Length && length[i] > 0; }

  // Copies this program was still putting in place when the power went out.
  public IEnumerable<KeyValuePair<string, long>> Halves() { for (int i = 0; i < length.Length; i++) if (length[i] > Win.Half.Length && (Name(i).EndsWith(Win.Half, StringComparison.Ordinal) || Name(i).EndsWith(Win.Whole, StringComparison.Ordinal))) yield return new KeyValuePair<string, long>(Path(i), parent[i]); }
  // Files a power cut left marked as squeezed while their old bytes are still there.
  public IEnumerable<KeyValuePair<string, long>> Torn() { for (int i = 0; i < length.Length; i++) if (squeezed[i] && held[i] && length[i] > 0) yield return new KeyValuePair<string, long>(Path(i), i); }

  // The same list Windows would give for a folder. Sizes on the drive are in it, so nobody has to open the files.
  readonly ConcurrentDictionary<string, int> met = new ConcurrentDictionary<string, int>(StringComparer.OrdinalIgnoreCase);
  public int Find(string p) {
    p = p.TrimEnd('\\'); int at; if (p.Equals(Root, StringComparison.OrdinalIgnoreCase)) return Top; if (met.TryGetValue(p, out at)) return at; if (!p.StartsWith(Root + "\\", StringComparison.OrdinalIgnoreCase)) return -1;
    at = Top; foreach (var part in p.Substring(Root.Length + 1).Split('\\')) { int hit = -1; for (int k = start[at]; k < start[at + 1] && hit < 0; k++) if (length[kids[k]] == part.Length && Name(kids[k]).Equals(part, StringComparison.OrdinalIgnoreCase)) hit = kids[k]; if (hit < 0) return -1; at = hit; } return at;
  }
  // 0x40000 in this table: the file carries a note, like the one some virus scanners put on every program. In a list from Windows the same number means "not here, but in
  // the cloud", and such a file is left alone.
  public List<Win.Entry> List(string d) {
    int at = Find(d); if (at < 0) return null; var list = new List<Win.Entry>(start[at + 1] - start[at]); for (int k = start[at]; k < start[at + 1]; k++) { int i = kids[k]; var e = One(i, Name(i)); list.Add(e); if ((e.Attr & 0x10) != 0) met[d + "\\" + e.Name] = i; }
    int o = Array.BinarySearch(where, at); while (o > 0 && where[o - 1] == at) o--; for (; o >= 0 && o < where.Length && where[o] == at; o++) list.Add(One(others[o].File, Text(others[o].Name, others[o].Length))); return list;
  }
  Win.Entry One(int i, string called) { return new Win.Entry { Name = called, Id = i, Size = size[i], Takes = room[i], Real = room[i], Written = ZeroTicks + wrote[i] * 10000000L, Made = ZeroTicks + made[i] * 10000000L, Attr = attr[i] & ~(squeezed[i] ? 0x40600u : 0x40000u) }; }

  // What is in this folder, and how much of it is new, or has this in its name?
  sealed class Asked { public string Key; public long[] Hot; public int[] Hits; public bool[] In; }
  Asked last;
  Asked Ask(int days, string text) {
    var key = days + " " + text; var was = last; if (was != null && was.Key == key) return was; int n = length.Length, now = Seconds(DateTime.UtcNow.ToFileTimeUtc()), from = now - days * 86400; var x = new Asked { Key = key, Hot = new long[n], Hits = new int[n], In = new bool[n] };
    bool word = text != ""; var small = text.ToLowerInvariant(); var big = text.ToUpperInvariant();
    if (word) Parallel(order.Length, i => { int me = order[i]; int len = length[me], w = small.Length; if (me == Top || len < w) return; var b = names[name[me] >> 20]; int at = name[me] & 0xFFFFF; for (int j = 0; j <= len - w; j++) { int k = 0; while (k < w && (b[at + j + k] == small[k] || b[at + j + k] == big[k])) k++; if (k == w) { x.In[me] = true; return; } } });
    for (int i = 1; i < order.Length; i++) { int me = order[i]; if (word) { if (x.In[parent[me]]) x.In[me] = true; } else if ((attr[me] & 0x10) == 0) x.In[me] = made[me] >= from && made[me] <= now + 86400 || wrote[me] >= from && wrote[me] <= now + 86400; }
    for (int i = order.Length - 1; i >= 0; i--) { int me = order[i]; if (x.In[me]) { x.Hot[me] += room[me]; if ((attr[me] & 0x10) == 0) x.Hits[me]++; } if (i > 0) { x.Hot[parent[me]] += x.Hot[me]; x.Hits[parent[me]] += x.Hits[me]; } }
    return last = x;
  }
  static void Parallel(int n, Action<int> work) { int at = 0; var crew = Enumerable.Range(0, Math.Max(1, Math.Min(8, Environment.ProcessorCount))).Select(k => new Thread(() => { while (true) { int from = Interlocked.Add(ref at, 16384) - 16384; if (from >= n) return; for (int i = from, to = Math.Min(n, from + 16384); i < to; i++) work(i); } }) { IsBackground = true }).ToList(); foreach (var t in crew) t.Start(); foreach (var t in crew) t.Join(); }

  public object See(int at, int days, string text) {
    if (!Real(at)) at = Top; text = text.Trim(); bool asked = days > 0 || text != ""; Asked x = null; if (asked) lock (order) x = Ask(days, text);
    var all = new List<int>(); for (int k = start[at]; k < start[at + 1]; k++) all.Add(kids[k]); all.Sort((a, b) => total[b].CompareTo(total[a])); var shown = all.Take(60).Where(i => total[i] > total[at] / 400).ToList(); if (asked) shown = shown.Union(all.Where(i => x.Hot[i] > 0).OrderByDescending(i => x.Hot[i]).Take(6)).ToList(); var ids = new HashSet<int>(shown); long rest = 0, restHot = 0; int others = 0; foreach (var i in all) if (!ids.Contains(i)) { others++; rest += total[i]; if (asked) restHot += x.Hot[i]; }
    var up = new List<object>(); for (int i = at, guard = 0; i != Top && guard < 512; guard++) { i = parent[i]; up.Insert(0, new { id = i, name = Name(i) }); }
    // The biggest answers. If a folder has the word in its name, the folder is the answer, not each file in it.
    var best = new List<int>(); if (asked) { foreach (int i in order) { bool folder = (attr[i] & 0x10) != 0; if (!x.In[i] || i == at || (text == "" ? folder : x.In[parent[i]])) continue; long v = total[i]; if (best.Count == 8 && v <= total[best[7]]) continue; int p = i, guard = 0; while (p != at && p != Top && guard++ < 512) p = parent[p]; if (p != at) continue; int put = best.FindIndex(b => total[b] < v); best.Insert(put < 0 ? best.Count : put, i); if (best.Count > 8) best.RemoveAt(8); } }
    // The biggest things in a folder, and the rest as one, to draw on its lid.
    Func<int, long[]> lid = i => { if ((attr[i] & 0x10) == 0 || start[i + 1] == start[i]) return null; var l = new List<long>(); for (int k = start[i]; k < start[i + 1]; k++) if (total[kids[k]] > total[i] / 400) l.Add(total[kids[k]]); l.Sort(); l.Reverse(); if (l.Count > 24) l.RemoveRange(24, l.Count - 24); long left = total[i] - l.Sum(); if (left > total[i] / 400) l.Add(left); return l.ToArray(); };
    return new { id = at, top = at == Top, whole = Whole, name = Name(at), path = Path(at), up, room = total[at], files = files[at], hot = asked ? x.Hot[at] : 0, hits = asked ? x.Hits[at] : 0, rest, restHot, others, items = shown.Select(i => new { id = i, name = Name(i), room = total[i], files = files[i], folder = (attr[i] & 0x10) != 0, hot = asked ? x.Hot[i] : 0, lid = lid(i) }), best = best.Select(i => new { id = i, name = Name(i), path = Path(i), room = total[i], folder = (attr[i] & 0x10) != 0, up = parent[i] }) };
  }
}
