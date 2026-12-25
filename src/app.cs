// Download More SSD: the window. The page is shown by the browser that comes with Windows, and only this computer can reach it.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Download More SSD")]
[assembly: AssemblyProduct("Download More SSD")]
[assembly: AssemblyVersion("1.2.0.0")]
[assembly: System.Runtime.InteropServices.DefaultDllImportSearchPaths(System.Runtime.InteropServices.DllImportSearchPath.System32)] // never from the folder it was downloaded to
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.6.2")] // without it, .NET refuses paths over 260 letters

static class App {
  static readonly Engine engine = new Engine(); static string[] only; static string key, host; static int watching, busy, turn; static bool admin; static volatile bool seenOnce; static string note = ""; static Form top; static byte[] self;

  [STAThread] static void Main(string[] args) {
    Func<string, string> opt = n => { int i = Array.IndexOf(args, "--" + n); return i < 0 ? null : i + 1 < args.Length ? args[i + 1] : ""; };
    using (var me = WindowsIdentity.GetCurrent()) admin = new WindowsPrincipal(me).IsInRole(WindowsBuiltInRole.Administrator);
    if (admin) self = File.ReadAllBytes(Assembly.GetExecutingAssembly().Location); // now, and not when it is needed: by then another program could have put something else there
    // Programs live where only an administrator may write. If the answer is no, we do what can be done without.
    if (!admin && opt("no-admin") == null) try { Process.Start(new ProcessStartInfo(Assembly.GetExecutingAssembly().Location, string.Join(" ", args.Select(a => "\"" + a + "\"")) + " --no-admin") { Verb = "runas", UseShellExecute = true }); return; } catch (System.ComponentModel.Win32Exception) { }
    if (Environment.OSVersion.Version.Major < 10 && !File.Exists(Path.Combine(Environment.SystemDirectory, "WofUtil.dll"))) { MessageBox.Show("This needs Windows 10 or 11.", "Download More SSD"); return; }
    // One at a time on the whole computer. If it was started with other rights, Windows does not even let us ask.
    bool first = false; Mutex one = null; try { one = new Mutex(true, @"Global\DownloadMoreSSD" + opt("key"), out first); } catch (UnauthorizedAccessException) { }
    using (one) { if (!first) { if (opt("keep") == null) MessageBox.Show("It is already open, or it is squeezing what an update brought. Then try again in a few minutes.", "Download More SSD"); return; }
      var random = new byte[16]; using (var r = RandomNumberGenerator.Create()) r.GetBytes(random); key = opt("key") ?? BitConverter.ToString(random).Replace("-", ""); if (opt("battery") != null) Engine.Pretend = int.Parse(opt("battery")); if (opt("folders") != null) only = opt("folders").Split(';');
      if (opt("keep") != null) { Keep.Again(engine, only); return; }
      var door = new TcpListener(IPAddress.Loopback, int.Parse(opt("port") ?? "0")); door.Start(); host = "127.0.0.1:" + ((IPEndPoint)door.LocalEndpoint).Port;
      Run(Look); Go(() => { while (true) { TcpClient c; try { c = door.AcceptTcpClient(); } catch (SocketException) { Thread.Sleep(50); continue; } Go(() => { try { using (c) Answer(c); } catch { } }); } });
      if (opt("no-window") == null) Show("http://" + host + "/#" + key); Go(Leave);
      top = new Form { ShowInTaskbar = false, Opacity = 0, FormBorderStyle = FormBorderStyle.None, StartPosition = FormStartPosition.CenterScreen, Size = new System.Drawing.Size(1, 1) }; var made = top.Handle; Application.Run(); } }

