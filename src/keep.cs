// Keep it squeezed: once a week, what updates brought is squeezed again, without a window. Off until somebody turns it on, and only for the programs
// they squeezed. Nobody is there to answer the administrator question, so nothing that an ordinary program can write to may have a say in it: the copy that
// runs is in Program Files, its list is in HKLM, and Windows itself (SYSTEM) runs it. With somebody's own account, the settings of that account would choose
// what .NET loads, and any program can write those.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using Microsoft.Win32;

static class Keep {
  const string Name = "Download More SSD", Place = @"SOFTWARE\DownloadMoreSSD Keep";
  static readonly string Home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), Name), Exe = Path.Combine(Home, "DownloadMoreSSD.exe");
  // It is started every day, and after the computer was off, but Again goes home when the last time is less than a week ago. So a missed day does not matter,
  // and after a power cut in the middle the files are mended at the next start. Everybody may see the task, only an administrator may change or start it.
  const string Who = "D:P(A;;FA;;;SY)(A;;FA;;;BA)(A;;FR;;;BU)", Task = @"<Task version=""1.2"" xmlns=""http://schemas.microsoft.com/windows/2004/02/mit/task"">
<RegistrationInfo><Description>Once a week, squeezes again what updates brought. To turn it off, open Download More SSD.</Description></RegistrationInfo>
<Triggers><BootTrigger><Delay>PT5M</Delay></BootTrigger><CalendarTrigger><StartBoundary>2026-01-01T12:00:00</StartBoundary><ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay></CalendarTrigger></Triggers>
<Principals><Principal id=""a""><UserId>S-1-5-18</UserId></Principal></Principals>
<Settings><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><StartWhenAvailable>true</StartWhenAvailable></Settings>
<Actions Context=""a""><Exec><Command>""{0}""</Command><Arguments>--keep</Arguments></Exec></Actions></Task>";

  static object Get(string n) { using (var k = Registry.LocalMachine.OpenSubKey(Place)) return k == null ? null : k.GetValue(n); }
  static void Set(string n, object v) { using (var k = Registry.LocalMachine.CreateSubKey(Place)) k.SetValue(n, v); }
  static string[] Programs { get { return Get("Programs") as string[]; } }
  public static bool On { get { return Programs != null; } }
  public static long Got { get { return Convert.ToInt64(Get("Got") ?? 0L); } }
  static dynamic Tasks() { dynamic s = Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("0f87369f-a4e5-4cfc-bd3e-73e6154572dd"))); s.Connect(); return s.GetFolder("\\"); }

  public static void Start(byte[] self, IEnumerable<string> programs) {
    var list = programs.ToArray(); try { Directory.CreateDirectory(Home); if (!Here) File.WriteAllBytes(Exe, self); Tasks().RegisterTask(Name, Task.Replace("{0}", Exe), 6, null, null, 5, Who); } catch { Stop(); throw; }
    if (!On) Set("Last", DateTime.UtcNow.Ticks); Set("Programs", list);
  }
  static bool Here { get { return Exe.Equals(Assembly.GetExecutingAssembly().Location, StringComparison.OrdinalIgnoreCase); } }
  // Without its list it does nothing, so that goes first.
  public static void Stop() {
    Registry.LocalMachine.DeleteSubKey(Place, false); try { Tasks().DeleteTask(Name, 0); } catch (FileNotFoundException) { }
    if (!Here) try { File.Delete(Exe); Directory.Delete(Home); } catch (IOException) { } // the folder has something of somebody else in it, or is not there
  }
  // A newer program was opened: that one does it from now on.
  public static void Renew(byte[] self) { Version was = null; try { was = AssemblyName.GetAssemblyName(Exe).Version; } catch { } if (was == null || was < Assembly.GetExecutingAssembly().GetName().Version) Start(self, Programs); }
  public static void Note(IEnumerable<Item> items, bool back) {
    var roots = items.Where(i => back || i.Done > 0).SelectMany(i => i.Roots); var same = StringComparer.OrdinalIgnoreCase; Set("Programs", (back ? Programs.Except(roots, same) : Programs.Union(roots, same)).ToArray());
  }

  public static void Again(Engine e, string[] only) {
    var list = only ?? Programs; if (list == null) return; if (only == null) { if (Engine.Cut == null && DateTime.UtcNow.Ticks - Convert.ToInt64(Get("Last") ?? 0L) < 6.5 * TimeSpan.TicksPerDay) return; Set("Last", DateTime.UtcNow.Ticks); }
    e.Look(null, list); var ids = new HashSet<int>(e.Items.Where(i => i.Save > 5e6 && !i.Streams).Select(i => i.Id)); if (e.Broken > 0 || ids.Count == 0) return; // a broken file is told about when the window is opened
    e.Work(ids, false); if (only == null) Set("Got", Got + e.Items.Sum(i => i.Got));
  }
}
