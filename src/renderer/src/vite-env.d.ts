/// <reference types="vite/client" />

import type {
  AppSettings,
  ClipMeta,
  CommandPreview,
  FfmpegCapabilities,
  JobSnapshot,
  JobUpdateListener,
  OpenFilesResult,
  WorkbenchImport,
  WorkflowState
} from '../../shared/types';

declare global {
  interface Window {
    ffmpegUI: {
      openFiles: () => Promise<OpenFilesResult>;
      takeExplorerFiles: () => Promise<OpenFilesResult>;
      onExplorerFiles: (listener: () => void) => () => void;
      openWorkbench: (clips: ClipMeta[]) => Promise<void>;
      takeWorkbenchImports: () => Promise<WorkbenchImport[]>;
      onWorkbenchImport: (listener: () => void) => () => void;
      copyCommand: (command: string) => Promise<void>;
      revealOutput: (path: string) => Promise<void>;
      checkForUpdates: () => Promise<void>;
      selectOutputDirectory: () => Promise<string | null>;
      selectBinary: () => Promise<string | null>;
      loadCapabilities: () => Promise<FfmpegCapabilities>;
      loadSettings: () => Promise<AppSettings>;
      saveSettings: (settings: AppSettings) => Promise<FfmpegCapabilities>;
      buildPreview: (state: WorkflowState) => Promise<CommandPreview>;
      runWorkflow: (state: WorkflowState) => Promise<JobSnapshot>;
      cancelWorkflow: () => Promise<JobSnapshot>;
      loadJob: () => Promise<JobSnapshot>;
      onJobUpdate: (listener: JobUpdateListener) => () => void;
    };
  }
}

export {};