  static void Look() {
    engine.Look(only); int m = engine.Mended, b = engine.Broken; if (m > 0) note = "The power went out in the middle of an earlier run, or the program was cut off. " + (m == 1 ? "One file could not be read any more. It is" : m + " files could not be read any more. They are") + " whole again.";
    if (b > 0) note = (note + " " + (b == 1 ? "One file is" : b + " files are") + " broken, for example " + engine.BrokenAt + ". " + (admin ? "Please repair or reinstall that program." : "Start this again and say yes to the administrator question to mend it.")).Trim();
    if (admin && only == null && Keep.On) Keep.Renew(self); }
  static void Work(HashSet<int> ids, bool back, bool every) { engine.Work(ids, back, every); if (engine.Tired) note = "The battery is nearly empty, so this stopped. What is done stays done. Plug in the charger and start again."; if (only != null || !Keep.On) return;
    if (admin) lock (engine.Items) Keep.Note(engine.Items.Where(i => ids.Contains(i.Id)), back); else if (back) note = "Keep it squeezed is on, so this will be squeezed again. To change that, start this again and say yes to the administrator question."; }
  static void Change(bool on) {
    if (!admin || only != null) return; if (!on) { Keep.Stop(); return; } lock (engine.Items) Keep.Start(self, engine.Items.Where(i => i.Done > 0).SelectMany(i => i.Roots));
    note = "Once a week, Windows now squeezes again what updates brought to these programs. For that there is a copy of this program in Program Files and a task in the Task Scheduler. Turn it off here, and both are gone."; }
  static void Go(ThreadStart f) { new Thread(f) { IsBackground = true }.Start(); }
  static bool Run(ThreadStart f) { if (Interlocked.CompareExchange(ref busy, 1, 0) != 0) return false; note = ""; Go(() => { try { f(); } catch (Exception e) { note = "Something went wrong: " + e.Message; engine.Phase = "ready"; } finally { busy = 0; turn++; } }); return true; }

  // When the window is closed, finish the file in hand and go.
  static void Leave() { int gone = 0, waited = 0; while (gone < (busy != 0 ? 30 : 8)) { Thread.Sleep(500); if (watching > 0) gone = 0; else if (seenOnce || ++waited > 180) gone++; } engine.Stop = true; for (int i = 0; i < 600 && busy != 0; i++) Thread.Sleep(100); Environment.Exit(0); }

  // The browser is started by the desktop, not by us, so that it does not get administrator rights.
  static void Show(string url) {
    string exe = null; foreach (var b in new[] { "msedge.exe", "chrome.exe", "brave.exe" }) foreach (var k in new[] { Registry.CurrentUser, Registry.LocalMachine }) if (exe == null) using (var r = k.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + b)) { var p = r == null ? null : r.GetValue("") as string; if (p != null && File.Exists(p.Trim('"'))) exe = p.Trim('"'); }
    string file = exe ?? url, args = exe == null ? "" : "--app=" + url + " --window-size=1320,860";
    try { dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application")); object at = 0, none = null; int hwnd; dynamic desk = shell.Windows().FindWindowSW(ref at, ref none, 8, out hwnd, 1); desk.Document.Application.ShellExecute(file, args, "", "open", 1); } catch { Process.Start(file, args); }
  }

  static string State() {
    // These two first: a list that is older than its round would show what is already gone.
    int round = turn; var phase = engine.Phase; Item[] list; lock (engine.Items) list = engine.Items.ToArray(); long free = 0, total = 0; var c = Path.GetPathRoot(Environment.SystemDirectory); try { var d = new DriveInfo(c); free = d.AvailableFreeSpace; total = d.TotalSize; } catch { }
    return new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Serialize(new { phase, now = engine.Now, seen = engine.Seen, turn = round, failed = engine.Failed, busy = engine.Busy, left = engine.Left, part = Math.Round(engine.Part, 3), proved = engine.Proved, wrong = engine.Wrong, mended = engine.Mended, broken = engine.Broken, note, admin, keep = admin && only == null ? Keep.On : (bool?)null, kept = Keep.Got, drive = c.Substring(0, 2), free, total, secs = Math.Round(((engine.Phase == "done" ? engine.Ended : DateTime.UtcNow) - engine.Began).TotalSeconds, 1),
      items = list.Select(i => new { id = i.Id, name = i.Name, kind = i.Kind, size = i.Size, save = i.Save, got = i.Got, worked = i.Worked, done = i.Done, kept = i.Kept, state = i.State, why = i.Why, at = i.Roots[0] }).ToArray() });
  }

