import { randomUUID } from 'crypto';
import { existsSync, promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import type {
  ClipMeta,
  CommandPreview,
  CommandStep,
  SelectedFlag,
  WorkflowState
} from '../../shared/types';
import { audioFormats, isAudioFormat } from '../../shared/types';
import { emptyCommandPreview } from '../../shared/defaults';
import { prepareSplit, splitValidation, type SplitOutput } from './split';

type CleanupTarget =
  | { kind: 'file'; target: string }
  | { kind: 'directory'; target: string }
  | { kind: 'prefix'; target: string };

export type PreparedExecution = {
  preview: CommandPreview;
  steps: CommandStep[];
  cleanup: CleanupTarget[];
  finishingSteps: Map<number, string>;
  splitOutputs?: Map<number, SplitOutput>;
};

type StepBuildResult = {
  warnings: string[];
  steps: CommandStep[];
  cleanup: CleanupTarget[];
};

const quote = (value: string) => "'" + value.replace(/['\u2018-\u201B]/g, '$&$&') + "'";
const pathKey = (value: string) => path.resolve(value).toLowerCase();

const appendFlags = (args: string[], flags: SelectedFlag[]) => {
  for (const flag of flags) {
    if (!flag.enabled) continue;
    args.push(flag.name);
    if (flag.value.trim()) {
      args.push(flag.value.trim());
    }
  }
};

const resolveOutputPath = (
  state: WorkflowState, clip: ClipMeta, reserved: Set<string>, extension: string, defaultSuffix: string
) => {
  const directory = state.outputDirectory.trim() || path.dirname(clip.path);
  const name = state.outputName.trim() || `${path.parse(clip.name).name}-${defaultSuffix}`;
  const stem = name.toLowerCase().endsWith(`.${extension}`) ? name.slice(0, -extension.length - 1) : name;
  let output = path.resolve(directory, `${stem}.${extension}`);
  let suffix = 2;

  while (reserved.has(pathKey(output)) || existsSync(output)) {
    output = path.resolve(directory, `${stem}-${suffix++}.${extension}`);
  }

  reserved.add(pathKey(output));
  return output;
};

const totalDuration = (clips: ClipMeta[]) =>
  clips.reduce((total, clip) => total + (clip.durationSec ?? 0), 0);

const buildDisplay = (executable: string, steps: CommandStep[], setup = '', cleanup: CleanupTarget[] = []) => {
  const commands = steps.map((step) =>
    `  & ${[executable, ...step.args].map(quote).join(' ')}
  if ($LASTEXITCODE -ne 0) { throw 'FFmpeg failed.' }`
  );
  const removal = cleanup.map(({ kind, target }) => kind === 'file'
    ? `  Remove-Item -LiteralPath ${quote(target)} -ErrorAction SilentlyContinue`
    : `  Get-ChildItem -LiteralPath ${quote(path.dirname(target))} -Filter ${quote(path.basename(target) + '*')} | Remove-Item`
  );
  return [
    setup,
    removal.length ? 'try {' : '',
    ...commands,
    removal.length ? '} finally {' : '',
    ...removal,
    removal.length ? '}' : ''
  ].filter(Boolean).join('\n');
};

const shrinkBitrate = (durationSec: number, targetSizeMb: number, audioBitrateKbps: number) => {
  const targetKilobits = targetSizeMb * 8192;
  const audioKilobits = audioBitrateKbps * durationSec;
  const videoKbps = Math.floor((targetKilobits - audioKilobits) / Math.max(durationSec, 1));
  return Math.max(videoKbps, 150);
};

const vp9SpeedArgs = ['-cpu-used', '4', '-row-mt', '1'];

const shrinkSteps = (
  state: WorkflowState,
  input: ClipMeta,
  outputPath: string
): StepBuildResult => {
  const warnings: string[] = [];
  const durationSec = input.durationSec ?? 0;

  if (!durationSec) {
    warnings.push('Duration could not be read, so shrink-to-size cannot estimate output accurately.');
  }

  if (state.shrink.targetSizeMb < 5) {
    warnings.push('Very small targets can look poor or fail on longer clips.');
  }

  const videoBitrate = shrinkBitrate(durationSec || 1, state.shrink.targetSizeMb, input.audioCodec ? state.shrink.audioBitrateKbps : 0);
  const videoArgs = [
    '-i',
    input.path,
    '-map', '0:V:0',
    '-c:v',
    state.shrink.videoCodec,
    '-b:v',
    `${videoBitrate}k`,
    '-maxrate',
    `${videoBitrate}k`,
    '-bufsize',
    `${videoBitrate * 2}k`,
    ...(state.shrink.videoCodec === 'libvpx-vp9' ? vp9SpeedArgs : [])
  ];
  const baseArgs = [
    '-n', ...videoArgs, '-map', '0:a:0?',
    '-c:a',
    state.shrink.container === 'webm' ? 'libopus' : state.shrink.audioCodec,
    '-b:a',
    `${state.shrink.audioBitrateKbps}k`
  ];

  if (!state.shrink.twoPass) {
    const args = [...baseArgs];
    appendFlags(args, state.flags);
    args.push(outputPath);

    return {
      warnings,
      steps: [{ label: input.name, args, durationSec }],
      cleanup: []
    };
  }

  const passLogBase = path.join(os.tmpdir(), `namistack-pass-${randomUUID()}`);
  const nullSink = process.platform === 'win32' ? 'NUL' : '/dev/null';

  const firstPass = ['-y', ...videoArgs, '-pass', '1', '-passlogfile', passLogBase];
  appendFlags(firstPass, state.flags);
  firstPass.push('-an', '-f', 'null', nullSink);
  const secondPass = [...baseArgs, '-pass', '2', '-passlogfile', passLogBase];
  appendFlags(secondPass, state.flags);
  secondPass.push(outputPath);

  return {
    warnings,
    steps: [
      { label: `${input.name} (pass 1 of 2)`, args: firstPass, durationSec },
      { label: `${input.name} (pass 2 of 2)`, args: secondPass, durationSec }
    ],
    cleanup: [{ kind: 'prefix', target: passLogBase }]
  };
};

const convertSteps = (state: WorkflowState, input: ClipMeta, outputPath: string): StepBuildResult => {
  const warnings: string[] = [];
  const args = ['-n', '-i', input.path];

  if (isAudioFormat(state.convert.container)) {
    const format = audioFormats[state.convert.container];
    args.push('-map', '0:a:0', '-c:a', format.codec);
    if (format.bitrate) args.push('-b:a', `${state.convert.audioBitrateKbps}k`);
  } else if (state.convert.qualityMode === 'copy') {
    args.push('-c', 'copy');
  } else {
    args.push('-c:v', state.convert.videoCodec, '-c:a', state.convert.audioCodec);
    if (state.convert.videoCodec === 'libvpx-vp9') args.push(...vp9SpeedArgs);
    if (state.convert.videoCodec !== 'copy') {
      if (state.convert.qualityMode === 'crf') {
        args.push('-crf', String(state.convert.crf));
        if (state.convert.videoCodec === 'libvpx-vp9') args.push('-b:v', '0');
        else args.push('-preset', state.convert.preset);
      } else {
        args.push('-b:v', `${state.convert.videoBitrateKbps}k`);
      }
    }
    if (state.convert.qualityMode === 'bitrate' && state.convert.audioCodec !== 'copy') {
      args.push('-b:a', `${state.convert.audioBitrateKbps}k`);
    }
  }

  if (state.convert.container === 'mp4' && state.convert.videoCodec === 'libx264') {
    warnings.push('Use -movflags faststart if the file will be streamed on the web.');
  }

  appendFlags(args, state.flags);
  args.push(outputPath);

  return {
    warnings,
    steps: [{ label: input.name, args, durationSec: input.durationSec ?? 0 }],
    cleanup: []
  };
};

const escapeConcatPath = (filePath: string) => filePath.replace(/'/g, "'\\''");

const validateMerge = (clips: ClipMeta[]) => {
  const warnings: string[] = [];
  const [first] = clips;

  if (!first) return warnings;

  for (const clip of clips.slice(1)) {
    if (clip.resolution !== first.resolution) {
      warnings.push('Merge inputs have mixed resolutions. Lossless concat may fail.');
      break;
    }
  }

  for (const clip of clips.slice(1)) {
    if (clip.videoCodec !== first.videoCodec || clip.audioCodec !== first.audioCodec) {
      warnings.push('Merge inputs have mixed codecs. FFmpeg may reject -c copy.');
      break;
    }
  }

  return warnings;
};

export const buildCommandPreview = async (
  state: WorkflowState,
  executable = 'ffmpeg'
): Promise<CommandPreview> => (await prepareExecution(state, executable, true)).preview;

export const prepareExecution = async (
  state: WorkflowState,
  executable = 'ffmpeg',
  previewMode = false
): Promise<PreparedExecution> => {
  const steps: CommandStep[] = [];
  const cleanup: CleanupTarget[] = [];
  const finishingSteps = new Map<number, string>();
  const preview: CommandPreview = { ...emptyCommandPreview, executable, steps };
  const blocked = (message: string) => ({
    preview: { ...preview, warnings: [message] }, steps, cleanup, finishingSteps
  });

  const { clips } = state;
  if (!clips.length) return blocked('Add media to get started.');
  const failed = clips.find((clip) => clip.error);
  if (failed) return blocked(`Remove or reopen ${failed.name} before running.`);
  if (state.action === 'merge' && clips.length < 2) return blocked('Add at least two clips to merge.');
  if (state.action !== 'merge' && clips.length > 1 && state.outputName.trim()) {
    return blocked('Clear the output name to use each input’s name for the batch.');
  }
  if (/[<>:"/\\|?*\x00-\x1f]/.test(state.outputName) || ['.', '..'].includes(state.outputName.trim())) {
    return blocked('Enter a file name without folder separators or reserved characters.');
  }
  if (state.action === 'split') {
    const problem = splitValidation(state);
    return problem ? blocked(problem) : prepareSplit(state, executable, previewMode);
  }
  if (state.action === 'shrink') {
    if (!Number.isFinite(state.shrink.targetSizeMb) || state.shrink.targetSizeMb < 1) {
      return blocked('Enter a target size of at least 1 MB.');
    }
    if (!clips.every((clip) => clip.hasVideo)) return blocked('Shrink requires video in every input.');
    if (state.shrink.container === 'webm' && state.shrink.videoCodec !== 'libvpx-vp9') {
      return blocked('Choose VP9 for WebM.');
    }
    if (state.shrink.container === 'mp4' && state.shrink.videoCodec === 'libvpx-vp9') {
      return blocked('Choose MKV or WebM for VP9.');
    }
  }
  if (state.action === 'convert') {
    const audio = isAudioFormat(state.convert.container);
    if (!clips.every((clip) => audio ? clip.audioCodec : clip.hasVideo)) {
      return blocked(audio ? 'Choose inputs that all have audio.' : 'Choose an audio format for audio-only files.');
    }
  }
  if (state.action === 'merge') {
    if (clips.some((clip) => clip.hasVideo !== clips[0].hasVideo)) {
      return blocked('Select either video clips or audio clips to merge.');
    }
    const [mismatch] = validateMerge(clips);
    if (mismatch) return blocked(mismatch);
  }

  const warnings = new Set<string>();
  const reserved = new Set(clips.map((clip) => pathKey(clip.path)));
  let setup = '';

  if (state.action === 'merge') {
    const outputPath = resolveOutputPath(state, clips[0], reserved, state.merge.container, 'merged');
    const concatPath = path.join(os.tmpdir(), `namistack-concat-${randomUUID()}.txt`);
    const concatBody = clips.map((clip) => `file '${escapeConcatPath(clip.path.replace(/\\/g, '/'))}'`).join('\n');
    if (!previewMode) await fs.writeFile(concatPath, concatBody, 'utf8');
    setup = `[System.IO.File]::WriteAllText(${quote(concatPath)}, ${quote(concatBody)}, [System.Text.UTF8Encoding]::new($false))`;
    cleanup.push({ kind: 'file', target: concatPath });
    const args = ['-n', '-f', 'concat', '-safe', '0', '-i', concatPath, '-c', 'copy'];
    appendFlags(args, state.flags);
    steps.push({ label: 'Merge clips', args: [...args, outputPath], durationSec: totalDuration(clips) });
    finishingSteps.set(0, outputPath);
  } else {
    for (const clip of clips) {
      const output = resolveOutputPath(state, clip, reserved, state[state.action].container,
        state.action === 'shrink' ? 'shrunk' : 'converted');
      const result = state.action === 'shrink'
        ? shrinkSteps(state, clip, output)
        : convertSteps(state, clip, output);
      steps.push(...result.steps);
      cleanup.push(...result.cleanup);
      finishingSteps.set(steps.length - 1, output);
      for (const warning of result.warnings) warnings.add(warning);
    }
  }
  return {
    preview: {
      ...preview,
      outputPaths: [...finishingSteps.values()],
      display: buildDisplay(executable, steps, setup, cleanup),
      warnings: [...warnings]
    },
    steps,
    cleanup,
    finishingSteps
  };
};

export const cleanupArtifacts = async (targets: CleanupTarget[]) => {
  await Promise.all(
    targets.map(async (target) => {
      try {
        if (target.kind !== 'prefix') {
          await fs.rm(target.target, { force: true, recursive: target.kind === 'directory' });
          return;
        }

        const directory = path.dirname(target.target);
        const basename = path.basename(target.target);
        const entries = await fs.readdir(directory);
        await Promise.all(
          entries
            .filter((entry) => entry.startsWith(basename))
            .map((entry) => fs.rm(path.join(directory, entry), { force: true }))
        );
      } catch {
        return;
      }
    })
  );
};
