import { app, dialog, ipcMain, Notification, shell } from 'electron';
import updater from 'electron-updater';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const releasesUrl = 'https://github.com/JStaRFilms/namistack/releases/latest';
const checkInterval = 6 * 60 * 60 * 1000;

export function registerUpdates() {
  const canAutoUpdate =
    process.platform === 'win32' &&
    app.isPackaged &&
    !process.env.PORTABLE_EXECUTABLE_FILE &&
    existsSync(join(process.resourcesPath, 'app-update.yml'));

  const { autoUpdater } = updater;
  let downloadedVersion: string | undefined;

  const check = async (manual: boolean) => {
    try {
      if (!downloadedVersion) {
        const result = await autoUpdater.checkForUpdates();
        await result?.downloadPromise;
      }
    } catch {
      if (manual) {
        await dialog.showMessageBox({
          type: 'warning',
          message: 'NamiStack could not get the latest update.',
          detail: 'Try again later or download the latest version from GitHub.'
        });
      }
      return;
    }

    if (manual) {
      await dialog.showMessageBox(downloadedVersion ? {
        message: `NamiStack ${downloadedVersion} is ready to install.`,
        detail: 'Close NamiStack when you are ready to install it.'
      } : {
        message: 'NamiStack is up to date.'
      });
    }
  };

  ipcMain.handle('updates:check', async () => {
    if (canAutoUpdate) await check(true);
    else await shell.openExternal(releasesUrl);
  });

  if (!canAutoUpdate) return;

  autoUpdater.on('error', (error) => console.warn('NamiStack update failed', error.message));
  autoUpdater.once('update-downloaded', ({ version }) => {
    downloadedVersion = version;
    new Notification({
      title: `NamiStack ${version} is ready`,
      body: 'The update will install when you close NamiStack.'
    }).show();
  });
  void check(false);
  setInterval(() => void check(false), checkInterval).unref();
}