  static void Answer(TcpClient c) {
    c.ReceiveTimeout = 5000; c.SendTimeout = 5000; c.NoDelay = true; var s = c.GetStream(); var raw = new List<byte>(); int b; while (raw.Count < 16384 && (b = s.ReadByte()) >= 0) { raw.Add((byte)b); int n = raw.Count; if (n > 3 && raw[n - 1] == 10 && raw[n - 2] == 13 && raw[n - 3] == 10) break; }
    var lines = Encoding.ASCII.GetString(raw.ToArray()).Split(new[] { "\r\n" }, StringSplitOptions.RemoveEmptyEntries); if (lines.Length == 0) return; var what = lines[0].Split(' '); if (what.Length < 2) return;
    var head = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase); foreach (var l in lines.Skip(1)) { int i = l.IndexOf(':'); if (i > 0) head[l.Substring(0, i)] = l.Substring(i + 1).Trim(); } Func<string, string> h = n => { string v; return head.TryGetValue(n, out v) ? v : ""; };
    int length, got = 0, m; int.TryParse(h("Content-Length"), out length); var body = new byte[Math.Max(0, Math.Min(length, 65536))]; while (got < body.Length && (m = s.Read(body, got, body.Length - got)) > 0) got += m;
    if (h("Host") != host) { Send(s, "403 Forbidden", "text/plain", "no"); return; }
    if (what[0] == "GET" && what[1] == "/") { using (var r = Assembly.GetExecutingAssembly().GetManifestResourceStream("page")) using (var t = new StreamReader(r, Encoding.UTF8)) Send(s, "200 OK", "text/html; charset=utf-8", t.ReadToEnd()); return; }
    // Everything else needs the key, in a header that another website cannot send.
    if (h("X-Key") != key || (h("Origin") != "" && h("Origin") != "http://" + host)) { Send(s, "403 Forbidden", "text/plain", "no"); return; }
    if (what[0] == "GET" && what[1] == "/live") { c.SendTimeout = 0; Interlocked.Increment(ref watching); seenOnce = true; try { // A window that is too slow to read, or asleep in the background, is still open: wait for it.
        Write(s, "HTTP/1.1 200 OK\r\nContent-Type: application/x-ndjson\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n"); string last = null; for (int quiet = 0; ; quiet++) { var now = State(); if (now != last || quiet >= 10) { Write(s, now + "\n"); last = now; quiet = 0; } Thread.Sleep(200); } } finally { Interlocked.Decrement(ref watching); } }
    // The drive, the line, how many days, and a word to look for: one on each line.
    if (what[0] == "POST" && what[1] == "/see") { var q = Encoding.UTF8.GetString(body, 0, got).Split('\n'); int at = -1, days = 0; if (q.Length < 4 || !int.TryParse(q[1], out at) || !int.TryParse(q[2], out days)) { Send(s, "400 Bad Request", "text/plain", "no"); return; }
      Send(s, "200 OK", "application/json", new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Serialize(engine.See(q[0], only == null ? null : only[0], at, Math.Max(0, Math.Min(3650, days)), q[3].Length > 80 ? q[3].Substring(0, 80) : q[3]))); return; }
    if (what[0] != "POST" || what[1] != "/do") { Send(s, "404 Not Found", "text/plain", "no"); return; }
    var say = Encoding.ASCII.GetString(body, 0, got).Split(' '); int id; var ids = new HashSet<int>((say.Length > 1 ? say[1] : "").Split(',').Select(x => int.TryParse(x, out id) ? id : -1)); bool ok = true;
    switch (say[0]) { case "go": ok = Run(() => Work(ids, false, say.Length > 2 && say[2] == "all")); break; case "back": ok = Run(() => Work(ids, true, false)); break; case "again": ok = Run(Look); break; case "keep": ok = Run(() => Change(say.Length > 1 && say[1] == "on")); break; case "stop": engine.Stop = true; break;
      case "open": int line; var p2 = say.Length > 2 && int.TryParse(say[2], out line) ? engine.PathOf(say[1], only == null ? null : only[0], line) : null; ok = p2 != null && !p2.Contains('"'); if (ok) Process.Start(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe"), "/select,\"" + p2 + "\""); break;
      case "add": ok = Run(() => { string p = null; top.Invoke((Action)(() => { top.Show(); top.Activate(); using (var d = new FolderBrowserDialog { Description = "Pick a folder with programs, games or projects", ShowNewFolderButton = false }) if (d.ShowDialog(top) == DialogResult.OK) p = d.SelectedPath; top.Hide(); })); if (p != null) note = engine.AddFolder(p) ?? ""; }); break; default: ok = false; break; }
    Send(s, ok ? "200 OK" : "409 Conflict", "text/plain", ok ? "ok" : "busy");
  }
  static void Send(Stream s, string code, string type, string text) { var b = Encoding.UTF8.GetBytes(text); Write(s, "HTTP/1.1 " + code + "\r\nContent-Type: " + type + "\r\nContent-Length: " + b.Length + "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n"); s.Write(b, 0, b.Length); s.Flush(); }
  static void Write(Stream s, string t) { var b = Encoding.UTF8.GetBytes(t); s.Write(b, 0, b.Length); s.Flush(); }
}
