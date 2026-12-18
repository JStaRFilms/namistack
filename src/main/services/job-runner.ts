import { BrowserWindow } from 'electron';
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import type { CommandStep, JobSnapshot, WorkflowState } from '../../shared/types';
import { emptyJobSnapshot } from '../../shared/defaults';
import { cleanupArtifacts, prepareExecution } from './command-builder';
import { loadCapabilities } from './ffmpeg';
import { runSplitStep } from './split';

const JOB_UPDATE_CHANNEL = 'job:update';

type ActiveJob = {
  process: ChildProcessWithoutNullStreams | null;
  snapshot: JobSnapshot;
  cancelled: boolean;
};

let activeJob: ActiveJob | null = null;
let running = false;

const emitJobUpdate = (snapshot: JobSnapshot) => {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.webContents.isDestroyed()) window.webContents.send(JOB_UPDATE_CHANNEL, snapshot);
  }
};

const pushLog = (snapshot: JobSnapshot, line: string) => {
  if (!line.trim()) return snapshot;
  const logs = [...snapshot.logs, line].slice(-200);
  return { ...snapshot, logs };
};

const parseProgress = (
  snapshot: JobSnapshot,
  line: string,
  totalDurationSec: number,
  completedSteps: number,
  totalSteps: number
) => {
  const [key, rawValue] = line.split('=');
  if (!key || rawValue === undefined) return snapshot;

  if (key === 'out_time_ms') {
    const seconds = Number(rawValue) / 1_000_000;
    if (!Number.isFinite(seconds)) return snapshot;
    const stepRatio = totalDurationSec > 0 ? Math.max(0, Math.min(seconds / totalDurationSec, 1)) : 0;
    const progress = Math.min((completedSteps + stepRatio) / Math.max(totalSteps, 1), 1);
    return { ...snapshot, processedSeconds: seconds, progress: Math.max(snapshot.progress, progress) };
  }

  if (key === 'speed') {
    return { ...snapshot, speed: rawValue };
  }

  return snapshot;
};

const runStep = async (
  executable: string,
  step: CommandStep,
  stepIndex: number,
  stepCount: number
) =>
  new Promise<number>((resolve, reject) => {
    const args = ['-progress', 'pipe:1', '-nostats', '-nostdin', ...step.args];
    const proc = spawn(executable, args, { windowsHide: true });

    if (!activeJob) {
      proc.kill();
      reject(new Error('Job runner became unavailable.'));
      return;
    }

    activeJob.process = proc;
    activeJob.snapshot = {
      ...activeJob.snapshot,
      currentStep: step.label,
      progress: Math.max(activeJob.snapshot.progress, stepIndex / stepCount),
      processedSeconds: 0,
      status: 'running'
    };
    emitJobUpdate(activeJob.snapshot);

    let stdoutBuffer = '';
    let stderrBuffer = '';
    let videoFrames = 0;

    proc.stdout.on('data', (chunk) => {
      stdoutBuffer += chunk.toString();
      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop() ?? '';

      if (!activeJob) return;

      for (const line of lines) {
        if (line.startsWith('frame=')) videoFrames = Number(line.slice('frame='.length)) || 0;
        activeJob.snapshot = parseProgress(activeJob.snapshot, line, step.durationSec, stepIndex, stepCount);
      }

      emitJobUpdate(activeJob.snapshot);
    });

    proc.stderr.on('data', (chunk) => {
      stderrBuffer += chunk.toString();
      const lines = stderrBuffer.split(/\r?\n/);
      stderrBuffer = lines.pop() ?? '';

      if (!activeJob) return;

      for (const line of lines) {
        activeJob.snapshot = pushLog(activeJob.snapshot, line);
      }

      emitJobUpdate(activeJob.snapshot);
    });

    proc.on('error', (error) => {
      reject(error);
    });

    proc.on('close', (code) => {
      if (activeJob?.process === proc) activeJob.process = null;
      if (activeJob?.cancelled) {
        resolve(videoFrames);
        return;
      }

      if (code === 0) {
        resolve(videoFrames);
        return;
      }

      reject(new Error([step.label, stderrBuffer || activeJob?.snapshot.logs.at(-1) || `FFmpeg exited with code ${code}`].join(': ')));
    });
  });

export const getJobSnapshot = () => activeJob?.snapshot ?? emptyJobSnapshot;

export const cancelActiveJob = () => {
  if (activeJob?.snapshot.status !== 'running') return false;
  activeJob.cancelled = true;
  activeJob.process?.kill();
  return true;
};

export const runWorkflowJob = async (state: WorkflowState) => {
  if (running) {
    throw new Error('A job is already running.');
  }
  running = true;
  try {
    return await executeWorkflowJob(state);
  } finally {
    running = false;
  }
};

const executeWorkflowJob = async (state: WorkflowState) => {
  const capabilities = await loadCapabilities();
  if (capabilities.status !== 'ready' || !capabilities.ffmpegPath) {
    throw new Error('FFmpeg was not found on PATH.');
  }

  const prepared = await prepareExecution(state, capabilities.ffmpegPath, false);
  if (prepared.steps.length === 0) {
    throw new Error(prepared.preview.warnings[0] ?? 'No FFmpeg command could be created.');
  }

  const job: ActiveJob = {
    process: null,
    cancelled: false,
    snapshot: {
      ...emptyJobSnapshot,
      status: 'running'
    }
  };
  activeJob = job;
  emitJobUpdate(job.snapshot);

  const recordOutput = (file: string) => {
    job.snapshot = {
      ...job.snapshot,
      completedOutputs: [...job.snapshot.completedOutputs, file]
    };
    emitJobUpdate(job.snapshot);
  };

  try {
    for (const [index, step] of prepared.steps.entries()) {
      if (job.cancelled) {
        break;
      }

      const splitOutput = prepared.splitOutputs?.get(index);
      if (splitOutput) {
        const executable = capabilities.ffmpegPath;
        await runSplitStep(
          step, splitOutput,
          (part) => runStep(executable, part, index, prepared.steps.length),
          () => job.cancelled,
          recordOutput
        );
        continue;
      }

      await runStep(capabilities.ffmpegPath, step, index, prepared.steps.length);
      const output = prepared.finishingSteps.get(index);
      if (output && !job.cancelled) recordOutput(output);
    }

    if (job.cancelled) {
      job.snapshot = { ...job.snapshot, status: 'cancelled' };
    } else {
      job.snapshot = {
        ...job.snapshot,
        status: 'success',
        progress: 1,
        error: null
      };
    }
  } catch (error) {
    if (job.cancelled) {
      job.snapshot = { ...job.snapshot, status: 'cancelled' };
    } else {
      job.snapshot = {
        ...job.snapshot,
        status: 'error',
        error: error instanceof Error ? error.message : 'FFmpeg job failed.'
      };
    }
  } finally {
    await cleanupArtifacts(prepared.cleanup);
    job.process = null;
    emitJobUpdate(job.snapshot);
  }

  return job.snapshot;
};

export const jobUpdateChannel = JOB_UPDATE_CHANNEL;
