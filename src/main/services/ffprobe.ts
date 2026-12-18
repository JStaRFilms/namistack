import { spawn } from 'child_process';
import { basename } from 'path';
import type { ClipMeta } from '../../shared/types';
import { loadCapabilities } from './ffmpeg';

type FfprobeStream = {
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  duration?: string;
  start_time?: string;
  disposition?: { attached_pic?: number };
  tags?: { DURATION?: string };
};

type FfprobeFormat = {
  duration?: string;
  start_time?: string;
  size?: string;
};

type FfprobeOutput = {
  streams?: FfprobeStream[];
  format?: FfprobeFormat;
};

const formatDuration = (seconds: number | null) => {
  if (seconds === null || Number.isNaN(seconds)) return '-';
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return [hrs, mins, secs].map((value) => String(value).padStart(2, '0')).join(':');
};

const formatBytes = (bytes: number | null) => {
  if (bytes === null || Number.isNaN(bytes)) return '-';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
};

const parseNumber = (value?: string) => {
  if (!value) return null;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const parseDurationTag = (value?: string) => {
  const match = /^(\d+):([0-5]\d):([0-5]\d(?:\.\d+)?)$/.exec(value ?? '');
  if (!match) return undefined;
  const seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
};

const parseSize = (value?: string) => {
  if (!value) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
};

const runFfprobe = async (filePath: string) => {
  const capabilities = await loadCapabilities();
  const binary = capabilities.ffprobePath || 'ffprobe';
  const args = ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', filePath];

  return new Promise<string>((resolve, reject) => {
    const proc = spawn(binary, args, { windowsHide: true });
    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    proc.on('error', (error) => reject(error));
    proc.on('close', (code) => {
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(stderr || `${binary} exited with code ${code}`));
      }
    });
  });
};

export const buildErrorClip = (filePath: string, message: string): ClipMeta => ({
  path: filePath,
  name: basename(filePath),
  durationSec: null,
  durationLabel: '-',
  resolution: '-',
  videoCodec: '-',
  audioCodec: null,
  hasVideo: false,
  sizeBytes: null,
  sizeLabel: '-',
  error: message
});

export const probeMedia = async (filePath: string): Promise<ClipMeta> => {
  try {
    const output = await runFfprobe(filePath);
    const parsed = JSON.parse(output) as FfprobeOutput;
    const streams = parsed.streams ?? [];
    const format = parsed.format ?? {};
    const videoStream = streams.find(
      (stream) => stream.codec_type === 'video' && !stream.disposition?.attached_pic
    );
    const audioStream = streams.find((stream) => stream.codec_type === 'audio');
    if (!videoStream && !audioStream) return buildErrorClip(filePath, 'No video or audio stream found.');
    const durationSec =
      parseNumber(format.duration) ?? parseNumber(videoStream?.duration ?? audioStream?.duration);
    const videoDuration = parseNumber(videoStream?.duration);
    const videoStart = parseNumber(videoStream?.start_time) ?? 0;
    const fileStart = parseNumber(format.start_time) ?? 0;
    const sizeBytes = parseSize(format.size);
    const resolution =
      videoStream?.width && videoStream?.height ? `${videoStream.width}x${videoStream.height}` : '-';

    return {
      path: filePath,
      name: basename(filePath),
      durationSec,
      videoDurationSec: videoDuration !== null && videoDuration > 0
        ? videoDuration + Math.max(0, videoStart - fileStart)
        : parseDurationTag(videoStream?.tags?.DURATION),
      durationLabel: formatDuration(durationSec),
      resolution,
      videoCodec: videoStream?.codec_name ?? '-',
      audioCodec: audioStream?.codec_name ?? null,
      hasVideo: Boolean(videoStream),
      sizeBytes,
      sizeLabel: formatBytes(sizeBytes),
      error: null
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ffprobe failed';
    return buildErrorClip(filePath, message);
  }
};
