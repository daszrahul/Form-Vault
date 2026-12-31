import { contextBridge, ipcRenderer } from 'electron';
import type { ExamPreset, Profile, VaultData } from '../src/types/vault';
import type { ImageProcessOptions } from './services/imageProcessor';

contextBridge.exposeInMainWorld('examVault', {
  loadVault: (): Promise<VaultData> => ipcRenderer.invoke('vault:load'),
  setAppPin: (pin: string | null): Promise<boolean> => ipcRenderer.invoke('vault:setAppPin', pin),
  verifyAppPin: (pin: string): Promise<boolean> => ipcRenderer.invoke('vault:verifyAppPin', pin),

  createProfile: (name: string, pin?: string): Promise<Profile> =>
    ipcRenderer.invoke('profile:create', name, pin),
  updateProfile: (profile: Profile): Promise<Profile> =>
    ipcRenderer.invoke('profile:update', profile),
  deleteProfile: (profileId: string): Promise<VaultData> =>
    ipcRenderer.invoke('profile:delete', profileId),
  verifyProfilePin: (profileId: string, pin: string): Promise<boolean> =>
    ipcRenderer.invoke('profile:verifyPin', profileId, pin),
  setActiveProfile: (profileId: string): Promise<boolean> =>
    ipcRenderer.invoke('profile:setActive', profileId),

  pickAndSaveFile: (profileId: string) =>
    ipcRenderer.invoke('file:pickAndSave', profileId),
  readFileDataUrl: (profileId: string, fileId: string) =>
    ipcRenderer.invoke('file:readDataUrl', profileId, fileId),
  deleteFile: (profileId: string, fileId: string) =>
    ipcRenderer.invoke('file:delete', profileId, fileId),
  extractFieldsFromFile: (profileId: string, fileId: string) =>
    ipcRenderer.invoke('ocr:extractFields', profileId, fileId),

  processImage: (base64Input: string, opts: ImageProcessOptions) =>
    ipcRenderer.invoke('studio:processImage', base64Input, opts),
  imagesToPdf: (base64Images: string[], minKB?: number, maxKB?: number) =>
    ipcRenderer.invoke('studio:imagesToPdf', base64Images, minKB, maxKB),
  saveProcessed: (
    profileId: string,
    fileName: string,
    dataUrl: string,
    width?: number,
    height?: number
  ) => ipcRenderer.invoke('studio:saveProcessed', profileId, fileName, dataUrl, width, height),
  exportFile: (defaultName: string, dataUrl: string) =>
    ipcRenderer.invoke('studio:exportFile', defaultName, dataUrl),
  saveCustomPreset: (preset: ExamPreset): Promise<ExamPreset[]> =>
    ipcRenderer.invoke('presets:saveCustom', preset),

  exportZip: (password?: string) => ipcRenderer.invoke('backup:exportZip', password),
  importZip: (password?: string) => ipcRenderer.invoke('backup:importZip', password),
  saveDriveConfig: (config: VaultData['googleDrive']) =>
    ipcRenderer.invoke('backup:saveDriveConfig', config),
  googleSignIn: (clientId: string, clientSecret: string) =>
    ipcRenderer.invoke('backup:googleSignIn', clientId, clientSecret),
  uploadDrive: (password?: string) => ipcRenderer.invoke('backup:uploadDrive', password),
});
