import { app, BrowserWindow, ipcMain } from 'electron';
import { dirname, isAbsolute, join } from 'node:path';
import { stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { ClipMeta, WorkbenchImport } from '../shared/types';
import { registerMediaHandlers } from './ipc/media';
import { registerWorkflowHandlers } from './ipc/workflow';
import { buildErrorClip, probeMedia } from './services/ffprobe';
import { cancelActiveJob } from './services/job-runner';
import { registerUpdates } from './services/updates';

const currentDir = dirname(fileURLToPath(import.meta.url));
let workbench: BrowserWindow | null = null;
let compression: BrowserWindow | null = null;
let pendingFiles: string[] = [];
type PendingWorkbenchImport = WorkbenchImport | { paths: string[]; action: 'convert' | 'split' };
const workbenchImports = new WeakMap<BrowserWindow, PendingWorkbenchImport[]>();

const createWindow = (quick: boolean) => {
  const win = new BrowserWindow({
    width: quick ? 550 : 1180,
    height: quick ? 630 : 820,
    minWidth: quick ? 365 : 430,
    minHeight: 420,
    title: quick ? 'Compress with NamiStack' : 'NamiStack',
    backgroundColor: '#f6f7f3',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(currentDir, '../preload/index.js')
    }
  });
  if (!quick) workbenchImports.set(win, []);

  const url = process.env.ELECTRON_RENDERER_URL;
  if (url) {
    const renderer = new URL(url);
    if (quick) renderer.searchParams.set('compress', '1');
    void win.loadURL(renderer.toString());
  } else {
    void win.loadFile(join(currentDir, '../../out/renderer/index.html'), {
      query: quick ? { compress: '1' } : {}
    });
  }

  return win;
};

const showWindow = (win: BrowserWindow) => {
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
};

const showWorkbench = () => {
  if (!workbench) {
    workbench = createWindow(false);
    workbench.on('closed', () => { workbench = null; });
  }
  showWindow(workbench);
  return workbench;
};

const queueWorkbenchImport = (win: BrowserWindow, entry: PendingWorkbenchImport) => {
  workbenchImports.get(win)?.push(entry);
  win.webContents.send('media:workbench-import-available');
};

const probeExplorerFiles = (paths: string[]) => Promise.all([...new Set(paths)].map(async (file) => {
  const info = await stat(file).catch(() => null);
  return info?.isFile() ? probeMedia(file) : buildErrorClip(file, 'This selection is not a file.');
}));

const openFromArguments = (argv: string[]) => {
  const marker = argv.findIndex((arg) => arg === '--compress' || arg === '--convert' || arg === '--split');
  if (marker < 0) {
    showWorkbench();
    return;
  }

  const paths = argv.slice(marker + 1).filter(isAbsolute);
  if (argv[marker] !== '--compress') {
    const toolWindow = workbench ? createWindow(false) : showWorkbench();
    queueWorkbenchImport(toolWindow, { paths, action: argv[marker] === '--split' ? 'split' : 'convert' });
    showWindow(toolWindow);
    return;
  }

  pendingFiles.push(...paths);
  if (!compression) {
    compression = createWindow(true);
    compression.on('closed', () => {
      compression = null;
      pendingFiles = [];
    });
  } else {
    compression.webContents.send('media:explorer-available');
  }
  showWindow(compression);
};

if (!app.requestSingleInstanceLock({ argv: process.argv })) {
  app.quit();
} else {
  app.on('second-instance', (_event, _argv, _cwd, data) => {
    const argv = data && typeof data === 'object' && 'argv' in data && Array.isArray(data.argv)
      ? data.argv.filter((value: unknown): value is string => typeof value === 'string')
      : [];
    void app.whenReady().then(() => openFromArguments(argv));
  });

  void app.whenReady().then(() => {
    app.setAppUserModelId('com.jstarfilms.namistack');
    registerMediaHandlers();
    registerWorkflowHandlers();
    registerUpdates();
    ipcMain.handle('window:open-workbench', (event, clips: ClipMeta[]) => {
      if (event.sender === compression?.webContents) queueWorkbenchImport(showWorkbench(), { clips });
    });
    ipcMain.handle('media:take-explorer-files', async (event) => {
      if (event.sender !== compression?.webContents) return [];
      const files = pendingFiles;
      pendingFiles = [];
      return probeExplorerFiles(files);
    });
    ipcMain.handle('media:take-workbench-imports', async (event): Promise<WorkbenchImport[]> => {
      const win = BrowserWindow.fromWebContents(event.sender);
      const entries = win ? workbenchImports.get(win)?.splice(0) : undefined;
      if (!entries) return [];
      return Promise.all(entries.map(async (entry) => 'paths' in entry
        ? { clips: await probeExplorerFiles(entry.paths), action: entry.action }
        : entry));
    });
    openFromArguments(process.argv);
  });

  app.on('before-quit', () => { cancelActiveJob(); });
  app.on('window-all-closed', () => app.quit());
}
