# Windows workflow revamp

Select videos in Explorer and choose **Send to > Compress with NamiStack**. A compact window shows the selected files and the target size per video. Output defaults to each video's own folder. The workbench uses the same batch runner, with controls to remove clips, clear the list, and change merge order.

Conversion supports audio files and audio extraction. FFprobe identifies real video and audio streams, including files with album art. The renderer sends ordered inputs and settings through the existing preload bridge. The main process builds one FFmpeg job per input for shrink and convert, or a single concat job for merge. FFmpeg runs sequentially and reports progress through the existing job channel.

The Windows installer adds and removes the NamiStack submenu for video files and the Send to shortcut for batch compression. Opening the workbench from the popup adds its selected clips to the media list. The Explorer Convert and Split actions open the selected clip in a separate window when the workbench is already open. Installed copies get updates from GitHub Releases. The portable copy remains available for manual downloads. Both use the studio's branding and can use its Azure signing profile.

Settings still use the existing local JSON file. There is no database or schema migration.

## Split videos

Choose **Split video** and set a duration for each part. **Exact duration** re-encodes to MP4 and cuts at the closest frame. An optional maximum size applies to each part, including the shorter last part. One MB is 1,000,000 bytes. NamiStack checks the actual file size before adding a part to the completed outputs. **Lossless** copies streams into MKV and starts each part on an existing keyframe. Cut times may shift.

Split settings travel through the existing workflow IPC. The main process builds the FFmpeg steps, runs them through the job runner, and reports completed parts individually. Settings are kept in the current workbench session. There are no database changes.
