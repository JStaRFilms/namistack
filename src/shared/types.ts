export type ClipMeta = {
  path: string;
  name: string;
  durationSec: number | null;
  videoDurationSec?: number;
  durationLabel: string;
  resolution: string;
  videoCodec: string;
  audioCodec: string | null;
  hasVideo: boolean;
  sizeBytes: number | null;
  sizeLabel: string;
  error?: string | null;
};

export type OpenFilesResult = ClipMeta[];
export type WorkbenchImport = { clips: ClipMeta[]; action?: 'convert' | 'split' };

export type ActionKind = 'shrink' | 'convert' | 'merge' | 'split';

export type ShrinkSettings = {
  targetSizeMb: number;
  audioBitrateKbps: number;
  twoPass: boolean;
  videoCodec: string;
  audioCodec: string;
  container: string;
};

export type ConvertSettings = {
  container: string;
  videoCodec: string;
  audioCodec: string;
  qualityMode: 'crf' | 'bitrate' | 'copy';
  crf: number;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
  preset: string;
};

export const audioFormats = {
  mp3: { codec: 'libmp3lame', bitrate: true },
  m4a: { codec: 'aac', bitrate: true },
  wav: { codec: 'pcm_s16le', bitrate: false },
  flac: { codec: 'flac', bitrate: false },
  opus: { codec: 'libopus', bitrate: true }
};

export const isAudioFormat = (format: string): format is keyof typeof audioFormats =>
  Object.hasOwn(audioFormats, format);

export type MergeSettings = {
  container: string;
};

export type SplitSettings = {
  mode: 'exact' | 'lossless';
  durationSeconds: number;
  maxSizeMb: number | null;
};

export type SelectedFlag = {
  name: string;
  enabled: boolean;
  value: string;
};

export type FlagDefinition = {
  name: string;
  description: string;
  category: string;
  takesValue: boolean;
  placeholder?: string;
};

export type AppSettings = {
  ffmpegPath: string;
  ffprobePath: string;
};

export type WorkflowState = {
  action: ActionKind;
  clips: ClipMeta[];
  outputDirectory: string;
  outputName: string;
  shrink: ShrinkSettings;
  convert: ConvertSettings;
  merge: MergeSettings;
  split: SplitSettings;
  flags: SelectedFlag[];
};

export type CommandStep = {
  label: string;
  args: string[];
  durationSec: number;
};

export type CommandPreview = {
  executable: string;
  outputPaths: string[];
  display: string;
  warnings: string[];
  steps: CommandStep[];
};

export type CapabilityStatus = 'ready' | 'missing';

export type FfmpegCapabilities = {
  status: CapabilityStatus;
  ffmpegPath: string | null;
  ffprobePath: string | null;
  flags: FlagDefinition[];
  hwaccels: string[];
  version: string;
  source: 'auto' | 'manual';
  settings: AppSettings;
};

export type JobStatus = 'idle' | 'running' | 'success' | 'error' | 'cancelled';

export type JobSnapshot = {
  status: JobStatus;
  progress: number;
  processedSeconds: number;
  speed: string;
  logs: string[];
  currentStep: string;
  completedOutputs: string[];
  error: string | null;
};

export type JobUpdateListener = (snapshot: JobSnapshot) => void;
