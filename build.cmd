@echo off
rem Makes DownloadMoreSSD.exe with the C# compiler that is already inside Windows. Nothing to install.
cd /d "%~dp0"
set csc=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
if not exist "%csc%" set csc=%WINDIR%\Microsoft.NET\FrameworkArm64\v4.0.30319\csc.exe
"%csc%" /nologo /optimize /unsafe /platform:anycpu /target:winexe /out:DownloadMoreSSD.exe /resource:index.html,page /reference:System.Web.Extensions.dll /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:Microsoft.CSharp.dll /win32manifest:src\app.manifest src\index.cs src\engine.cs src\keep.cs src\app.cs && echo Made DownloadMoreSSD.exe
