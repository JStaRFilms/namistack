import { contextBridge, ipcRenderer } from 'electron';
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
} from '../shared/types';

contextBridge.exposeInMainWorld('ffmpegUI', {
  openFiles: (): Promise<OpenFilesResult> => ipcRenderer.invoke('media:open'),
  takeExplorerFiles: (): Promise<OpenFilesResult> => ipcRenderer.invoke('media:take-explorer-files'),
  onExplorerFiles: (listener: () => void) => {
    const channel = 'media:explorer-available';
    ipcRenderer.on(channel, listener);
    return () => { ipcRenderer.removeListener(channel, listener); };
  },
  openWorkbench: (clips: ClipMeta[]): Promise<void> => ipcRenderer.invoke('window:open-workbench', clips),
  takeWorkbenchImports: (): Promise<WorkbenchImport[]> => ipcRenderer.invoke('media:take-workbench-imports'),
  onWorkbenchImport: (listener: () => void) => {
    const channel = 'media:workbench-import-available';
    ipcRenderer.on(channel, listener);
    return () => { ipcRenderer.removeListener(channel, listener); };
  },
  copyCommand: (command: string): Promise<void> => ipcRenderer.invoke('clipboard:copy-command', command),
  revealOutput: (path: string): Promise<void> => ipcRenderer.invoke('media:reveal-output', path),
  checkForUpdates: (): Promise<void> => ipcRenderer.invoke('updates:check'),
  selectOutputDirectory: (): Promise<string | null> => ipcRenderer.invoke('dialog:selectOutputDirectory'),
  selectBinary: (): Promise<string | null> => ipcRenderer.invoke('dialog:selectBinary'),
  loadCapabilities: (): Promise<FfmpegCapabilities> => ipcRenderer.invoke('ffmpeg:capabilities'),
  loadSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:load'),
  saveSettings: (settings: AppSettings): Promise<FfmpegCapabilities> => ipcRenderer.invoke('settings:save', settings),
  buildPreview: (state: WorkflowState): Promise<CommandPreview> => ipcRenderer.invoke('ffmpeg:preview', state),
  runWorkflow: (state: WorkflowState): Promise<JobSnapshot> => ipcRenderer.invoke('ffmpeg:run', state),
  cancelWorkflow: (): Promise<JobSnapshot> => ipcRenderer.invoke('ffmpeg:cancel'),
  loadJob: (): Promise<JobSnapshot> => ipcRenderer.invoke('ffmpeg:job'),
  onJobUpdate: (listener: JobUpdateListener) => {
    const wrapped = (_event: unknown, snapshot: JobSnapshot) => listener(snapshot);
    ipcRenderer.on('job:update', wrapped);
    return () => {
      ipcRenderer.removeListener('job:update', wrapped);
    };
  }
});
