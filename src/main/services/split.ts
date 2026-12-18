import { constants, promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { emptyCommandPreview } from '../../shared/defaults';
import type { ClipMeta, CommandStep, WorkflowState } from '../../shared/types';
import type { PreparedExecution } from './command-builder';

type SplitDestination = { directory: string; stem: string };

export type SplitOutput = SplitDestination & (
  | { mode: 'exact'; index: number; maxBytes: number | null; hasAudio: boolean }
  | { mode: 'lossless'; directoryOfParts: string; prefix: string }
);

const splitDuration = (clip: ClipMeta) => clip.videoDurationSec ?? clip.durationSec ?? 0;
const partNumber = (index: number) => String(index).padStart(3, '0');

export const splitValidation = ({ clips, split }: WorkflowState) => {
  if (!clips.every((clip) => clip.hasVideo)) return 'Split needs a video in every input.';
  if (!Number.isFinite(split.durationSeconds) || split.durationSeconds < 1) {
    return 'Enter a part duration of at least one second.';
  }
  if (split.maxSizeMb !== null && !Number.isSafeInteger(Math.floor(split.maxSizeMb * 1_000_000))) {
    return 'Enter a valid maximum size per part.';
  }
  if (split.maxSizeMb !== null && split.maxSizeMb <= 0) return 'Enter a maximum size greater than zero.';
  if (split.mode === 'lossless') {
    return split.maxSizeMb === null ? null : 'Choose Exact duration to set a maximum size.';
  }
  return clips.every((clip) => Number.isFinite(splitDuration(clip)) && splitDuration(clip) > 0)
    ? null : 'Exact splitting needs a readable video duration.';
};

const partPath = (destination: SplitOutput, index: number, suffix = '') => {
  const extension = destination.mode === 'exact' ? 'mp4' : 'mkv';
  return path.join(destination.directory, `${destination.stem}-part-${partNumber(index)}${suffix}.${extension}`);
};

export const prepareSplit = async (
  state: WorkflowState,
  executable: string,
  previewMode: boolean
): Promise<PreparedExecution> => {
  const stages = previewMode ? '' : await fs.mkdtemp(path.join(tmpdir(), 'namistack-split-'));
  const splitOutputs = new Map<number, SplitOutput>();
  const steps: CommandStep[] = [];
  const outputPaths: string[] = [];
  const { mode, durationSeconds, maxSizeMb } = state.split;
  const maxBytes = maxSizeMb === null ? null : Math.floor(maxSizeMb * 1_000_000);

  for (const [sourceIndex, clip] of state.clips.entries()) {
    const prefix = `input-${sourceIndex}-part-`;
    const durationSec = splitDuration(clip);
    const customName = state.outputName.trim();
    const extension = mode === 'exact' ? '.mp4' : '.mkv';
    const prefixWithoutExtension = customName.toLowerCase().endsWith(extension)
      ? customName.slice(0, -extension.length)
      : customName;
    const stem = prefixWithoutExtension || path.parse(clip.name).name;
    const destination = { directory: path.resolve(state.outputDirectory.trim() || path.dirname(clip.path)), stem };

    if (mode === 'lossless') {
      splitOutputs.set(steps.length, { ...destination, mode, directoryOfParts: stages, prefix });
      steps.push({
        label: clip.name,
        durationSec,
        args: [
          '-y', '-i', clip.path, '-map', '0:V:0', '-map', '0:a?',
          '-c', 'copy', '-f', 'segment', '-segment_time', String(durationSeconds),
          '-segment_start_number', '1', '-reset_timestamps', '1',
          path.join(stages.replaceAll('%', '%%'), `${prefix}%08d.mkv`)
        ]
      });
      continue;
    }

    const partCount = Math.ceil(durationSec / durationSeconds);
    for (let part = 0; part < partCount; part += 1) {
      const start = part * durationSeconds;
      const length = Math.min(durationSeconds, durationSec - start);
      const output: SplitOutput = { ...destination, mode, index: part + 1, maxBytes, hasAudio: !!clip.audioCodec };
      splitOutputs.set(steps.length, output);
      outputPaths.push(partPath(output, part + 1));
      steps.push({
        label: `${clip.name} (part ${part + 1} of ${partCount})`,
        durationSec: length,
        args: [
          '-y', '-ss', start.toFixed(6), '-i', clip.path, '-t', length.toFixed(6),
          '-map', '0:V:0', '-map', '0:a:0?', '-abort_on', 'empty_output',
          '-c:v', 'libx264', '-preset', 'fast', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2',
          '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart',
          path.join(stages, `${prefix}${part + 1}.mp4`)
        ]
      });
    }
  }

  return {
    steps,
    splitOutputs,
    finishingSteps: new Map(),
    cleanup: stages ? [{ kind: 'directory', target: stages }] : [],
    preview: {
      ...emptyCommandPreview,
      executable,
      outputPaths,
      steps,
      warnings: mode === 'lossless' ? ['Lossless cuts start at existing keyframes. Part lengths can vary.'] : []
    }
  };
};

const publishPart = async (stagedPath: string, destination: SplitOutput, index: number) => {
  for (let collision = 1; ; collision += 1) {
    const output = partPath(destination, index, collision === 1 ? '' : `-${collision}`);
    try {
      await fs.copyFile(stagedPath, output, constants.COPYFILE_EXCL);
      await fs.rm(stagedPath, { force: true }).catch(() => {});
      return output;
    } catch (error) {
      if (!(error && typeof error === 'object' && 'code' in error && error.code === 'EEXIST')) throw error;
    }
  }
};

const cappedArgs = (step: CommandStep, hasAudio: boolean, budget: number) => {
  const totalKbps = Math.floor(budget * 8 / (Math.max(step.durationSec, 1) * 1000));
  const audioKbps = hasAudio ? Math.min(128, Math.max(16, Math.floor(totalKbps / 3))) : 0;
  const videoKbps = totalKbps - audioKbps;
  if (videoKbps < 16) return null;
  return [
    ...step.args.slice(0, -1),
    '-b:v', `${videoKbps}k`, '-maxrate', `${videoKbps}k`, '-bufsize', `${videoKbps}k`,
    ...(hasAudio ? ['-b:a', `${audioKbps}k`] : []),
    step.args[step.args.length - 1]
  ];
};

export const runSplitStep = async (
  step: CommandStep,
  output: SplitOutput,
  run: (step: CommandStep) => Promise<number>,
  isCancelled: () => boolean,
  onOutput: (file: string) => void
) => {
  if (output.mode === 'lossless') {
    await run(step);
    if (isCancelled()) return;
    const entries = (await fs.readdir(output.directoryOfParts)).filter((entry) => entry.startsWith(output.prefix)).sort();
    if (!entries.length) throw new Error(`${step.label} did not produce any parts.`);
    for (const [index, entry] of entries.entries()) {
      if (isCancelled()) break;
      onOutput(await publishPart(path.join(output.directoryOfParts, entry), output, index + 1));
    }
    return;
  }

  const stagedPath = step.args[step.args.length - 1];
  let budget = (output.maxBytes ?? 0) * 0.88;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (isCancelled()) return;
    const args = output.maxBytes === null ? step.args : cappedArgs(step, output.hasAudio, budget);
    if (!args) break;
    const videoFrames = await run({ ...step, args, label: attempt ? `${step.label}, retrying at a lower bitrate` : step.label });
    if (isCancelled()) return;
    if (videoFrames === 0) throw new Error(`${step.label} contains no video frames.`);
    const { size } = await fs.stat(stagedPath);
    if (output.maxBytes === null || size <= output.maxBytes) {
      if (!isCancelled()) onOutput(await publishPart(stagedPath, output, output.index));
      return;
    }
    budget *= Math.min(0.8, 0.85 * output.maxBytes / size);
  }
  throw new Error(`${step.label} could not fit under the maximum size. Try a shorter duration or a larger cap.`);
};
