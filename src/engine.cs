// Download More SSD: the part that works on the disk.
// Windows can keep a program squeezed and unpack it in memory while it is being read (WofUtil.dll, the same thing
// `compact /exe` uses). This finds programs, estimates what that would free, and asks Windows to do it, file by file.
// Nothing here deletes, moves or renames a file of yours, and nothing here goes on the internet.
// Written for the C# compiler that is already inside Windows: run build.cmd.
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Win32;

static class Win {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateFileW(string name, uint access, uint share, IntPtr sec, uint how, uint flags, IntPtr template);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern uint GetCompressedFileSizeW(string name, out uint high);
  [DllImport("kernel32.dll", SetLastError = true)] static extern unsafe bool DeviceIoControl(IntPtr h, uint code, IntPtr a, int al, IntPtr b, int bl, out int got, NativeOverlapped* o);
  [DllImport("kernel32.dll")] static extern bool CancelIo(IntPtr h);
  [DllImport("kernel32.dll")] static extern unsafe bool GetOverlappedResult(IntPtr h, NativeOverlapped* o, out int got, bool wait);
  [DllImport("kernel32.dll", SetLastError = true)] static extern unsafe bool GetFileInformationByHandleEx(IntPtr h, int what, byte* to, int length);
  [DllImport("WofUtil.dll")] static extern int WofSetFileDataLocation(IntPtr h, uint provider, ref Wof how, uint length);
  [DllImport("ntdll.dll")] static extern int RtlGetCompressionWorkSpaceSize(ushort format, out uint work, out uint fragment);
  [DllImport("ntdll.dll")] static extern unsafe int RtlCompressBuffer(ushort format, byte* from, int length, byte[] to, int room, int chunk, out int size, byte[] work);
  [StructLayout(LayoutKind.Sequential)] struct Wof { public uint Algorithm, Flags; }
  const uint Look = 0x80, Backup = 0x02000000; static readonly IntPtr None = (IntPtr)(-1);
  static string Long(string p) { return p.StartsWith(@"\\") ? p : @"\\?\" + p; }
  static IntPtr Open(string p) { return CreateFileW(Long(p), Look, 7, IntPtr.Zero, 3, Backup, IntPtr.Zero); }

  public static long OnDisk(string p) { uint high, low = GetCompressedFileSizeW(Long(p), out high); if (low == 0xFFFFFFFF && Marshal.GetLastWin32Error() != 0) return -1; return Round(((long)high << 32) + low); }
  public static long Round(long n) { return (n + 4095) / 4096 * 4096; }

  // Two questions before a file is touched, asked the way virus scanners and backup programs ask (an "oplock"), without opening it for reading.
  // 1. Is somebody writing to it through memory? Then hands off: what they write next could be lost.
  // 2. Does anybody have it open? Then only go on if nobody can write to it. A running program is fine, a file being written is not.
  static unsafe IntPtr Hold(string p) {
    var h = CreateFileW(Long(p), Look, 7, IntPtr.Zero, 3, Backup | 0x40000000, IntPtr.Zero); if (h == None) return None; bool unwritten, unopened;
    try { var ask = stackalloc uint[3]; ask[0] = 12u << 16 | 1; ask[1] = 1; ask[2] = 1; var told = stackalloc uint[6]; unwritten = Granted(h, 0x90240, (IntPtr)ask, 12, (IntPtr)told, 24); unopened = Granted(h, 0x9005C, IntPtr.Zero, 0, IntPtr.Zero, 0); } finally { CloseHandle(h); }
    return !unwritten ? None : unopened ? Open(p) : CreateFileW(Long(p), 1, 5, IntPtr.Zero, 3, Backup, IntPtr.Zero);
  }
  static unsafe bool Granted(IntPtr h, uint what, IntPtr ask, int al, IntPtr told, int tl) { var o = new NativeOverlapped(); int n; if (DeviceIoControl(h, what, ask, al, told, tl, out n, &o) || Marshal.GetLastWin32Error() != 997) return false; CancelIo(h); GetOverlappedResult(h, &o, out n, true); return true; }

  // XPRESS with 8 KB pieces. LZX is smaller still, but reads from it were less than half as fast.
  public const int NoGain = unchecked((int)0x80070158);
  public static int Squeeze(string p) { var h = Hold(p); if (h == None) return 32; try { var how = new Wof { Algorithm = 2 }; return WofSetFileDataLocation(h, 2, ref how, 8); } finally { CloseHandle(h); } }
  public static unsafe bool PutBack(string p) { var h = Hold(p); if (h == None) return false; try { int got; return DeviceIoControl(h, 0x90314, IntPtr.Zero, 0, IntPtr.Zero, 0, out got, null); } finally { CloseHandle(h); } }

  // Windows marks a file as squeezed first, writes the squeezed copy next, and lets go of the old bytes last. If the power fails in between, the file
  // cannot be read any more, or Windows even says that it does not exist. The same happens with Windows' own command. But the old bytes are all still on the
  // drive, so this fetches them from there and writes them into the file again: the same file, so its other names, its permissions and its date stay.
  // 0: nothing wrong with it. 1: it was broken and is whole again. 2: it is broken and could not be mended.
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool GetDiskFreeSpaceW(string root, out uint sectors, out uint bytes, out uint free, out uint total);
  public static unsafe int Mend(string p, long id, bool ours) {
    IntPtr h; for (int i = 0; ; i++) { h = Open(p); if (h != None) break; if (Marshal.GetLastWin32Error() != 2 || !List(Path.GetDirectoryName(p)).Any(e => e.Name == Path.GetFileName(p))) return 0; if (i == 12) break; Thread.Sleep(250); }
    bool gone = h == None, reads = false; int got; byte[] part = null; // gone: its folder has it, and yet "it does not exist"
    if (!gone) {
      try { var about = stackalloc byte[64]; if (!DeviceIoControl(h, 0x90310, IntPtr.Zero, 0, (IntPtr)about, 64, out got, null)) return 0; } finally { CloseHandle(h); }
      var runs = Where(p); if (runs == null || !runs.Where((x, i) => i % 2 == 1 && x >= 0).Any()) return 0; // the old bytes are gone, so it was squeezed to the end
      part = new byte[1 << 20];
      // Somebody may have it open. A tool that is squeezing it right now keeps others out, so it does not count as broken. A virus scanner lets go after a moment.
      for (int i = 0; ; i++) { h = CreateFileW(Long(p), 0x10000, 0, IntPtr.Zero, 3, Backup, IntPtr.Zero); if (h != None) { CloseHandle(h); break; } if (!Unreadable(p, part)) return 0; if (i == 60) return 2; Thread.Sleep(250); }
      // Now and then it can be read, but part of the squeezed copy was never written and comes back as zeros. This program leaves alone what changed in the last
      // hour, so in the folders it was working on the old bytes are the right ones.
      reads = !Unreadable(p, part); if (reads && !ours) return 0; }
    part = part ?? new byte[1 << 20]; int lost = reads ? 0 : 2; string copy = Long(p) + Half, whole = Long(p) + Whole; var folder = Folder(p); if (folder == None) return lost; try {
      var old = Known(p, id, Number(folder)); uint sectors, bytes, free, total; if (old == null || !GetDiskFreeSpaceW(p.Substring(0, 3), out sectors, out bytes, out free, out total)) return lost; long cluster = (long)sectors * bytes, left = old[1];
      if (reads && old[2] < old[1]) return 0; // cut off while it was being put back: then the squeezed copy is the good one, and the other is not finished
      Remove(copy); using (var from = Raw(p.Substring(0, 2))) using (var to = Stream(copy, 1, 0x40000000, 0)) {
        for (int i = 4; i < old.Count && left > 0; i += 2) { if (old[i + 1] < 0) return lost; from.Position = old[i + 1] * cluster; for (long n = old[i] * cluster; n > 0 && left > 0; n -= got) { got = from.Read(part, 0, (int)Math.Min(n, part.Length)); if (got <= 0) return lost; to.Write(part, 0, (int)Math.Min(got, left)); left -= Math.Min(got, left); } }
        if (left > 0) return lost; if (old[2] < old[1]) { to.SetLength(old[2]); to.SetLength(old[1]); } to.Flush(true); } // what was never written reads as zeros, whatever lies there on the drive
      if (reads && Engine.Print(copy).Split(' ')[1] == Engine.Print(Long(p)).Split(' ')[1]) return 0;
      Remove(whole); File.SetLastWriteTimeUtc(copy, DateTime.FromFileTimeUtc(old[3])); File.Move(copy, whole); lost = 2; return Pour(whole, p, old[3], (uint)old[0] & 0x27);
    } catch { return lost; } finally { Remove(copy); CloseHandle(folder); }
  }
  // The copy is on the drive to its last byte before the file itself is touched. While that is being written it carries a date no file has. So if the power goes
  // out again, the next look knows what to finish, and does not write over a program that was installed again in the meantime.
  public const string Half = ".more-ssd-half", Whole = ".more-ssd-whole"; static readonly DateTime Unfinished = new DateTime(1980, 1, 1, 0, 0, 1, DateTimeKind.Utc);
  static int Pour(string whole, string p, long date, uint attr) {
    using (var from = Stream(whole, 3, 0x80000000, 1)) {
      using (var me = System.Security.Principal.WindowsIdentity.GetCurrent()) if (!from.GetAccessControl().GetOwner(typeof(System.Security.Principal.SecurityIdentifier)).Equals(me.Owner)) return 2; // not made by this program: somebody else put it there
      if ((attr & 1) != 0) { var was = CreateFileW(Long(p), 0x100, 7, IntPtr.Zero, 3, Backup | Self, IntPtr.Zero); if (was != None) { Dress(was, 0, 0x80); CloseHandle(was); } }
      IntPtr h; for (int i = 0; ; i++) { h = CreateFileW(Long(p), 0xC0000000, 0, IntPtr.Zero, 2, attr & 0x26 | Self, IntPtr.Zero); if (h != None) break; int why = Marshal.GetLastWin32Error(); if (why == 5 && (attr & 1) != 0) { from.Close(); return Over(whole, Long(p), attr) ? 1 : 2; } if (why != 32 || i == 20) return 2; Thread.Sleep(250); }
      using (var to = new FileStream(new Microsoft.Win32.SafeHandles.SafeFileHandle(h, true), FileAccess.ReadWrite, 1)) { Dress(h, Unfinished.ToFileTimeUtc(), attr & 0x26 | 0x80); from.CopyTo(to, 1 << 20); to.Flush(true); Dress(h, date, attr | 0x80); to.Flush(true); } }
    Remove(whole); return 1;
  }
  // This runs with the rights of an administrator, also in folders where others may write. So the folder is held while it works, a link in the place of a file is
  // never followed (Self), and Known makes sure that this is the folder and the file that the drive means.
  const uint Self = 0x00200000; [DllImport("kernel32.dll")] static extern unsafe bool GetFileInformationByHandle(IntPtr h, uint* about);
  static IntPtr Folder(string p) { return CreateFileW(Long(Path.GetDirectoryName(p)), 1, 3, IntPtr.Zero, 3, Backup, IntPtr.Zero); }
  static unsafe long Number(IntPtr h) { var about = stackalloc uint[13]; return GetFileInformationByHandle(h, about) ? ((long)about[11] << 32 | about[12]) & 0xFFFFFFFFFFFF : -1; }
  static FileStream Stream(string p, uint how, uint access, uint share) { var h = CreateFileW(p, access, share, IntPtr.Zero, how, Self | 0x80, IntPtr.Zero); if (h == None) throw new IOException(); return new FileStream(new Microsoft.Win32.SafeHandles.SafeFileHandle(h, true), access == 0x80000000 ? FileAccess.Read : FileAccess.Write, 1); }
  // Its date and its attributes, through the open file itself.
  [DllImport("kernel32.dll")] static extern bool SetFileInformationByHandle(IntPtr h, int what, byte[] how, int length);
  static void Dress(IntPtr h, long date, uint attr) { var how = new byte[40]; BitConverter.GetBytes(date).CopyTo(how, 16); BitConverter.GetBytes((attr & 0x7F) != 0 ? attr & 0x7F : 0x80).CopyTo(how, 32); if (!SetFileInformationByHandle(h, 0, how, 40)) throw new IOException(); }
  // Read-only, and it "does not exist": Windows lets nobody write to that or change it, but another file may take its place.
  static bool Over(string from, string to, uint attr) { var name = System.Text.Encoding.Unicode.GetBytes(to); var how = new byte[22 + name.Length]; how[0] = 1 | 2 | 0x40; BitConverter.GetBytes(name.Length).CopyTo(how, 16); name.CopyTo(how, 20); var h = CreateFileW(from, 0x10100, 7, IntPtr.Zero, 3, Backup | Self, IntPtr.Zero); if (h == None) return false; try { if (!SetFileInformationByHandle(h, 22, how, how.Length)) return false; Dress(h, 0, attr); return true; } finally { CloseHandle(h); } }
  static void Remove(string p) { try { File.Delete(p); } catch { } }
  // A copy that was left behind, and the number of its folder. If its file was not touched yet, Mend starts over.
  public static int Finish(string copy, long inside) {
    var p = copy.Substring(0, copy.LastIndexOf(".more-ssd-", StringComparison.Ordinal)); var folder = Folder(p); if (folder == None) return 0; try { if (Number(folder) != inside) return 0; var f = new FileInfo(Long(p));
      if (copy.EndsWith(Whole, StringComparison.Ordinal) && f.Exists && (f.Attributes & FileAttributes.ReparsePoint) == 0 && (f.Length == 0 || f.LastWriteTimeUtc == Unfinished)) return Pour(Long(copy), p, File.GetLastWriteTimeUtc(Long(copy)).ToFileTimeUtc(), (uint)f.Attributes & 0x27); Remove(Long(copy)); return 0; } catch { return 2; } finally { CloseHandle(folder); } }
  // What the drive knows about a file, asked by its number, because a broken one may not open: attributes, size, how much of that was ever written, date, and
  // then where its bytes are, in pairs: how many clusters, and from which one on. Only for a file that carries the mark, and is not packed or locked by Windows in
  // another way, because then its bytes on the drive are not its contents. Needs an administrator.
  static unsafe List<long> Known(string p, long id, long inside) {
    var h = CreateFileW(@"\\.\" + p.Substring(0, 2), 0x80000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero); if (h == None) return null; const long Mask = 0xFFFFFFFFFFFF; id &= Mask;
    try { int got; var ask = stackalloc long[4]; ask[0] = 1 | 0x209FL << 32; ask[1] = 2; ask[2] = id; ask[3] = id | ~Mask; var room = new byte[4 << 20]; fixed (byte* b = room) {
        if (!DeviceIoControl(h, 0x90277, (IntPtr)ask, 32, (IntPtr)b, room.Length, out got, null) || got < 56 || *(int*)b == 0) return null; byte* f = b + *(int*)(b + 4), name = f + *(int*)(f + 24), s = f + *(int*)(f + 28); if ((*(long*)(f + 16) & Mask) != id || name == f || s == f) return null;
        while ((*(long*)(name + 8) & Mask) != inside || !string.Equals(new string((char*)(name + 24), 0, *(int*)(name + 16) / 2), Path.GetFileName(p), StringComparison.OrdinalIgnoreCase)) { if (*(int*)name == 0) return null; name += *(int*)name; }
        while (*(int*)(s + 36) != 0x80 || *(int*)(s + 44) != 0) { if (*(int*)(s + 4) == 0) return null; s += *(int*)(s + 4); }
        if (*(int*)(s + 12) == 0 || *(int*)(s + 32) == 0 || *(int*)(f + 32) == 0 || (*(int*)(f + 12) & 0x4C00) != 0x400) return null; byte* e = s + *(int*)(s + 12); var all = new List<long> { *(uint*)(f + 12), *(long*)(s + 24), *(long*)(s + *(int*)(s + 32) + 16), *(long*)(f + *(int*)(f + 32) + 16) };
        long at = *(long*)(e + 16); for (int i = 0; i < *(int*)(e + 8); at = *(long*)(e + 24 + 16 * i++)) { all.Add(*(long*)(e + 24 + 16 * i) - at); all.Add(*(long*)(e + 32 + 16 * i)); } return all; } } finally { CloseHandle(h); }
  }
  // There is a whole list of errors for a squeezed file that is not all there, and Windows adds to it. So it is any error but the ones that have nothing to do with it:
  // the file is gone (Mend has looked at that), not allowed, in use, or held back by a virus scanner.
  static bool Unreadable(string p, byte[] part) { try { using (var s = new FileStream(Long(p), FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 1)) while (s.Read(part, 0, part.Length) > 0) { } return false; } catch (Exception e) { return !new[] { 2, 3, 5, 32, 33, 225, 226 }.Contains(Marshal.GetHRForException(e) & 0xFFFF); } }
  // Where a file lies on the drive, in pairs: how many clusters, and from which one on.
  public static unsafe List<long> Where(string p) {
    var h = Open(p); if (h == None) return null; var runs = new List<long>(); int got; try { var list = new long[8192]; long from = 0; fixed (long* l = list) for (bool all = false; !all;) { all = DeviceIoControl(h, 0x90073, (IntPtr)(&from), 8, (IntPtr)l, 65536, out got, null); if (!all && Marshal.GetLastWin32Error() != 234) break; long at = l[1]; for (int i = 0, n = *(int*)l; i < n; at = l[2 + 2 * i++]) { runs.Add(l[2 + 2 * i] - at); runs.Add(l[3 + 2 * i]); } from = at; } return runs; } finally { CloseHandle(h); }
  }
  // The drive itself, to read from only. Needs an administrator.
  public static FileStream Raw(string drive) { var h = CreateFileW(@"\\.\" + drive, 0x80000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero); if (h == None) throw new IOException("The drive cannot be read."); return new FileStream(new Microsoft.Win32.SafeHandles.SafeFileHandle(h, true), FileAccess.Read, 1); }
  // What Windows still holds in memory is not on the drive yet, and reading the drive itself would miss it. So Windows has to write it down first.
  [DllImport("kernel32.dll")] static extern bool FlushFileBuffers(IntPtr h);
  public static void Flush(string drive) { var h = CreateFileW(@"\\.\" + drive, 0x40000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero); if (h != None) try { FlushFileBuffers(h); } finally { CloseHandle(h); } }
  // How long a line of its table is, how big a cluster, and how long the table.
  public static unsafe long[] Volume(string drive) { var h = CreateFileW(@"\\.\" + drive, 0x80000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero); if (h == None) return null; try { var b = stackalloc byte[128]; int got; return DeviceIoControl(h, 0x90064, IntPtr.Zero, 0, (IntPtr)b, 128, out got, null) && got >= 96 ? new long[] { *(int*)(b + 48), *(int*)(b + 44), *(long*)(b + 56) } : null; } finally { CloseHandle(h); } }

  [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint how);
  public static void Awake(bool on) { SetThreadExecutionState(on ? 0x80000001 : 0x80000000); } // no falling asleep half way

  // Reads a folder's list, sizes and all, without opening the files in it. Opening each one wakes the virus scanner: 40 times slower.
  public struct Entry { public string Name; public long Made, Written, Size, Takes, Id, Real; public uint Attr; } // Real: what it takes on the drive, if that is known, or -1
  public static unsafe List<Entry> List(string d) {
    var list = new List<Entry>(); var h = CreateFileW(Long(d), 1, 7, IntPtr.Zero, 3, Backup, IntPtr.Zero); if (h == None) return list; var room = new byte[65536];
    try { fixed (byte* b = room) while (GetFileInformationByHandleEx(h, 10, b, room.Length)) for (byte* e = b; ; e += *(uint*)e) { var n = new string((char*)(e + 104), 0, *(int*)(e + 60) / 2); if (n != "." && n != "..") list.Add(new Entry { Name = n, Real = -1, Made = *(long*)(e + 8), Written = *(long*)(e + 24), Size = *(long*)(e + 40), Takes = *(long*)(e + 48), Attr = *(uint*)(e + 56), Id = *(long*)(e + 96) }); if (*(uint*)e == 0) break; } } finally { CloseHandle(h); } return list;
  }

  // How big would these bytes be? The same method, the same 8 KB pieces, in memory only.
  [ThreadStatic] static byte[] work;
  public static unsafe int Try(byte[] b, int length) {
    const ushort Huff = 4; if (work == null) { uint w, f; RtlGetCompressionWorkSpaceSize(Huff, out w, out f); work = new byte[w]; }
    var to = new byte[16384]; int sum = 0; fixed (byte* at = b) for (int i = 0; i < length; i += 8192) { int n = Math.Min(8192, length - i), size; sum += RtlCompressBuffer(Huff, at + i, n, to, to.Length, 4096, out size, work) == 0 ? Math.Min(n, size) : n; } return sum;
  }
}

class Item {
  public int Id; public string Name, Kind, Why = ""; public List<string> Roots = new List<string>(); public List<KeyValuePair<string, long>> Files = new List<KeyValuePair<string, long>>();
  public long Size, Save, Got, Worked, Done, Kept; public string State = "";   // Size and Save: what can still be squeezed. Kept: what the finished files take now. Done: room already freed.
  public bool Streams; // lets the graphics card read the disk directly, as some new games do
}

class Engine {
  // Already small, or written to all the time, or needed before Windows is up.
  static readonly HashSet<string> Leave = new HashSet<string>((".7z .aac .ace .apk .appx .arc .arj .asar.unpacked .avi .avif .br .bz2 .cab .conda .crate .db .db3 .dbf .edb .epub .flac .gguf .gif .gz .heic .ibd .img .iso .jar .jpeg .jpg .jxl .kdbx .ldb .ldf .log .lz4 .lzma .m4a .m4v .mdf .mkv .mov .mp3 .mp4 .mpeg .mpg .msi .msix .msu .ndf .nupkg .ogg .opus .ost .pack .pak.zst .pcap .pdf .png .pst .qcow2 .rar .safetensors .sqlite .sqlite3 .swm .sys .tbz2 .tgz .tif .tiff .txz .usm .vdi .vhd .vhdx .vmdk .vscdb .wal .webm .webp .whl .wim .wma .wmv .woff .woff2 .xz .zip .zst").Split(' '), StringComparer.OrdinalIgnoreCase);
  static readonly HashSet<string> NeverIn = new HashSet<string>(("User Data|Cache|Caches|Code Cache|GPUCache|CachedData|Crashpad|Temp|tmp|Logs|log|WindowsApps|ModifiableWindowsApps|WindowsPowerShell|Riot Vanguard|EasyAntiCheat|EasyAntiCheat_EOS|BattlEye|$RECYCLE.BIN|System Volume Information").Split('|'), StringComparer.OrdinalIgnoreCase);
  static readonly Regex Guard = new Regex(@"^(Windows Defender|Microsoft Defender|Windows Security|Windows NT|Windows Mail|Windows Photo|Windows Portable|Windows Sidebar|Avast|AVG|Avira|Bitdefender|ESET|Kaspersky|McAfee|Norton|Symantec|Sophos|CrowdStrike|SentinelOne|Malwarebytes|Trend Micro)", RegexOptions.IgnoreCase);

  public readonly List<Item> Items = new List<Item>(); public string Phase = "look", Now = ""; public long Seen, Failed, Busy; public volatile bool Stop; public DateTime Began, Ended;
  readonly HashSet<string> roots = new HashSet<string>(StringComparer.OrdinalIgnoreCase); readonly ConcurrentDictionary<ulong, byte> twins = new ConcurrentDictionary<ulong, byte>(); int ids;
  static readonly string Home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), Local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Roam = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), Data = Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData);

  static IEnumerable<string> In(string d) { try { return Directory.GetDirectories(d).Where(x => (File.GetAttributes(x) & FileAttributes.ReparsePoint) == 0); } catch { return new string[0]; } }

  // Windows itself, whole drives and the folders with a person's own things in them are refused, also when picked by hand.
  public static string Refuse(string p) {
    try { p = Path.GetFullPath(p).TrimEnd('\\'); } catch { return "That is not a folder."; }
    if (!Directory.Exists(p)) return "That is not a folder."; if (p.Length <= 3 || p.StartsWith(@"\\")) return "Pick a folder, not a whole drive.";
    if ((File.GetAttributes(p) & FileAttributes.ReparsePoint) != 0) return "That folder is only a link to another place.";
    var win = Environment.GetFolderPath(Environment.SpecialFolder.Windows); if (Inside(p, win) || Inside(win, p)) return "Windows' own folder is left alone.";
    if (Inside(Home, p) || Inside(Local, p) || Inside(Roam, p) || Data.Equals(p, StringComparison.OrdinalIgnoreCase)) return "That holds much more than programs. Pick a folder inside it.";
    try { if (new DriveInfo(p.Substring(0, 1)).DriveFormat != "NTFS") return "Only drives with the NTFS format can do this."; } catch { return "That drive cannot be read."; } return null;
  }
  static string Ext(string n) { int i = n.LastIndexOf('.'); return i < 0 ? "" : n.Substring(i); }
  static bool Inside(string p, string of) { return (p + "\\").StartsWith(of.TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase); }

  void Add(string path, string kind, string name = null) {
    if (string.IsNullOrEmpty(path)) return; path = path.Replace('/', '\\').TrimEnd('\\'); if (Refuse(path) != null) return; var leaf = Path.GetFileName(path); if (NeverIn.Contains(leaf) || Guard.IsMatch(leaf)) return;
    lock (Items) { if (!roots.Add(path)) return; var it = new Item { Id = ++ids, Name = name ?? leaf, Kind = kind }; it.Roots.Add(path); Items.Add(it); }
  }

  void Find() {
    foreach (var lib in SteamLibraries()) foreach (var g in In(Path.Combine(lib, @"steamapps\common"))) Add(g, "game");
    try { foreach (var f in Directory.GetFiles(Path.Combine(Data, @"Epic\EpicGamesLauncher\Data\Manifests"), "*.item")) { var m = Regex.Match(File.ReadAllText(f), "\"InstallLocation\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)+)\""); if (m.Success) Add(Regex.Unescape(m.Groups[1].Value), "game"); } } catch { }
    foreach (var d in DriveInfo.GetDrives().Where(x => x.DriveType == DriveType.Fixed && x.IsReady)) foreach (var shelf in new[] { "Riot Games", "Epic Games", "GOG Games", "EA Games", "Games" }) foreach (var g in In(d.Name + shelf)) Add(g, "game");
    foreach (var p in new[] { Environment.GetEnvironmentVariable("ProgramW6432"), Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86) }) {
      if (string.IsNullOrEmpty(p)) continue; foreach (var shelf in new[] { "Epic Games", "EA Games", "Origin Games", "GOG Galaxy\\Games", "Ubisoft\\Ubisoft Game Launcher\\games", "Rockstar Games" }) foreach (var g in In(Path.Combine(p, shelf))) Add(g, "game"); foreach (var a in In(p)) Add(a, "app"); }
    foreach (var a in In(Path.Combine(Local, "Programs"))) Add(a, "app");
    foreach (var a in In(Local)) if (HasProgram(a)) Add(a, "app"); foreach (var a in In(Roam)) if (HasProgram(a)) Add(a, "app");
    foreach (var t in "anaconda3 miniconda3 miniforge3 mambaforge .rustup .cargo\\bin .cargo\\registry\\src .gradle .nuget\\packages .vscode\\extensions .cursor\\extensions .windsurf\\extensions .pyenv .conda go\\pkg\\mod scoop\\apps flutter".Split(' ')) Add(Path.Combine(Home, t), "tool", Tidy(t));
    foreach (var t in new[] { @"Android\Sdk", "ms-playwright", "pnpm", "uv", "Yarn" }) Add(Path.Combine(Local, t), "tool", t == @"Android\Sdk" ? "Android SDK" : t); foreach (var t in new[] { "npm", "Python", "nvm", "uv" }) Add(Path.Combine(Roam, t), "tool"); Add(Path.Combine(Data, "chocolatey"), "tool");
  }
  static string Tidy(string t) { switch (t) { case ".vscode\\extensions": return "VS Code extensions"; case ".cursor\\extensions": return "Cursor extensions"; case ".windsurf\\extensions": return "Windsurf extensions"; case ".rustup": return "Rust"; case ".cargo\\bin": return "Cargo programs"; case ".cargo\\registry\\src": return "Cargo sources"; case ".nuget\\packages": return "NuGet packages"; case "go\\pkg\\mod": return "Go modules"; case "scoop\\apps": return "Scoop apps"; default: return t.TrimStart('.'); } }
  static bool HasProgram(string d) { var n = Path.GetFileName(d); if (NeverIn.Contains(n) || n == "Programs" || n == "Packages" || n == "Microsoft" || n == "Google" || n == "Temp") return false; try { return Directory.EnumerateFiles(d, "*.exe").Any() || In(d).Take(40).Any(x => { try { return Directory.EnumerateFiles(x, "*.exe").Any(); } catch { return false; } }); } catch { return false; } }
  static IEnumerable<string> SteamLibraries() {
    var list = new List<string>(); try { using (var k = Registry.CurrentUser.OpenSubKey(@"Software\Valve\Steam")) { var s = k == null ? null : k.GetValue("SteamPath") as string; if (s != null) { list.Add(s); foreach (Match m in Regex.Matches(File.ReadAllText(Path.Combine(s, @"steamapps\libraryfolders.vdf")), "\"path\"\\s*\"([^\"]+)\"")) list.Add(m.Groups[1].Value.Replace(@"\\", @"\")); } } } catch { }
    return list.Select(x => x.Replace('/', '\\').TrimEnd('\\')).Distinct(StringComparer.OrdinalIgnoreCase);
  }

  static int Hands { get { return Math.Max(2, Math.Min(8, Environment.ProcessorCount / 2)); } }
  static Thread[] Hire(int n, ThreadStart work) { var all = Enumerable.Range(0, n).Select(i => new Thread(work) { IsBackground = true }).ToArray(); foreach (var t in all) t.Start(); return all; }
  // One hand in four starts from the other end, with the small files: a big one can take minutes, and the numbers should keep moving.
  static void Share<T>(IEnumerable<T> list, Action<T> work) { var all = list.ToArray(); int head = 0, tail = all.Length, hired = 0; foreach (var t in Hire(Hands, () => { bool small = Interlocked.Increment(ref hired) % 4 == 0; while (true) { T x; lock (all) { if (head >= tail) return; x = all[small ? --tail : head++]; } work(x); } })) t.Join(); }

  // kept: only these programs, without anybody there, and nothing from the last week. But after a power cut everything is looked at that the run before it may have
  // touched, also when that was started by hand: this look is the one that decides that all is well again.
  bool alone; public void Look(IEnumerable<string> only, IEnumerable<string> kept = null) {
    alone = kept != null; Phase = "look"; Stop = false; Began = DateTime.UtcNow; Seen = Failed = Busy = Mended = Broken = 0; lock (Items) { Items.Clear(); roots.Clear(); } twins.Clear(); lock (maps) maps.Clear(); if (alone) foreach (var p in kept) Add(p, "app"); else if (only != null) foreach (var p in only) foreach (var a in In(p)) Add(a, "app"); else Find(); cut = Cut; if (cut != null) foreach (var p in cut) Add(p, "mine");
    List<Item> list; lock (Items) list = Items.ToList(); foreach (var d in list.SelectMany(i => i.Roots).Select(p => p.Substring(0, 2)).Distinct(StringComparer.OrdinalIgnoreCase)) { Now = d; var x = Map(d); if (x == null || alone && cut == null) continue; foreach (var f in x.Halves()) Tally(f.Key.Substring(0, f.Key.LastIndexOf(".more-ssd-", StringComparison.Ordinal)), Win.Finish(f.Key, f.Value)); foreach (var f in x.Torn()) Tally(f.Key, Win.Mend(f.Key, f.Value, false)); }
    Weigh(list); lock (Items) Items.RemoveAll(i => i.Size + i.Done < 1 << 20); Phase = "ready"; Now = ""; if (!Stop && Broken == 0 && cut != null && There(cut)) Cut = null; cut = null;
  }
  // The folders being squeezed are written down while it works. If they are still there at the next look, the power went out, and every file in them is checked,
  // even if the table of the drive says that nothing is wrong.
  static bool There(IEnumerable<string> all) { return all.All(p => Directory.Exists(Path.GetPathRoot(p))); } // or was the drive pulled out?
  string[] cut; const string Place = @"SOFTWARE\DownloadMoreSSD";
  static readonly RegistryKey[] books = { Registry.LocalMachine, Registry.CurrentUser }; // the second one is for when there is no administrator
  public static string[] Cut { get { var all = new List<string>(); foreach (var b in books) try { using (var k = b.OpenSubKey(Place)) if (k != null) all.AddRange(k.GetValue("Working") as string[] ?? new string[0]); } catch { } return all.Count == 0 ? null : all.ToArray(); }
    set { foreach (var b in books) try { if (value == null) b.DeleteSubKey(Place, false); else using (var k = b.CreateSubKey(Place)) { k.SetValue("Working", value); k.Flush(); return; } } catch { } } }

  // One index for each drive, made when it is first needed. After squeezing it is out of date and made again.
  readonly Dictionary<string, Index> maps = new Dictionary<string, Index>(StringComparer.OrdinalIgnoreCase); Index walked; int walking;
  Index Map(string p) { var d = p.Substring(0, 2); lock (maps) { Index x; if (!maps.TryGetValue(d, out x)) maps[d] = x = Index.Drive(d); return x; } }
  // What is on the drive. Without the table that takes minutes, so it says how far it is and is asked again.
  public object See(string drive, string folder, int at, int days, string text) {
    if (Phase == "look") return new { wait = Seen }; var drives = folder != null ? new string[0] : DriveInfo.GetDrives().Where(d => d.DriveType == DriveType.Fixed && d.IsReady).Select(d => d.Name.Substring(0, 2)).ToArray(); if (folder == null && !drives.Contains(drive)) drive = Path.GetPathRoot(Environment.SystemDirectory).Substring(0, 2);
    var x = folder == null ? Map(drive) : null; var root = folder ?? drive; if (x == null) { x = walked; if (x == null || x.Root != root.TrimEnd('\\')) { if (Interlocked.CompareExchange(ref walking, 1, 0) == 0) new Thread(() => { try { steps = 0; walked = Index.Walk(root, n => steps = n); } catch (Exception) { } finally { walking = 0; } }) { IsBackground = true }.Start(); return new { wait = (long)steps, slow = true }; } }
    long free = 0; try { free = new DriveInfo(root.Substring(0, 1)).AvailableFreeSpace; } catch { } return new { drive = root.Substring(0, 2), drives, free, at = x.See(at, days, text) };
  }
  volatile int steps;
  public string PathOf(string drive, string folder, int at) { var x = folder == null ? Map(drive) : null; x = x ?? walked; return x == null ? null : x.Path(at); }

  // All threads take folders from one pile, so a program with 100,000 files does not keep one of them busy while the others wait.
  sealed class Walk { public Item It; public long Fresh; public int Open, Tried; public double Rest; public bool Closed; public List<KeyValuePair<string, long>> Files = new List<KeyValuePair<string, long>>(); }
  int folders;
  void Weigh(IEnumerable<Item> list) {
    var pile = new ConcurrentStack<KeyValuePair<Walk, string>>(); var pieces = new ConcurrentQueue<Piece>(); var all = new List<Walk>(); folders = 0;
    foreach (var it in list.Reverse()) { // In AppData, programs and their notes lie side by side: what changed this week will change again.
      bool mixed = alone && cut == null || it.Roots.Any(x => (Inside(x, Local) || Inside(x, Roam)) && !Inside(x, Path.Combine(Local, "Programs"))) && it.Kind == "app"; var w = new Walk { It = it, Open = it.Roots.Count, Fresh = DateTime.UtcNow.AddHours(mixed ? -168 : -1).ToFileTimeUtc() }; folders += w.Open; all.Add(w); foreach (var r in it.Roots) pile.Push(new KeyValuePair<Walk, string>(w, r)); }
    int hired = 0; var crew = Hire(Math.Max(4, Math.Min(16, Environment.ProcessorCount)), () => { bool taster = Interlocked.Increment(ref hired) % 3 == 0; KeyValuePair<Walk, string> x; Piece p; while (true) { if (taster && pieces.TryDequeue(out p)) { if (!Stop) Taste(p); continue; } if (!pile.TryPop(out x)) { if (pieces.TryDequeue(out p)) { if (!Stop) Taste(p); continue; } if (Thread.VolatileRead(ref folders) == 0) return; Thread.Sleep(1); continue; } var w = x.Key; if (!Stop) try { Read(w, x.Value, pile); } catch (Exception) { Interlocked.Increment(ref Failed); } // one odd folder does not end everything
      if (Interlocked.Decrement(ref w.Open) == 0) { var it = w.It; it.Files = w.Files; foreach (var one in Pick(w)) pieces.Enqueue(one); if (it.Streams) it.Why = "It streams straight from the SSD to the graphics card. Squeezed, it would stutter."; } Interlocked.Decrement(ref folders); } });
    // The virus scanner can take many seconds over one huge file. Its piece is then left out of the estimate.
    while (Thread.VolatileRead(ref folders) > 0) Thread.Sleep(20); var until = DateTime.UtcNow.AddSeconds(5); foreach (var t in crew) t.Join(Math.Max(0, (int)(until - DateTime.UtcNow).TotalMilliseconds));
    double rest = 0; int tried = 0; foreach (var w in all) lock (w) { w.Closed = true; rest += w.Rest; tried += w.Tried; } foreach (var w in all) if (w.Tried == 0 && w.It.Size > 0 && tried > 0) w.It.Save = (long)(w.It.Size * (1 - rest / tried));
  }
  // Files under 64 KB are two thirds of all files and hold 3% of the room: not worth the wait. Those already squeezed count, so that they can be put back.
  const long Least = 65536;
  void Read(Walk w, string d, ConcurrentStack<KeyValuePair<Walk, string>> pile) {
    var it = w.It; Now = it.Name; var found = new List<KeyValuePair<string, long>>(); long size = 0, done = 0, held = 0; int seen = 0;
    foreach (var f in (Map(d) == null ? null : Map(d).List(d)) ?? Win.List(d)) {
      const uint Link = 0x400, Folder = 0x10, Away = 0x1000 | 0x40000 | 0x400000, Sparse = 0x200, Secret = 0x4000, Old = 0x800; if ((f.Attr & (Link | Away)) != 0) continue;
      if ((f.Attr & Folder) != 0) { var p2 = d + "\\" + f.Name; if (!NeverIn.Contains(f.Name) && !roots.Contains(p2)) { Interlocked.Increment(ref w.Open); Interlocked.Increment(ref folders); pile.Push(new KeyValuePair<Walk, string>(w, p2)); } continue; }
      seen++; if (f.Name.StartsWith("dstorage", StringComparison.OrdinalIgnoreCase)) it.Streams = true;
      if (f.Size <= 8192 || f.Size < Least && f.Takes >= f.Size || (f.Attr & (Sparse | Secret | Old)) != 0 || f.Written > w.Fresh || Leave.Contains(Ext(f.Name))) continue;
      // A file can have several names (conda does this a lot). It takes up room once, so it counts once.
      if (!twins.TryAdd((ulong)f.Id ^ (ulong)char.ToUpperInvariant(d[0]) << 56, 1)) continue;
      var p = d + "\\" + f.Name; int was = cut != null && f.Size >= Least ? Win.Mend(p, f.Id, true) : 0; Tally(p, was); if (was == 2) continue;
      long full = Win.Round(f.Size), real = was == 1 ? full : f.Real >= 0 ? Math.Min(full, Win.Round(f.Real)) : f.Takes < f.Size ? Win.OnDisk(p) : full; if (real < 0) continue;
      if (real < full) { done += full - real; held += real; found.Add(new KeyValuePair<string, long>(p, -full)); } else if (f.Size >= Least) { size += full; found.Add(new KeyValuePair<string, long>(p, full)); } }
    Interlocked.Add(ref Seen, seen); if (found.Count > 0) lock (w) { w.Files.AddRange(found); it.Size += size; it.Done += done; it.Kept += held; }
  }

  // What would it save? Up to 20 pieces of 64 KB are tried in memory, picked so that every byte has the same chance.
  sealed class Piece { public Walk Of; public string Path; public long Full, At; }
  static IEnumerable<Piece> Pick(Walk w) {
    long size = w.It.Size, seen = 0; int tries = size == 0 ? 0 : (int)Math.Min(20, 1 + size / 262144), k = 0; var r = new Random(7); var at = Enumerable.Range(0, tries).Select(i => (long)((i + r.NextDouble()) * size / tries)).ToArray();
    foreach (var f in w.Files) { if (f.Value <= 0) continue; long start = seen; seen += f.Value; for (; k < tries && at[k] < seen; k++) yield return new Piece { Of = w, Path = f.Key, Full = f.Value, At = at[k] - start }; if (k >= tries) yield break; }
  }
  static void Taste(Piece p) {
    const int Room = 65536; double part; try { using (var s = new FileStream(p.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 1)) { var b = new byte[Room]; s.Position = Math.Max(0, Math.Min(p.At, s.Length - Room)) / 8192 * 8192; int got = 0, c; while (got < Room && (c = s.Read(b, got, Room - got)) > 0) got += c; if (got == 0) return; part = Math.Min(1, (double)Win.Round((long)(p.Full * (double)Win.Try(b, got) / got)) / p.Full); } } catch { return; }
    var w = p.Of; lock (w) if (!w.Closed) { w.Rest += part; w.Tried++; w.It.Save = (long)(w.It.Size * (1 - w.Rest / w.Tried)); }
  }

  static long Free(string p) { try { return new DriveInfo(p.Substring(0, 1)).AvailableFreeSpace; } catch { return 0; } }

  // Seconds still to go: small files cost time each, big ones by size, and the pace so far says how fast this computer is.
  // The pace is taken when a file is finished, and in between the time just runs down. When nothing finishes for long, it will take at least that long again.
  long todo, over, mark; static long Cost(long bytes) { return 6000 + Math.Abs(bytes) / 300; }
  public int Left { get { double took = (DateTime.UtcNow - Began).TotalSeconds; long o = Interlocked.Read(ref over); return Phase != "work" && Phase != "back" || took < 5 || o == 0 ? -1 : (int)Math.Max(took - Interlocked.Read(ref mark) / 1e3, Interlocked.Read(ref mark) / 1e3 * todo / o - took); } }
  public double Part { get { return todo == 0 ? 0 : (double)Interlocked.Read(ref over) / todo; } }
  sealed class Job { public Item It; public int Left; public double Worth; public ConcurrentBag<KeyValuePair<string, long>> Kept = new ConcurrentBag<KeyValuePair<string, long>>(); }

  // What gives most goes first, whichever program it is in: 5% of the files hold 86% of the bytes, so most of the room comes early.
  public void Work(HashSet<int> ids, bool back, bool every = false) {
    Stop = Tired = false; Failed = Busy = 0; todo = over = mark = 0; Began = DateTime.UtcNow; Phase = back ? "back" : "work"; List<Item> list; lock (Items) list = Items.Where(i => ids.Contains(i.Id) && (back || !i.Streams)).ToList(); var all = new List<KeyValuePair<Job, KeyValuePair<string, long>>>();
    lock (Items) foreach (var it in Items) it.Got = it.Worked = 0; foreach (var it in list) { var job = new Job { It = it, Worth = back ? it.Done / Math.Max(1.0, it.Done + it.Kept) : it.Save / Math.Max(1.0, it.Size) }; foreach (var f in it.Files) if (back ? f.Value < 0 : f.Value > 0) { all.Add(new KeyValuePair<Job, KeyValuePair<string, long>>(job, f)); job.Left++; todo += Cost(f.Value); } else job.Kept.Add(f); it.State = job.Left > 0 ? "wait" : "done"; }
    // Trust, but check: 200 files, spread over everything, go first and are read in full before and after. Or every single one, if that is what you want.
    proofs.Clear(); Proved = Wrong = 0; if (!back) { var some = every ? all : all.Where(x => x.Value.Value <= 16 << 20).ToList(); if (every) proofs.UnionWith(all.Select(x => x.Value.Key)); else for (int i = 0; i < 200 && i < some.Count; i++) proofs.Add(some[(int)((long)i * some.Count / Math.Min(200, some.Count))].Value.Key); }
    if (!back) Cut = list.SelectMany(i => i.Roots).ToArray(); Win.Awake(true); Share(all.OrderBy(x => !proofs.Contains(x.Value.Key)).ThenByDescending(x => Math.Abs(x.Value.Value) * x.Key.Worth), x => { var job = x.Key; if (!Stop && Low()) Stop = Tired = true; if (!Stop) { job.It.State = "now"; Now = job.It.Name; } try { One(job, x.Value, back); } catch (Exception) { Interlocked.Increment(ref Failed); job.Kept.Add(x.Value); } Interlocked.Add(ref over, Cost(x.Value.Value)); Interlocked.Exchange(ref mark, (long)(DateTime.UtcNow - Began).TotalMilliseconds); if (Interlocked.Decrement(ref job.Left) == 0) { var it = job.It; it.Files = job.Kept.ToList(); it.Save = (long)(it.Size * job.Worth); it.State = Stop ? "" : "done"; } });
    lock (maps) maps.Clear(); walked = null; foreach (var d in list.SelectMany(i => i.Roots).Select(p => p.Substring(0, 2)).Distinct(StringComparer.OrdinalIgnoreCase)) Win.Flush(d); Win.Awake(false); if (!back && There(list.SelectMany(i => i.Roots))) Cut = null; Ended = DateTime.UtcNow; Now = ""; Phase = "done";
  }
  void Tally(string p, int was) { if (was == 1) Interlocked.Increment(ref Mended); else if (was == 2) { Interlocked.Increment(ref Broken); BrokenAt = p; } }
  // A laptop that dies in the middle leaves a broken file behind, so it does not get that far.
  public static int? Pretend; public bool Tired; static bool Low() { var p = System.Windows.Forms.SystemInformation.PowerStatus; return (Pretend ?? (p.PowerLineStatus == System.Windows.Forms.PowerLineStatus.Offline ? p.BatteryLifePercent * 100 : 100)) < 20; }
  readonly HashSet<string> proofs = new HashSet<string>(); public int Proved, Wrong, Mended, Broken; public string BrokenAt;
  // A file's contents as one number, and when it was last written to: if its owner wrote to it in between, there is nothing to compare.
  public static string Print(string p) { try { using (var s = new FileStream(p, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 1 << 16)) using (var h = new System.Security.Cryptography.SHA256Cng()) return File.GetLastWriteTimeUtc(p).Ticks + " " + BitConverter.ToString(h.ComputeHash(s)); } catch { return null; } }
  readonly object air = new object(); long held;
  void One(Job job, KeyValuePair<string, long> f, bool back) {
    var it = job.It; var kept = job.Kept; if (Stop) { kept.Add(f); return; } long full = Math.Abs(f.Value), was = Win.OnDisk(f.Key); if (was < 0) return; // gone since we looked: an update, or removed by its owner
    // Windows writes the new copy before it lets go of the old one, so leave the drive some air, also for the files that are being done at the same time.
    long need = back ? full - was : full; lock (air) { while (held > 0 && Free(f.Key) < held + need + (256L << 20)) Monitor.Wait(air); if (Free(f.Key) < held + need + (256L << 20)) { Interlocked.Increment(ref Failed); kept.Add(f); return; } held += need; } int no; try {
    string first = !back && proofs.Contains(f.Key) ? Print(f.Key) : null; no = back ? (Win.PutBack(f.Key) ? 0 : 1) : Win.Squeeze(f.Key);
    if (first != null && no == 0) { var then = Print(f.Key); if (then == first) Interlocked.Increment(ref Proved); else if (then != null && then.Split(' ')[0] == first.Split(' ')[0]) { Interlocked.Increment(ref Wrong); Win.PutBack(f.Key); Stop = true; } }
    } finally { lock (air) { held -= need; Monitor.PulseAll(air); } }
    long now = Win.OnDisk(f.Key); if (now < 0) return; bool small = now < full, same = no != 0 && no != Win.NoGain; if (same) Interlocked.Increment(ref Busy);
    lock (it) { it.Got += was - now; it.Worked += full; it.Done = Math.Max(0, it.Done + was - now); if (back) { it.Kept += (small ? now : 0) - was; if (!small) it.Size += full; } else if (!same) { it.Kept += now; it.Size = Math.Max(0, it.Size - full); } } if (small || same || back) kept.Add(new KeyValuePair<string, long>(f.Key, small ? -full : full));
  }

  public string AddFolder(string p) { var no = Refuse(p); if (no != null) return no; int before = Items.Count; Add(p, "mine"); if (Items.Count == before) return "That one is already on the board."; var it = Items[before]; Phase = "look"; Weigh(new[] { it }); Phase = "ready"; Now = ""; if (it.Size + it.Done < 1 << 20) { lock (Items) Items.Remove(it); return "Nothing in there gets smaller. Photos, videos and zip files already are."; } return null; }
}
