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
  // and after a power cut in the middle the files are mended at the next start of the computer. Everybody may see the task, only an administrator may change or start it.
  const string Who = "D:P(A;;FA;;;SY)(A;;FA;;;BA)(A;;FR;;;BU)", Task = @"<Task version=""1.2"" xmlns=""http://schemas.microsoft.com/windows/2004/02/mit/task"">
<RegistrationInfo><Description>Once a week, squeezes again what updates brought. To turn it off, open Download More SSD.</Description></RegistrationInfo>
<Triggers><BootTrigger><Delay>PT5M</Delay></BootTrigger><CalendarTrigger><StartBoundary>2026-01-01T12:00:00</StartBoundary><ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay></CalendarTrigger></Triggers>
<Principals><Principal id=""a""><UserId>S-1-5-18</UserId></Principal></Principals>
<Settings><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><StartWhenAvailable>true</StartWhenAvailable></Settings>
<Actions Context=""a""><Exec><Command>""{0}""</Command><Arguments>--keep</Arguments></Exec></Actions></Task>";

  static object Get(string n) { using (var k = Registry.LocalMachine.OpenSubKey(Place)) return k == null ? null : k.GetValue(n); }
  static void Set(string n, object v) { using (var k = Registry.LocalMachine.CreateSubKey(Place)) k.SetValue(n, v); }
  // What was squeezed with this program. That cannot be seen from the files: some programs, such as Chrome and Edge, come with a part of theirs squeezed already.
  static string[] Programs { get { return Get("Programs") as string[] ?? new string[0]; } }
  public static bool On { get { return Get("Last") != null; } }
  public static bool? Shown { get { return On ? true : Programs.Length > 0 ? false : (bool?)null; } } // nothing to keep yet: no switch
  public static long Got { get { return Convert.ToInt64(Get("Got") ?? 0L); } }
  public static long? Week { get { var w = Get("Week"); return w == null ? (long?)null : Convert.ToInt64(w); } } // what the last run won. Version 1.2.0 did not write it down
  static dynamic Tasks() { dynamic s = Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("0f87369f-a4e5-4cfc-bd3e-73e6154572dd"))); s.Connect(); return s.GetFolder("\\"); }

  public static void Start(byte[] self) {
    try { Directory.CreateDirectory(Home); if (!Here) File.WriteAllBytes(Exe, self); Tasks().RegisterTask(Name, Task.Replace("{0}", Exe), 6, null, null, 5, Who); } catch { Stop(); throw; }
    if (!On) Set("Last", DateTime.UtcNow.Ticks);
  }
  static bool Here { get { return Exe.Equals(Assembly.GetExecutingAssembly().Location, StringComparison.OrdinalIgnoreCase); } }
  // Without the time of its last run it does nothing, so that goes first.
  public static void Stop() {
    if (Programs.Length == 0) Registry.LocalMachine.DeleteSubKey(Place, false); else using (var k = Registry.LocalMachine.OpenSubKey(Place, true)) { k.DeleteValue("Last", false); k.DeleteValue("Got", false); k.DeleteValue("Week", false); } try { Tasks().DeleteTask(Name, 0); } catch (FileNotFoundException) { }
    if (!Here) try { File.Delete(Exe); Directory.Delete(Home); } catch (IOException) { } // the folder has something of somebody else in it, or is not there
  }
  // A newer program was opened: that one does it from now on.
  public static void Renew(byte[] self) { Version was = null; try { was = AssemblyName.GetAssemblyName(Exe).Version; } catch { } if (was == null || was < Assembly.GetExecutingAssembly().GetName().Version) Start(self); }
  public static void Note(IEnumerable<Item> items, bool back) {
    var roots = items.Where(i => back || i.Done > 0).SelectMany(i => i.Roots); var same = StringComparer.OrdinalIgnoreCase; var all = (back ? Programs.Except(roots, same) : Programs.Union(roots, same)).ToArray();
    if (all.Length > 0 || On) Set("Programs", all); else Registry.LocalMachine.DeleteSubKey(Place, false);
  }

  public static void Again(Engine e, string[] only) {
    if (only == null) {
      if (!On) return; if (Engine.Cut != null) { e.Look(null, Programs); if (Engine.Cut != null) return; } // mend first. What cannot be mended is told about when the window is opened
      if (DateTime.UtcNow.Ticks - Convert.ToInt64(Get("Last") ?? 0L) < 6.5 * TimeSpan.TicksPerDay) return; }
    e.Look(null, only ?? Programs); var ids = new HashSet<int>(e.Items.Where(i => i.Save > 5e6 && !i.Streams).Select(i => i.Id)); if (e.Broken > 0) return; if (ids.Count > 0) e.Work(ids, false); if (only != null) return;
    if (e.Wrong > 0) { Stop(); return; } // a file did not read back the same: something is wrong with this drive, so do not go on without anybody looking
    var won = e.Items.Sum(i => i.Got); Set("Got", Got + won); Set("Week", won); Set("Last", DateTime.UtcNow.Ticks); // last, so that a run that was cut off is done again at the next start
  }
}
