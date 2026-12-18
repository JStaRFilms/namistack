# NamiStack

NamiStack is a Windows app for compressing, converting, merging, and splitting media with FFmpeg.

## Download for Windows

[Download the latest release](https://github.com/JStaRFilms/namistack/releases/latest).

- **Setup EXE:** Installs NamiStack, adds the Explorer actions, and enables automatic updates.
- **Portable EXE:** Runs without installation. Download a new copy when you want to update.

Both builds need [FFmpeg and FFprobe](https://ffmpeg.org/download.html#build-windows). If NamiStack can't find them on PATH, point it to the EXEs in **Settings**. Unsigned builds may show a Windows SmartScreen warning.

## Work with media

- **Work from Explorer.** Right-click a video and open the **NamiStack** menu to compress, convert, or split it. For audio files, choose **Convert with NamiStack**. On Windows 11, look under **Show more options**. To compress a batch, select all the videos and choose **Send to > Compress with NamiStack**. **Open NamiStack** carries the popup's selection into the workbench.
- **Manage your list.** Add media, remove individual files, or use **Clear list** before starting another job.
- **Merge in order.** Use the up and down buttons to put compatible clips in playback order, then choose **Merge clips**. The top clip plays first.
- **Split by duration.** Choose **Exact duration** for MP4 parts with an optional maximum size per part. Choose **Lossless** to copy the original streams into MKV parts, with cuts at existing keyframes.
- **Convert video or audio.** Choose MP3, M4A, WAV, FLAC, or Opus to convert audio files or extract audio from a video.
- **Reuse a command.** For Shrink, Convert, and Merge, choose **Copy command** to put the PowerShell command on the clipboard.

Shrink and Convert create one file per input. If a name already exists, NamiStack adds a number to the new filename. Use **Show in folder** to find each completed file.

For example, open a seven-minute video in **Split video**, choose **Exact duration**, set **Minutes** to `1`, **Seconds** to `30`, and **Maximum size per part (MB)** to `15`. You'll get four 90-second MP4s and a 60-second tail. If a part can't fit under the cap, NamiStack reports the failure rather than saving an oversized part.

## Tech Stack

- Electron
- React
- TypeScript
- Vite / electron-vite
- Tailwind CSS v4

## Requirements

- Windows 10 or newer
- `ffmpeg.exe` and `ffprobe.exe` available on PATH, or set manually inside the app
- `pnpm` for development

## Getting Started

Install dependencies:

```bash
pnpm install
```

Run the app in development:

```bash
pnpm dev
```

Or use the alias:

```bash
pnpm start
```

Build the app:

```bash
pnpm build
```

Package Windows installers and portable builds:

```bash
pnpm dist:win
```

Build just the portable EXE:

```bash
pnpm dist:portable
```

## FFmpeg Setup

NamiStack tries to detect FFmpeg and FFprobe automatically. If that fails, open the Settings panel and point it at the right paths.

- `ffmpeg.exe`
- `ffprobe.exe`

It will remember those paths locally.

## Repository Layout

- `src/main` - Electron main process and FFmpeg plumbing
- `src/preload` - secure bridge into the renderer
- `src/renderer` - React UI
- `src/shared` - shared types and defaults
- `docs` - build notes, feature docs, and handoff material
- `assets/brand` - logo and icon assets

## Packaging

Windows packaging is configured in `package.json` with:

- NSIS installer output
- portable build output
- custom app icon

Build artifacts are written to `release/`.

See the [release and signing guide](docs/RELEASE.md) to publish an update.

Copyright © J Star Film Studios.
