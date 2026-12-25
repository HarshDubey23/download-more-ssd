# Download More SSD

[English](README.md) · **简体中文** · [हिन्दी](README.hi.md)

还记得“下载更多内存”那个老笑话吗？这一次是真的。按一个按钮，Windows 电脑上已安装的程序就会占用更少的空间。程序照常运行，不删除任何文件。

现在正是时候：2026 年第三季度，256 GB 固态硬盘的合约价是[一年前的四倍](https://www.notebookcheck.net/SSD-prices-explode-by-303-in-a-year-as-AI-fuels-NAND-flash-shortage.1433261.0.html)。

![窗口里画着你的固态硬盘。每个黑色芯片是一个程序，压力机把它们逐个压小，露出的金色触点就是空出来的空间。](demo.gif)

这是在 GitHub 的一台 Windows 11 测试机上的[真实运行](https://github.com/HarshDubey23/download-more-ssd/actions/runs/51785736011)，加速 330 倍：55 分钟腾出 23.8 GB。随后停止，当时还有 16 GB 可以腾出。不必等它全部跑完，因为最能省空间的文件最先处理：在开发它的那台笔记本上，11 分钟就腾出了 13.2 GB。

**[下载（Windows 10 / 11）](https://github.com/HarshDubey23/download-more-ssd/releases/latest/download/DownloadMoreSSD.exe)** · **[在网页上试用（虚拟电脑）](https://harshdubey23.github.io/download-more-ssd/)** · **[小游戏：猜猜里面有多少“空气”](https://harshdubey23.github.io/download-more-ssd/#guess)**

| 16～17 GB | 0 | 66,633 | 不到 1 MB |
|---|---|---|---|
| 在三台全新的 Windows 机器上（装有大量开发工具），从 29～30 GB 的程序里省出来 | 个文件被删除，一键即可全部还原 | 个文件在压缩前后完整读取并对比，全部一致 | 单个 exe，免安装，不向互联网发送任何数据 |

## 原理

Windows 10 和 11 可以把程序压缩存放，读取时再在内存中解压。程序读到的内容一个字节都不会变。微软当初做这个功能，是为了让 Windows 装进小容量的平板，后来它一直藏在命令行工具 `compact` 里。

本程序会自动找出已安装的程序和游戏，先在内存里试压一小部分，估算能省多少，再让 Windows 压缩你勾选的那些。程序更新时，Windows 会先把相关文件还原，所以大更新之后可以再压一次。

[CompactGUI](https://github.com/IridiumIO/CompactGUI) 多年来使用的是同一个 Windows 功能，选项也更多。它需要你自己挑选文件夹，这里只要按一个按钮。

## 代价

在一台普通笔记本上，从已安装的程序里随机抽取 665 个片段测得：

| | 压缩前 | 压缩后 |
|---|---|---|
| 占用空间 | 650 MB | 348 MB |
| 读取速度 | 593 MB/s | 548 MB/s |

你的数字会有所不同。Office、开发工具和较老的游戏能省很多；许多新游戏本身已经压缩过，省不了多少。

## 不会碰的东西

- Windows 本身、驱动程序、杀毒软件
- 文档、图片、视频、音乐、下载文件夹和 OneDrive 文件
- 浏览器数据、数据库，以及最近一小时内改动过的文件
- 小于 64 KB 的文件
- 使用 DirectStorage 的游戏，压缩后会卡顿

## 保持压缩

程序更新后，新文件又会变回原来的大小。压缩完成后，可以打开 **Keep it squeezed**：Windows 每周在后台把更新带来的文件重新压缩一次，不弹出窗口。

- 默认关闭，打开时需要管理员权限。
- 只处理你自己压缩过的程序；已经还原的程序不会再被压缩。
- 文件满一周后才会处理；用电池供电时不会启动。
- 它会在 `C:\Program Files\Download More SSD` 放一份程序副本，并在任务计划程序里新建一个任务（以 SYSTEM 身份运行，只有管理员能修改）。关闭后两者都会删除，所以删除本程序之前请先关闭它。
- 你压缩过哪些程序会记录在注册表里（关闭时也保留），全部还原后自动清除。

## 还原

点击 **Put it all back**（全部还原），前提是硬盘有足够的空间。不用本程序也可以，这是 Windows 自带的命令：

```
compact /u /exe /i /s:"C:\Program Files\Some Program"
```

## 使用前请了解

- 界面目前只有英文。
- 程序没有代码签名，Windows 可能会弹出警告。你也可以自己编译：下载本仓库，双击 `build.cmd`，大约两秒，不需要安装任何东西。
- 压缩过程中如果断电，正在处理的那个文件可能暂时打不开。重新运行本程序就会自动修复。测试中，虚拟硬盘在工作途中被强行断开 432 次，损坏的 83 个文件全部恢复原样。
- 只支持 NTFS 硬盘，会跳过微软商店的应用。
- 目前只在一台 Windows 11 笔记本和 GitHub 的三台机器上测试过，还没有人在 Windows 10 上试过。

完整的说明、测试方法和数据见[英文版 README](README.md)。这份翻译还没有经过母语者校对，欢迎指正。
