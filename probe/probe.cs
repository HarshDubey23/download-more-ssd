using System; using System.IO; using System.Runtime.InteropServices;
static unsafe class P {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateFileW(string n, uint a, uint s, IntPtr x, uint h, uint f, IntPtr t);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool DeviceIoControl(IntPtr h, uint c, byte* a, int al, byte* b, int bl, out int got, IntPtr o);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool MoveFileExW(string a, string b, uint f);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr FindFirstFileNameW(string p, uint f, ref uint n, System.Text.StringBuilder to);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool FindNextFileNameW(IntPtr h, ref uint n, System.Text.StringBuilder to);
  const uint Backup = 0x02000000, Raw = 0x00200000;
  static string Try(string p, uint access, uint flags, uint code, byte[] send, int room) {
    var h = CreateFileW(p, access, 7, IntPtr.Zero, 3, flags, IntPtr.Zero); if (h == (IntPtr)(-1)) return "open " + Marshal.GetLastWin32Error();
    try { if (code == 0) return "opens"; int got; var to = new byte[room + 8]; fixed (byte* a = send ?? new byte[8]) fixed (byte* b = to) { bool ok = DeviceIoControl(h, code, a, send == null ? 0 : send.Length, room == 0 ? null : b, room, out got, IntPtr.Zero); return ok ? "ok " + (got > 0 ? BitConverter.ToString(to, 0, Math.Min(got, 40)) : "") : "error " + Marshal.GetLastWin32Error(); } } finally { CloseHandle(h); } }
  static void Main(string[] a) {
    var mark = new byte[] { 0x17, 0, 0, 0x80, 16, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0 }; var none = new byte[] { 0x17, 0, 0, 0x80, 0, 0, 0, 0 }; string p = a[1], r = "";
    if (a[0] == "mark") r = Try(p, 0x40000000, Backup | Raw, 0x900A4, mark, 0);
    if (a[0] == "state") foreach (uint f in new[] { Backup, Backup | Raw }) r += (f == Backup ? "\n   plain: " : "\n   raw:   ") + Try(p, 0x80, f, 0, null, 0) + "; read " + Try(p, 0x80000000, f, 0, null, 0) + "; backing " + Try(p, 0x80, f, 0x90310, null, 64) + "; reparse " + Try(p, 0x80, f, 0x900A8, null, 128) + "; runs " + Try(p, 0x80, f, 0x90073, new byte[8], 4096);
    if (a[0] == "unmark") r = "plain " + Try(p, 0x100, Backup, 0x900AC, none, 0) + "; raw " + Try(p, 0x100, Backup | Raw, 0x900AC, none, 0);
    if (a[0] == "back") r = "plain " + Try(p, 0x80, Backup, 0x90314, null, 0) + "; raw " + Try(p, 0x80, Backup | Raw, 0x90314, null, 0);
    if (a[0] == "move") r = MoveFileExW(p, a[2], 9) ? "ok" : "error " + Marshal.GetLastWin32Error();
    if (a[0] == "replace") try { File.Replace(p, a[2], null, true); r = "ok"; } catch (Exception e) { r = e.HResult.ToString("x8") + " " + e.Message; }
    if (a[0] == "stream") { var h = CreateFileW(p + ":WofCompressedData", uint.Parse(a[2]) == 0 ? 0x40000000u : 0x100u, 7, IntPtr.Zero, 4, Backup, IntPtr.Zero); r = h == (IntPtr)(-1) ? "error " + Marshal.GetLastWin32Error() : "ok"; CloseHandle(h); }
    if (a[0] == "trunc") foreach (uint how in new uint[] { 5, 2 }) { var h = CreateFileW(p, 0x40000000, 0, IntPtr.Zero, how, 0, IntPtr.Zero); r += " how " + how + (h == (IntPtr)(-1) ? " error " + Marshal.GetLastWin32Error() : " ok"); if (h != (IntPtr)(-1)) { CloseHandle(h); break; } }
    if (a[0] == "names") { uint n = 1000; var t = new System.Text.StringBuilder(1000); var h = FindFirstFileNameW(p, 0, ref n, t); if (h == (IntPtr)(-1)) r = "error " + Marshal.GetLastWin32Error(); else do { r += t + " "; n = 1000; } while (FindNextFileNameW(h, ref n, t)); }
    if (a[0] == "write") try { File.WriteAllBytes(p, File.ReadAllBytes(a[2])); r = "ok"; } catch (Exception e) { r = e.HResult.ToString("x8") + " " + e.Message; }
    if (a[0] == "acl") try { r = File.GetAccessControl(p).GetSecurityDescriptorSddlForm(System.Security.AccessControl.AccessControlSections.Access); } catch (Exception e) { r = e.HResult.ToString("x8"); }
    Console.WriteLine("  " + a[0] + " " + Path.GetFileName(p) + ": " + r); } }
