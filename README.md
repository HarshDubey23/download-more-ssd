# Download More SSD

**English** · [简体中文](README.zh-CN.md) · [हिन्दी](README.hi.md)

The "download more RAM" joke, except this one works. One button, and the programs on your Windows PC take less room. They keep running, and no file is deleted.

It comes at the right time: in the third quarter of 2026, the contract price of a 256 GB SSD was [four times what it was a year earlier](https://www.notebookcheck.net/SSD-prices-explode-by-303-in-a-year-as-AI-fuels-NAND-flash-shortage.1433261.0.html).

![The window is a drawing of your SSD. Each black chip is a program. A steel press squeezes them one by one and uncovers gold pads, which are free space.](demo.gif)

A [real run](https://github.com/HarshDubey23/download-more-ssd/actions/runs/51785736011) on a Windows 11 test machine at GitHub, sped up 330 times: 23.8 GB won back in 55 minutes. It was stopped there, with 16 GB still to go. You do not have to wait for all of it, because what gives most goes first: on the laptop it was made on, 13.2 GB came back in 11 minutes.

**[Download for Windows 10 and 11](https://github.com/HarshDubey23/download-more-ssd/releases/latest/download/DownloadMoreSSD.exe)** · **[Try it on a made-up laptop](https://harshdubey23.github.io/download-more-ssd/)** (sound on) · **[Guess the air](https://harshdubey23.github.io/download-more-ssd/#guess)** (a game, any device)

| 16 to 17 GB | 0 | 66,633 | Under 1 MB |
|---|---|---|---|
| won back from 29 to 30 GB of programs, on three fresh Windows machines full of developer tools | files deleted, and one button puts everything back | files read in full before and after: all the same | one .exe, nothing to install, and nothing is sent to the internet |

On the laptop it was made on, it looked at 1.4 million files and found close to 40 GB in 93 programs. That number is an estimate until you press the button.

What it has really done there so far: Miniconda went from 7.4 to 3.1 GB, Tableau from 1.9 to 0.9 GB, and a run over everything else won 13.2 GB in 11 minutes before it was stopped by hand, with about 22 GB still to go. The drive in that laptop was the slow part. Files were fingerprinted before and after each run (400 the first time, 550 since), and every one of them is unchanged.

## How it works

Windows 10 and 11 can store a program squeezed and unpack it in memory while it is read. Microsoft built this so that Windows would fit on small tablets, and it is still there, behind a command line tool. This program finds your programs and games by itself, tries small pieces of each in memory to see what they would save, and asks Windows to squeeze the ones you leave ticked.

A program that reads a squeezed file gets exactly the bytes it always got. When a program writes to one, for example during an update, Windows unpacks it first. So after big updates there is something to download again.

[CompactGUI](https://github.com/IridiumIO/CompactGUI) has used the same Windows feature for years and has more settings. You pick the folders there; here you press one button.

## Look inside

**Look inside** shows the whole drive as chips. Click one to go into that folder. Press **This week** and the chips heat up: the hotter one glows, the more of it is new. That is the quickest way to find out what filled your SSD since Monday. Type `.mp4` or `node_modules` and it finds every one, with the biggest listed first.

It does not walk through your folders. It reads the table that NTFS keeps of all its files, which is why it is fast: on a Windows 11 machine at GitHub it read 767,868 files in 8 seconds, and a machine with 1.4 million took 10.5. On both, what it found and what Windows says is in use differ by less than 0.5%, once you leave out the few GB that Windows 11 keeps aside for updates. This view only looks. It cannot delete or change anything.

## Why not PC Manager or Disk Cleanup?

Use those too. They delete things: temporary files, caches, old update files, the recycle bin. That helps, and then those places fill up again. This deletes nothing. It makes the programs themselves smaller, which cleaners do not touch.

## How long does it take?

The first look around took up to two and a half minutes on that laptop, and about 20 seconds when repeated soon after. Then what gives most goes first, whichever program it is in. There, 5% of the files hold 86% of the bytes, so most of the room comes early. You always see how much is left and about how long it takes, you can stop at any time, and you can keep using the computer. Files under 64 KB are skipped: they are two thirds of all files and hold 3% of the room.

## What it costs

Measured on that same laptop, on copies of 665 pieces taken at random from its programs:

| | Before | After |
|---|---|---|
| Room on the SSD | 650 MB | 348 MB |
| Reading speed | 593 MB/s | 548 MB/s |

Your numbers will differ. Office, developer tools and older games shrink a lot. Many new games are already squeezed and give little.

## What it leaves alone

- Windows, drivers and virus scanners
- Documents, pictures, videos, music, downloads and OneDrive files
- Browser data, databases, and anything that changed in the last hour (in the last week for programs inside AppData)
- Files that something is writing to at that moment
- Files under 64 KB
- Games that use DirectStorage, because squeezed they would stutter

## Keep it squeezed

Updates bring programs back to their full size. After squeezing, you can turn on **Keep it squeezed**. Once a week Windows then squeezes again what updates brought, without a window.

- It is off until you turn it on, and it needs administrator permission.
- Only the programs you squeezed. One that you put back is not squeezed again.
- A file has to be a week old first, so a program that updates every day is not written again every day.
- It does not start on battery.

For this it puts a copy of the program in `C:\Program Files\Download More SSD`, and a task called Download More SSD in Windows' Task Scheduler. The task runs as SYSTEM, and it opens no window and no port. Turning it off removes both, so turn it off before you delete the program. Which programs you squeezed is noted in the registry (`HKLM\SOFTWARE\DownloadMoreSSD Keep`), also while it is off, and is gone when you have put them all back. Only an administrator can change the copy, the task or the list. The code is [src/keep.cs](src/keep.cs), and [test/keep.mjs](test/keep.mjs) tries it with the real task, also against a program that wants to get at it.

## Undo

Press **Put it all back**. You need the room for it, of course.

It also works without this program. This is Windows' own command for a folder:

```
compact /u /exe /i /s:"C:\Program Files\Some Program"
```

## What if the power goes out?

Windows marks a file as squeezed before it has finished writing the squeezed copy. If the power goes at that moment, the file cannot be read any more, and sometimes Windows even says that it does not exist. Windows' own `compact` command has the same weakness.

The old bytes are still on the drive, though. Start the program again after a power cut: it looks for such files, fetches the old bytes and writes them back into the same file, so its date, its permissions and its other names stay. A power cut during the repair does no harm either. A complete copy is on the drive before the file is touched, and the next start finishes the job.

This was tested in two ways:

- A virtual drive was [pulled out in the middle of the work 432 times](https://github.com/HarshDubey23/download-more-ssd/actions/runs/51346389527), half of them while it was putting everything back. 83 files broke, and all 83 came back exactly as they were.
- 32 files were broken by hand, with a squeezed copy that was missing, empty or nonsense. Some were read-only, hidden, in many pieces, had two names or a very long path. All 32 came back on Windows 11, Server 2022 and Server 2025.

Until you start it again, a program that needs such a file may not open. On a laptop it stops by itself when the battery is under 20% and the charger is not plugged in.

**If you used version 1.0.0:** its repair missed some of these files and could leave the second name of a file broken. If the power went out while it was squeezing, start the new version once.

To know that it was cut off, it writes down the folders in the registry while it works (`HKLM\SOFTWARE\DownloadMoreSSD`, or `HKCU` without administrator permission) and removes that when it is done.

## Should you trust it?

You should not have to.

- It checks itself. 200 files, spread over everything it touches, are read in full before and after and compared. If one ever differs, it puts that file back and stops. Turn on **Read back every file** and it does this for all of them, which takes longer.
- You can start small. **Try only … first** squeezes one program. Use it for a day, then come back.
- The squeezing is done by Windows, not by code from here.

The program is not signed, because a certificate costs money every year, so Windows may warn you about it. You can make it yourself instead: download this repository and double-click `build.cmd`. It uses the C# compiler that is already inside Windows, takes about two seconds and installs nothing.

It asks for administrator permission because that is where programs live. The window is a page served by the program to your own computer only, behind a random key, and nothing is ever sent to the internet. What touches your files is one file: [src/engine.cs](src/engine.cs).

Each release is built by GitHub from the code you see here. You can check that with `gh attestation verify DownloadMoreSSD.exe --repo HarshDubey23/download-more-ssd`.

## How it was tested

Every version is tried on three fresh Windows machines at GitHub, on the programs that are really installed there:

| | Windows Server 2022 | Windows Server 2025 | Windows 11 on ARM |
|---|---|---|---|
| Room won | 17.2 GB of 30.0 | 16.2 GB of 29.0 | 16.5 GB of 28.7 |
| Files read in full before and after | 18,378, all the same | 23,168, all the same | 25,087, all the same |
| 5,000 other files, picked and compared by the test | all the same | all the same | all the same |
| The same 5,000 after putting everything back | all the same | all the same | all the same |
| Command line tools that still answer the same | 28 of 28 | 28 of 28 | 26 of 26 |

These numbers are from [this run](https://github.com/HarshDubey23/download-more-ssd/actions/runs/51369923824). With the squeezed tools, each machine also builds and runs a new C# and a new C program. Then the program is killed at random moments, runs on an almost full drive, and has the drive pulled out under it. [All runs are here](https://github.com/HarshDubey23/download-more-ssd/actions/workflows/check.yml).

## Known limits

- NTFS drives only.
- Tried on one laptop with Windows 11 and on the three machines above. Nobody has tried it on Windows 10 or an old hard disk yet, so reports from those are very welcome.
- Programs from the Microsoft Store are skipped.

## How much of it is air?

Most files take more bytes than they need. Windows can store them tighter and still hand out exactly the same bytes. The difference is air.

| | Takes | Air |
|---|---|---|
| 60,000 handwritten digits | 47 MB | 74% |
| The source code of Linux | 1.6 GB | 72% |
| Human chromosome 21 | 48 MB | 61% |
| An empty Electron app | 375 MB | 46% |
| Everything by Shakespeare | 6 MB | 45% |
| Google Chrome | 551 MB | 42% |
| The code that flew Apollo 11 | 4 MB | 41% |
| Ollama | 2.4 GB | 21% |
| GPT-2 | 548 MB | 13% |
| A photo of the Earth (JPEG) | 7 MB | 0% |

**[Guess the air](https://harshdubey23.github.io/download-more-ssd/#guess)** is a game with 61 of these, also on a phone. Everybody gets the same five each day. You guess, and the press shows you. Below it you can [weigh a folder of your own](https://harshdubey23.github.io/download-more-ssd/#own), on any computer, without installing or uploading anything.

Every number is measured on a fresh Windows machine at GitHub with `compact /exe:xpress8k`, a command inside Windows. **Something is missing? Add one line to [air.json](air.json)**, for example `{"name":"Blender","get":"https://…/blender.zip"}`. A machine measures it in your pull request and tells you the numbers to fill in. Air is no verdict: very good things can be full of it.

## Working on it

```
npm install
npm run build
npm test
npm run hard
```

The game is [src/guess.js](src/guess.js) and its numbers are [air.json](air.json), measured by [test/air.mjs](test/air.mjs) on GitHub's machines only. The tests use the real program on a throwaway folder and compare every byte before and after. `npm run hard` kills it half way, and as administrator it also makes a small virtual drive to fill up and pull out. Most of the code was written with AI and checked that way.

MIT licence.
