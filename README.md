# Download More SSD

The "download more RAM" joke, except this one works. One button, and the programs on your Windows PC take less room. They keep running, and no file is deleted.

![The window is a drawing of your SSD. Each black chip is a program. A steel press squeezes them one by one and uncovers gold pads, which are free space.](demo.gif)

**[Try it on a made-up laptop](https://harshdubey23.github.io/download-more-ssd/)** · **[Download for Windows 10 and 11](https://github.com/HarshDubey23/download-more-ssd/releases/latest/download/DownloadMoreSSD.exe)**

On the laptop it was made on, it looked at 1.4 million files in about half a minute and found close to 40 GB in 93 programs. That number is an estimate until you press the button.

What it has really done there so far: Miniconda went from 7.4 to 3.1 GB, Tableau from 1.9 to 0.9 GB, and a run over everything else won 13.2 GB in 11 minutes before it was stopped by hand, with about 22 GB still to go. The drive in that laptop was the slow part. Files were fingerprinted before and after each run (400 the first time, 550 since), and every one of them is unchanged.

## How it works

Windows 10 and 11 can store a program squeezed and unpack it in memory while it is read. Microsoft built this so that Windows would fit on small tablets, and it is still there, behind a command line tool. This program finds your programs and games by itself, tries small pieces of each in memory to see what they would save, and asks Windows to squeeze the ones you leave ticked.

A program that reads a squeezed file gets exactly the bytes it always got. When a program writes to one, for example during an update, Windows unpacks it first. So after big updates there is something to download again.

## Why not PC Manager or Disk Cleanup?

Use those too. They delete things: temporary files, caches, old update files, the recycle bin. That helps, and then those places fill up again. This deletes nothing. It makes the programs themselves smaller, which cleaners do not touch.

## How long does it take?

What gives most goes first, whichever program it is in. On that laptop 5% of the files hold 86% of the bytes, so most of the room comes early. You always see how much is left and about how long it takes, you can stop at any time, and you can keep using the computer. Files under 64 KB are skipped: they are two thirds of all files and hold 3% of the room.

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

## Undo

Press **Put it all back**. You need the room for it, of course.

It also works without this program. This is Windows' own command for a folder:

```
compact /u /exe /i /s:"C:\Program Files\Some Program"
```

## Should you trust it?

You should not have to.

- It checks itself. 200 files, spread over everything it touches, are read in full before and after and compared. If one ever differs, it puts that file back and stops. Turn on **Read back every file** and it does this for all of them, which takes longer.
- You can start small. **Try only … first** squeezes one program. Use it for a day, then come back.
- The squeezing is done by Windows, not by code from here.

The program is not signed, because a certificate costs money every year, so Windows may warn you about it. You can make it yourself instead: download this repository and double-click `build.cmd`. It uses the C# compiler that is already inside Windows, takes about two seconds and installs nothing.

It asks for administrator permission because that is where programs live. The window is a page served by the program to your own computer only, behind a random key, and nothing is ever sent to the internet. What touches your files is one file: [src/engine.cs](src/engine.cs).

Each release is built by GitHub from the code you see here. You can check that with `gh attestation verify DownloadMoreSSD.exe --repo HarshDubey23/download-more-ssd`.

## Known limits

- NTFS drives only.
- It has been tried on one laptop with Windows 11 so far. Reports from Windows 10, ARM and old hard disks are very welcome.
- Programs from the Microsoft Store are skipped.

[CompactGUI](https://github.com/IridiumIO/CompactGUI) uses the same Windows feature and has more settings. You pick the folders there; here you press one button.

## Working on it

```
npm install
npm run build
npm test
```

The tests use the real program on a throwaway folder and compare every byte before and after. Most of the code was written with AI and checked that way.

MIT licence.
