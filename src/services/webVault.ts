import { PDFDocument } from 'pdf-lib';
import { createWorker } from 'tesseract.js';
import type { ExamPreset, GoogleDriveConfig, Profile, StoredFileMeta, VaultData } from '../types/vault';

const VAULT_KEY = 'examvault_data_v1';
const DB_NAME = 'examvault_files_db';
const STORE_NAME = 'files';

function openFilesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, val: string): Promise<void> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(val, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve((req.result as string | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function loadVault(): VaultData {
  try {
    const raw = localStorage.getItem(VAULT_KEY);
    if (raw) return JSON.parse(raw) as VaultData;
  } catch {
    // ignore corrupt storage
  }
  return { profiles: {}, customPresets: [] };
}

function saveVault(data: VaultData): void {
  localStorage.setItem(VAULT_KEY, JSON.stringify(data));
}

async function hashPin(pin: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pin));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function makeEmptyProfile(name: string): Profile {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    name,
    createdAt: now,
    updatedAt: now,
    personal: {
      fullName: '',
      fatherName: '',
      motherName: '',
      dob: '',
      gender: '',
      category: '',
      email: '',
      phone: '',
      address: '',
      permanentAddress: '',
    },
    qualifications: [],
    identities: [],
    customFields: [],
    files: [],
  };
}

function pickFileFromBrowser(accept = '*/*'): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function downloadDataUrl(fileName: string, dataUrl: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  a.click();
}

export function initWebVaultIfNeeded(): void {
  if (typeof window === 'undefined' || window.examVault) return;

  window.examVault = {
    loadVault: async () => loadVault(),

    setAppPin: async (pin) => {
      const data = loadVault();
      data.appPinHash = pin ? await hashPin(pin) : undefined;
      saveVault(data);
      return true;
    },

    verifyAppPin: async (pin) => {
      const data = loadVault();
      if (!data.appPinHash) return true;
      return (await hashPin(pin)) === data.appPinHash;
    },

    createProfile: async (name, pin) => {
      const data = loadVault();
      const profile = makeEmptyProfile(name);
      if (pin) profile.pinHash = await hashPin(pin);
      data.profiles[profile.id] = profile;
      data.activeProfileId = profile.id;
      saveVault(data);
      return profile;
    },

    updateProfile: async (profile) => {
      const data = loadVault();
      profile.updatedAt = new Date().toISOString();
      data.profiles[profile.id] = profile;
      saveVault(data);
      return profile;
    },

    deleteProfile: async (profileId) => {
      const data = loadVault();
      const files = data.profiles[profileId]?.files ?? [];
      for (const f of files) await idbDelete(f.id);
      delete data.profiles[profileId];
      if (data.activeProfileId === profileId) {
        data.activeProfileId = Object.keys(data.profiles)[0];
      }
      saveVault(data);
      return true;
    },

    setActiveProfile: async (profileId) => {
      const data = loadVault();
      data.activeProfileId = profileId;
      saveVault(data);
      return true;
    },

    verifyProfilePin: async (profileId, pin) => {
      const data = loadVault();
      const hash = data.profiles[profileId]?.pinHash;
      if (!hash) return true;
      return (await hashPin(pin)) === hash;
    },

    pickAndSaveFile: async (profileId, category) => {
      const file = await pickFileFromBrowser('image/*,.pdf');
      if (!file) return null;
      const dataUrl = await fileToDataUrl(file);
      const id = crypto.randomUUID();
      await idbSet(id, dataUrl);
      const meta: StoredFileMeta = {
        id,
        name: file.name,
        category,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        relativePath: id,
        createdAt: new Date().toISOString(),
      };
      const data = loadVault();
      if (data.profiles[profileId]) {
        data.profiles[profileId].files.push(meta);
        saveVault(data);
      }
      return meta;
    },

    readFileDataUrl: async (_profileId, fileId) => {
      return idbGet(fileId);
    },

    deleteFile: async (profileId, fileId) => {
      await idbDelete(fileId);
      const data = loadVault();
      if (data.profiles[profileId]) {
        data.profiles[profileId].files = data.profiles[profileId].files.filter((f) => f.id !== fileId);
        saveVault(data);
      }
      return true;
    },

    extractFieldsFromFile: async (_profileId, fileId) => {
      const dataUrl = await idbGet(fileId);
      if (!dataUrl) throw new Error('File not found');
      const worker = await createWorker('eng');
      const { data: ocr } = await worker.recognize(dataUrl);
      await worker.terminate();
      return { rawText: ocr.text };
    },

    processImage: async (base64Input, opts) => {
      const img = new Image();
      img.src = base64Input;
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error('Failed to load image'));
      });

      const targetW = (opts.widthPx as number | undefined) || img.naturalWidth;
      const targetH = (opts.heightPx as number | undefined) || img.naturalHeight;
      const format = ((opts.format as string | undefined) || 'jpeg').toLowerCase();
      const mime = format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/jpeg';
      const maxKB = opts.maxKB as number | undefined;

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, targetW, targetH);

      let quality = 0.92;
      let dataUrl = canvas.toDataURL(mime, quality);
      if (maxKB && mime !== 'image/png') {
        while (Math.round((dataUrl.length * 3) / 4 / 1024) > maxKB && quality > 0.15) {
          quality -= 0.08;
          dataUrl = canvas.toDataURL(mime, quality);
        }
      }

      const sizeBytes = Math.round((dataUrl.length * 3) / 4);
      return { dataUrl, width: targetW, height: targetH, sizeBytes, format };
    },

    imagesToPdf: async (base64Images) => {
      const pdf = await PDFDocument.create();
      for (const dataUrl of base64Images) {
        const bytes = await fetch(dataUrl).then((r) => r.arrayBuffer());
        const isPng = dataUrl.startsWith('data:image/png');
        const img = isPng ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
        const page = pdf.addPage([img.width, img.height]);
        page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
      }
      const pdfBytes = await pdf.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const dataUrl = await new Promise<string>((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result as string);
        r.readAsDataURL(blob);
      });
      return { dataUrl, sizeBytes: pdfBytes.byteLength };
    },

    saveProcessed: async (profileId, fileName, dataUrl, width, height) => {
      const id = crypto.randomUUID();
      await idbSet(id, dataUrl);
      const sizeBytes = Math.round((dataUrl.length * 3) / 4);
      const meta: StoredFileMeta = {
        id,
        name: fileName,
        category: 'other',
        mimeType: dataUrl.split(';')[0]?.replace('data:', '') || 'image/jpeg',
        sizeBytes,
        width,
        height,
        relativePath: id,
        createdAt: new Date().toISOString(),
      };
      const data = loadVault();
      if (data.profiles[profileId]) {
        data.profiles[profileId].files.push(meta);
        saveVault(data);
      }
      return meta;
    },

    exportFile: async (defaultName, dataUrl) => {
      downloadDataUrl(defaultName, dataUrl);
      return defaultName;
    },

    saveCustomPreset: async (preset: ExamPreset) => {
      const data = loadVault();
      data.customPresets.push(preset);
      saveVault(data);
      return data.customPresets;
    },

    exportZip: async () => {
      const data = loadVault();
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      downloadDataUrl(`examvault-backup-${Date.now()}.json`, url);
      URL.revokeObjectURL(url);
      return { path: 'Downloads', sizeBytes: blob.size, encrypted: false };
    },

    importZip: async () => {
      const file = await pickFileFromBrowser('.json');
      if (!file) return null;
      const text = await file.text();
      const data = JSON.parse(text) as VaultData;
      saveVault(data);
      return data;
    },

    saveDriveConfig: async (config: GoogleDriveConfig) => {
      const data = loadVault();
      data.googleDrive = config;
      saveVault(data);
      return true;
    },

    googleSignIn: async () => {
      throw new Error('Google Drive OAuth is only available in the desktop app.');
    },

    uploadDrive: async () => {
      throw new Error('Google Drive upload is only available in the desktop app.');
    },
  };
}
