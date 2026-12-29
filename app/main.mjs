import { app, BrowserWindow, ipcMain, dialog, session, shell } from 'electron';
import { MAX_SECONDS, MAX_SHOTS } from '../src/timeline.ts';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { access, mkdir, rename, rm, writeFile, readFile, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { credentials } from '../src/ai/providers.mjs';
import { makeStory } from '../src/ai/studio.mjs';
import { presets } from '../src/ai/manifest/presets.mjs';
import { readLibrary, readMoves, saveItem, saveMove } from '../src/library/store.ts';
import { makerSheets, shotSheets } from './pictures.mjs';
import { assistants, installed } from '../src/ai/assistants.mjs';

import { AudioError } from '../src/audio/kokoro.mjs';
import { studioMixer } from '../src/audio/score.mjs';
import { checked, exportMovie } from './export.mjs';

app
  .whenReady()
  .then(async () => {
    const built = join(app.getAppPath(), 'build');
    const home = pathToFileURL(join(built, 'index.html')).href;
    const win = new BrowserWindow({
      title: 'OpenFrame',
      width: 1250,
      height: 880,
      minWidth: 970,
      minHeight: 680,
      backgroundColor: '#f7f6ef',
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        preload: join(built, 'preload.cjs'),
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    // The page objects to closing while it has unsaved edits. Preventing this
    // event overrides the objection and lets the window close.
    win.webContents.on('will-prevent-unload', (e) => {
      const choice = dialog.showMessageBoxSync(win, {
        type: 'warning',
        message: 'Discard unsaved storyboard edits and close?',
        buttons: ['Keep editing', 'Discard'],
        defaultId: 0,
        cancelId: 0,
      });
      if (choice === 1) e.preventDefault();
    });
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, cb) => cb(false));
    let connection = null,
      busy = false;
    const mix = studioMixer();
    const stage = (message) => {
      if (!win.isDestroyed()) win.webContents.send('story:stage', message);
    };
    function listen(name, handler) {
      ipcMain.handle('story:' + name, async (e, data) => {
        if (
          win.isDestroyed() ||
          e.sender !== win.webContents ||
          e.senderFrame !== win.webContents.mainFrame ||
          e.senderFrame?.url !== home
        )
          return { error: 'Untrusted sender' };
        if (busy) return { error: 'Another job is running.' };
        busy = true;
        try {
          return await handler(data);
        } catch (error) {
          if (error instanceof AudioError) return { error: error.message };
          return { error: 'Could not complete the operation. Check inputs, browser and disk space.' };
        } finally {
          busy = false;
        }
      });
    }
    listen('connect', (data) => {
      connection = null;
      const result = credentials.safeParse(data);
      if (!result.success) return { error: 'Use an API key and a plain model ID.' };
      connection = result.data;
      return { ok: true };
    });
    listen('forget', () => {
      connection = null;
      return { ok: true };
    });
    listen('assistants', installed);
    listen('plan', async ({ mode, prompt, preset }) => {
      const local = Object.hasOwn(assistants, mode);
      if (!local && connection?.provider !== mode) return { error: 'Set a key for this provider first.' };
      const folder = join(app.getPath('userData'), 'library');
      const { library, problems } = await readLibrary(folder);
      const { raw, ...story } = await makeStory({ ...(local ? { provider: mode } : connection), preset: Object.hasOwn(presets, preset) ? preset : undefined }, prompt, {
        library,
        moves: await readMoves(join(folder, 'moves')),
        saveMove: (move) => saveMove(join(folder, 'moves'), move),
        save: (item) => saveItem(folder, item),
        modelSheets: (items, moves) => makerSheets(items, moves, join(built, 'reel'), library),
        shotSheets: (episode) => shotSheets(episode, join(built, 'reel')),
        say: stage,
      });
      if (story.episode && problems.length) story.notes.push('Saved models that could not be read: ' + problems.map((p) => p.file).join(', '));
      return story;
    });
    listen('save', async (data) => {
      const ep = checked(data);
      const dest = await dialog.showSaveDialog(win, {
        defaultPath: 'story.json',
        filters: [{ name: 'Storyboard', extensions: ['json'] }],
      });
      if (dest.canceled || !dest.filePath) return { canceled: true };
      if (!dest.filePath.toLowerCase().endsWith('.json')) return { error: 'Save as a JSON file.' };
      const tmp = dest.filePath + '.' + randomUUID() + '.tmp';
      try {
        await writeFile(tmp, JSON.stringify(ep, null, 2), { flag: 'wx' });
        await rename(tmp, dest.filePath);
        return { ok: true };
      } finally {
        await rm(tmp, { force: true });
      }
    });
    listen('load', async () => {
      const src = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: 'Storyboard', extensions: ['json'] }],
      });
      if (src.canceled || !src.filePaths[0]) return { canceled: true };
      try {
        const file = src.filePaths[0];
        if (!file.toLowerCase().endsWith('.json') || (await stat(file)).size > 2_000_000) throw Error();
        return { episode: checked(JSON.parse(await readFile(file, 'utf8'))) };
      } catch {
        return { error: 'Choose a valid storyboard JSON, up to ' + MAX_SHOTS + ' shots and ' + MAX_SECONDS + ' seconds.' };
      }
    });
    listen('prepare', (data) => mix(data, stage));
    // One-click videos go to Movies/OpenFrame under a name that is not taken.
    async function freshPath(title) {
      const folder = join(app.getPath('videos'), 'OpenFrame');
      await mkdir(folder, { recursive: true });
      const name = title.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) || 'Video';
      for (let n = 1; ; n++) {
        const path = join(folder, name + (n > 1 ? ' ' + n : '') + '.mp4');
        if (await access(path).then(() => false, () => true)) return path;
      }
    }
    listen('export', async ({ episode, quality, quick }) => {
      const ep = checked(episode);
      let path;
      if (quick) path = await freshPath(ep.title);
      else {
        const result = await dialog.showSaveDialog(win, {
          defaultPath: 'story.mp4',
          filters: [{ name: 'MP4 video', extensions: ['mp4'] }],
        });
        if (result.canceled || !result.filePath) return { canceled: true };
        path = result.filePath;
      }
      if (!path.toLowerCase().endsWith('.mp4')) return { error: 'Choose a name ending in .mp4.' };
      const temp = path + '.' + randomUUID() + '.mp4';
      try {
        await exportMovie(
          ep,
          join(built, 'reel'),
          temp,
          (fraction) => {
            if (!win.isDestroyed()) win.webContents.send('story:progress', fraction);
          },
          quality === 'draft' ? 0.5 : 1,
          (data) => mix(data, stage),
        );
        await rename(temp, path);
        if (quick) shell.showItemInFolder(path);
        return { ok: true, path };
      } finally {
        await rm(temp, { force: true }).catch(() => {});
      }
    });
    win.on('closed', () => {
      connection = null;
      app.quit();
    });
    await win.loadURL(home);
  })
  .catch(() => {
    dialog.showErrorBox('OpenFrame', 'Could not start the local window.');
    app.quit();
  });
