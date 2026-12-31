import { app, BrowserWindow, ipcMain, dialog, shell, Menu } from 'electron';
import path from 'path';
import fs from 'fs';
import { VaultStore, createEmptyProfile, hashPin, verifyPin } from './services/vaultStore';
import { processImage, ImageProcessOptions } from './services/imageProcessor';
import { imagesToPdf } from './services/pdfProcessor';
import { exportVaultZip, importVaultZip, uploadToGoogleDrive, signInWithGoogle } from './services/backupService';
import { extractFieldsFromImage, parseFieldsFromText } from './services/ocrService';
import type { ExamPreset, Profile, VaultData } from '../src/types/vault';

let mainWindow: BrowserWindow | null = null;
let store: VaultStore;

function createWindow() {
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }])
    );
  } else {
    Menu.setApplicationMenu(null);
  }
  const iconPath = path.join(__dirname, '../../build/icon.png');
  if (process.platform === 'darwin' && !app.isPackaged && app.dock && fs.existsSync(iconPath)) {
    app.dock.setIcon(iconPath);
  }
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#020617',
    autoHideMenuBar: true,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL || !app.isPackaged) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }
}

app.whenReady().then(() => {
  const vaultRoot = path.join(app.getPath('userData'), 'vault');
  store = new VaultStore(vaultRoot);
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// --- Vault & Profile IPC ---
ipcMain.handle('vault:load', () => store.load());

ipcMain.handle('vault:setAppPin', (_e, pin: string | null) => {
  const data = store.load();
  data.appPinHash = pin ? hashPin(pin) : undefined;
  store.save(data);
  return true;
});

ipcMain.handle('vault:verifyAppPin', (_e, pin: string) => {
  const data = store.load();
  return verifyPin(pin, data.appPinHash);
});

ipcMain.handle('profile:create', (_e, name: string, pin?: string) => {
  const data = store.load();
  const profile = createEmptyProfile(name);
  if (pin) profile.pinHash = hashPin(pin);
  data.profiles[profile.id] = profile;
  data.activeProfileId = profile.id;
  store.save(data);
  return profile;
});

ipcMain.handle('profile:update', (_e, profile: Profile) => {
  const data = store.load();
  profile.updatedAt = new Date().toISOString();
  data.profiles[profile.id] = profile;
  store.save(data);
  return profile;
});

ipcMain.handle('profile:delete', (_e, profileId: string) => {
  const data = store.load();
  delete data.profiles[profileId];
  if (data.activeProfileId === profileId) {
    data.activeProfileId = Object.keys(data.profiles)[0];
  }
  const pDir = path.join(store.filesDir, profileId);
  if (fs.existsSync(pDir)) fs.rmSync(pDir, { recursive: true, force: true });
  store.save(data);
  return data;
});

ipcMain.handle('profile:verifyPin', (_e, profileId: string, pin: string) => {
  const data = store.load();
  return verifyPin(pin, data.profiles[profileId]?.pinHash);
});

ipcMain.handle('profile:setActive', (_e, profileId: string) => {
  const data = store.load();
  data.activeProfileId = profileId;
  store.save(data);
  return true;
});

// --- File IPC ---
ipcMain.handle('file:pickAndSave', async (_e, profileId: string, filters?: Electron.FileFilter[]) => {
  const res = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: filters ?? [
      { name: 'Documents & Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'pdf'] },
    ],
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  const filePath = res.filePaths[0];
  const buf = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mime =
    ext === '.pdf'
      ? 'application/pdf'
      : ext === '.png'
      ? 'image/png'
      : ext === '.webp'
      ? 'image/webp'
      : 'image/jpeg';
  return store.saveFile(profileId, path.basename(filePath), buf, mime);
});

ipcMain.handle('file:readDataUrl', (_e, profileId: string, fileId: string) => {
  const item = store.getFileBuffer(profileId, fileId);
  if (!item) return null;
  return {
    dataUrl: `data:${item.meta.mimeType};base64,${item.buffer.toString('base64')}`,
    meta: item.meta,
  };
});

ipcMain.handle('file:delete', (_e, profileId: string, fileId: string) => {
  store.deleteFile(profileId, fileId);
  return true;
});

ipcMain.handle('ocr:extractFields', async (_e, profileId: string, fileId: string) => {
  const item = store.getFileBuffer(profileId, fileId);
  if (!item) throw new Error('File not found.');
  if (item.meta.mimeType === 'application/pdf') {
    const text = item.buffer.toString('latin1');
    return parseFieldsFromText(text);
  }
  return extractFieldsFromImage(item.buffer);
});

// --- Studio IPC ---
ipcMain.handle(
  'studio:processImage',
  async (_e, base64Input: string, opts: ImageProcessOptions) => {
    const raw = base64Input.includes(',') ? base64Input.split(',')[1] : base64Input;
    const inputBuf = Buffer.from(raw, 'base64');
    const result = await processImage(inputBuf, opts);
    const mime =
      opts.format === 'png'
        ? 'image/png'
        : opts.format === 'webp'
        ? 'image/webp'
        : 'image/jpeg';
    return {
      dataUrl: `data:${mime};base64,${result.buffer.toString('base64')}`,
      width: result.width,
      height: result.height,
      sizeBytes: result.sizeBytes,
      format: result.format,
    };
  }
);

ipcMain.handle(
  'studio:imagesToPdf',
  async (_e, base64Images: string[], minKB?: number, maxKB?: number) => {
    const buffers = base64Images.map((b) =>
      Buffer.from(b.includes(',') ? b.split(',')[1] : b, 'base64')
    );
    if (base64Images.length === 1 && base64Images[0].startsWith('data:application/pdf')) {
      const { PDFDocument } = await import('pdf-lib');
      const existing = await PDFDocument.load(buffers[0], { ignoreEncryption: true });
      let outBytes = Buffer.from(await existing.save({ useObjectStreams: true }));
      const minBytes = (minKB ?? 0) * 1024;
      if (minBytes > 0 && outBytes.length < minBytes) {
        const padLen = minBytes - outBytes.length;
        const comment = Buffer.from('\n% ' + '0'.repeat(Math.max(0, padLen - 3)), 'utf-8');
        outBytes = Buffer.concat([outBytes, comment]);
      }
      return {
        dataUrl: `data:application/pdf;base64,${outBytes.toString('base64')}`,
        sizeBytes: outBytes.length,
      };
    }
    const pdfBuf = await imagesToPdf(buffers, { minKB, maxKB });
    return {
      dataUrl: `data:application/pdf;base64,${pdfBuf.toString('base64')}`,
      sizeBytes: pdfBuf.length,
    };
  }
);

ipcMain.handle(
  'studio:saveProcessed',
  (_e, profileId: string, fileName: string, dataUrl: string, width?: number, height?: number) => {
    const [header, b64] = dataUrl.split(',');
    const mimeMatch = header.match(/data:([^;]+);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const buf = Buffer.from(b64, 'base64');
    return store.saveFile(profileId, fileName, buf, mime, { width, height });
  }
);

ipcMain.handle('studio:exportFile', async (_e, defaultName: string, dataUrl: string) => {
  const res = await dialog.showSaveDialog({ defaultPath: defaultName });
  if (res.canceled || !res.filePath) return null;
  const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  fs.writeFileSync(res.filePath, Buffer.from(b64, 'base64'));
  shell.showItemInFolder(res.filePath);
  return res.filePath;
});

ipcMain.handle('presets:saveCustom', (_e, preset: ExamPreset) => {
  return store.saveCustomPreset(preset);
});

// --- Backup & Google Drive IPC ---
ipcMain.handle('backup:exportZip', async (_e, password?: string) => {
  const stamp = new Date().toISOString().slice(0, 10);
  const res = await dialog.showSaveDialog({
    defaultPath: `formvault-backup-${stamp}.zip`,
    filters: [{ name: 'FormVault Backup', extensions: ['zip'] }],
  });
  if (res.canceled || !res.filePath) return null;
  return exportVaultZip(store.vaultRoot, res.filePath, password);
});

ipcMain.handle('backup:importZip', async (_e, password?: string) => {
  const res = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [{ name: 'FormVault Backup', extensions: ['zip'] }],
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  importVaultZip(res.filePaths[0], store.vaultRoot, password);
  return store.load();
});

ipcMain.handle('backup:saveDriveConfig', (_e, config: VaultData['googleDrive']) => {
  const data = store.load();
  data.googleDrive = config;
  store.save(data);
  return true;
});

ipcMain.handle('backup:googleSignIn', async (_e, clientId: string, clientSecret: string) => {
  return signInWithGoogle(clientId, clientSecret);
});

ipcMain.handle('backup:uploadDrive', async (_e, password?: string) => {
  const data = store.load();
  if (!data.googleDrive) throw new Error('Google Drive is not configured.');
  const tmpZip = path.join(app.getPath('temp'), `formvault-drive-${Date.now()}.zip`);
  await exportVaultZip(store.vaultRoot, tmpZip, password);
  try {
    return await uploadToGoogleDrive(tmpZip, data.googleDrive);
  } finally {
    if (fs.existsSync(tmpZip)) fs.unlinkSync(tmpZip);
  }
});
