import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { scrypt } from 'scrypt-js';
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
  return { version: 1, profiles: {}, customPresets: [] } as VaultData;
}

function saveVault(data: VaultData): void {
  localStorage.setItem(VAULT_KEY, JSON.stringify(data));
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPin(pin: string): Promise<string> {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const salt = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const hash = await sha256Hex(`${salt}:${pin}`);
  return `${salt}:${hash}`;
}

async function verifyPin(pin: string, storedHash?: string): Promise<boolean> {
  if (!storedHash) return true;
  if (storedHash.includes(':')) {
    const [salt, expected] = storedHash.split(':');
    if (!salt || !expected) return false;
    return (await sha256Hex(`${salt}:${pin}`)) === expected;
  }
  return (await sha256Hex(pin)) === storedHash;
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
      correspondenceAddress: '',
      permanentAddress: '',
    },
    qualifications: [],
    identities: [],
    biometrics: {},
    certificates: [],
    customFields: [],
    files: {},
  } as Profile;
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

const MAGIC = new TextEncoder().encode('EVAULT1');

async function deriveScryptKey(password: string, salt: Uint8Array, usage: KeyUsage[]): Promise<CryptoKey> {
  const passBytes = new TextEncoder().encode(password);
  const keyBytes = await scrypt(passBytes, salt, 16384, 8, 1, 32);
  return crypto.subtle.importKey('raw', keyBytes.buffer as ArrayBuffer, { name: 'AES-GCM' }, false, usage);
}

async function encryptBufferWeb(plain: Uint8Array, password: string): Promise<Uint8Array> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveScryptKey(password, salt, ['encrypt']);
  const encryptedWithTag = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv, tagLength: 128 }, key, plain.buffer as ArrayBuffer)
  );
  const tag = encryptedWithTag.subarray(encryptedWithTag.length - 16);
  const encrypted = encryptedWithTag.subarray(0, encryptedWithTag.length - 16);
  const out = new Uint8Array(7 + 16 + 12 + 16 + encrypted.length);
  out.set(MAGIC, 0);
  out.set(salt, 7);
  out.set(iv, 23);
  out.set(tag, 35);
  out.set(encrypted, 51);
  return out;
}

async function decryptBufferWeb(data: Uint8Array, password: string): Promise<Uint8Array> {
  const salt = data.subarray(7, 23);
  const iv = data.subarray(23, 35);
  const tag = data.subarray(35, 51);
  const encrypted = data.subarray(51);
  const combined = new Uint8Array(encrypted.length + 16);
  combined.set(encrypted, 0);
  combined.set(tag, encrypted.length);
  const key = await deriveScryptKey(password, salt, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, tagLength: 128 }, key, combined);
  return new Uint8Array(plain);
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
      return verifyPin(pin, data.appPinHash);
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
      return verifyPin(pin, data.profiles[profileId]?.pinHash);
    },

    pickAndSaveFile: async (profileId) => {
      const file = await pickFileFromBrowser('image/*,.pdf');
      if (!file) return null;
      const dataUrl = await fileToDataUrl(file);
      const id = crypto.randomUUID();
      await idbSet(id, dataUrl);
      const extMatch = file.name.match(/\.[^.]+$/);
      const ext = extMatch ? extMatch[0].toLowerCase() : '.bin';
      const meta: StoredFileMeta = {
        id,
        originalName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        relativePath: `files/${profileId}/${id}${ext}`,
        createdAt: new Date().toISOString(),
      };
      const data = loadVault();
      if (data.profiles[profileId]) {
        const filesMap = Array.isArray(data.profiles[profileId].files)
          ? Object.fromEntries((data.profiles[profileId].files as StoredFileMeta[]).map((f) => [f.id, f]))
          : { ...(data.profiles[profileId].files ?? {}) };
        filesMap[id] = meta;
        data.profiles[profileId].files = filesMap;
        saveVault(data);
      }
      return meta;
    },

    readFileDataUrl: async (profileId, fileId) => {
      const dataUrl = await idbGet(fileId);
      if (!dataUrl) return null;
      const data = loadVault();
      const files = data.profiles[profileId]?.files ?? [];
      const meta = (Array.isArray(files) ? files : Object.values(files)).find(
        (f) => f.id === fileId
      );
      return {
        dataUrl,
        meta: {
          ...(meta ?? {}),
          originalName: (meta as { originalName?: string } | undefined)?.originalName ?? meta?.name ?? 'document',
        },
      } as unknown as string;
    },

    deleteFile: async (profileId, fileId) => {
      await idbDelete(fileId);
      const data = loadVault();
      if (data.profiles[profileId]) {
        const files = data.profiles[profileId].files;
        if (Array.isArray(files)) {
          data.profiles[profileId].files = files.filter((f) => f.id !== fileId) as unknown as Record<string, StoredFileMeta>;
        } else if (files) {
          delete files[fileId];
        }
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
      let imageSourceUrl = base64Input;
      if (base64Input.startsWith('data:application/pdf')) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
        const pdfBytes = await fetch(base64Input).then((r) => r.arrayBuffer());
        const pdfDoc = await pdfjsLib.getDocument({ data: pdfBytes }).promise;
        const page = await pdfDoc.getPage(1);
        const viewport = page.getViewport({ scale: 2 });
        const pdfCanvas = document.createElement('canvas');
        pdfCanvas.width = viewport.width;
        pdfCanvas.height = viewport.height;
        await page.render({ canvasContext: pdfCanvas.getContext('2d')!, viewport }).promise;
        imageSourceUrl = pdfCanvas.toDataURL('image/png');
      }

      const img = new Image();
      img.src = imageSourceUrl;
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error('Failed to load image'));
      });

      const dpi = (opts.dpi as number | undefined) || 200;
      const unit = (opts.unit as string | undefined) || 'px';
      const toPx = (val?: number) => {
        if (!val) return undefined;
        if (unit === 'cm') return Math.round((val / 2.54) * dpi);
        if (unit === 'mm') return Math.round((val / 25.4) * dpi);
        return Math.round(val);
      };

      const targetW = toPx(opts.width as number | undefined) || (opts.widthPx as number | undefined) || img.naturalWidth;
      const targetH = toPx(opts.height as number | undefined) || (opts.heightPx as number | undefined) || img.naturalHeight;
      const format = ((opts.format as string | undefined) || 'jpeg').toLowerCase();
      const mime = format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/jpeg';
      const maxKB = opts.maxKB as number | undefined;
      const rotate = ((opts.rotate as number | undefined) || 0) % 360;
      const cleanup = (opts.cleanup as string | undefined) || 'none';

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);

      ctx.save();
      ctx.translate(targetW / 2, targetH / 2);
      ctx.rotate((rotate * Math.PI) / 180);
      ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
      ctx.restore();

      if (cleanup === 'signature') {
        const imgData = ctx.getImageData(0, 0, targetW, targetH);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const v = gray > 165 ? 255 : 0;
          d[i] = d[i + 1] = d[i + 2] = v;
        }
        ctx.putImageData(imgData, 0, 0);
      } else if (cleanup === 'enhance') {
        const imgData = ctx.getImageData(0, 0, targetW, targetH);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          d[i] = Math.min(255, Math.max(0, (d[i] - 128) * 1.25 + 138));
          d[i + 1] = Math.min(255, Math.max(0, (d[i + 1] - 128) * 1.25 + 138));
          d[i + 2] = Math.min(255, Math.max(0, (d[i + 2] - 128) * 1.25 + 138));
        }
        ctx.putImageData(imgData, 0, 0);
      }

      const minKB = opts.minKB as number | undefined;
      let quality = 0.92;
      let dataUrl = canvas.toDataURL(mime, quality);
      if (maxKB && mime !== 'image/png') {
        while (Math.round((dataUrl.length * 3) / 4 / 1024) > maxKB && quality > 0.15) {
          quality -= 0.08;
          dataUrl = canvas.toDataURL(mime, quality);
        }
      } else if (maxKB && mime === 'image/png') {
        let scale = 0.85;
        while (Math.round((dataUrl.length * 3) / 4 / 1024) > maxKB && scale >= 0.25) {
          const scaled = document.createElement('canvas');
          scaled.width = Math.max(1, Math.round(targetW * scale));
          scaled.height = Math.max(1, Math.round(targetH * scale));
          scaled.getContext('2d')!.drawImage(canvas, 0, 0, scaled.width, scaled.height);
          dataUrl = scaled.toDataURL('image/png');
          scale -= 0.15;
        }
      }

      if (minKB) {
        const currentBytes = Math.round((dataUrl.length * 3) / 4);
        if (currentBytes < minKB * 1024) {
          const padBytes = minKB * 1024 - currentBytes + 16;
          const base64Body = dataUrl.split(',')[1] || '';
          const bin = atob(base64Body);
          const padded = new Uint8Array(bin.length + padBytes);
          for (let i = 0; i < bin.length; i++) padded[i] = bin.charCodeAt(i);
          let binaryStr = '';
          for (let i = 0; i < padded.length; i++) binaryStr += String.fromCharCode(padded[i]);
          dataUrl = `data:${mime};base64,${btoa(binaryStr)}`;
        }
      }

      const sizeBytes = Math.round((dataUrl.length * 3) / 4);
      return { dataUrl, width: targetW, height: targetH, sizeBytes, format };
    },

    imagesToPdf: async (base64Images, minKB) => {
      const pdf = await PDFDocument.create();
      for (const dataUrl of base64Images) {
        const bytes = await fetch(dataUrl).then((r) => r.arrayBuffer());
        if (dataUrl.startsWith('data:application/pdf')) {
          const srcPdf = await PDFDocument.load(bytes);
          const pages = await pdf.copyPages(srcPdf, srcPdf.getPageIndices());
          pages.forEach((p) => pdf.addPage(p));
        } else {
          const isPng = dataUrl.startsWith('data:image/png');
          const img = isPng ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
          const page = pdf.addPage([img.width, img.height]);
          page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
        }
      }
      let pdfBytes = await pdf.save();
      if (minKB && pdfBytes.byteLength < minKB * 1024) {
        const padNeeded = minKB * 1024 - pdfBytes.byteLength + 16;
        const padComment = new TextEncoder().encode(`\n%${'0'.repeat(padNeeded)}\n`);
        const combined = new Uint8Array(pdfBytes.byteLength + padComment.byteLength);
        combined.set(pdfBytes, 0);
        combined.set(padComment, pdfBytes.byteLength);
        pdfBytes = combined;
      }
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
      const extMatch = fileName.match(/\.[^.]+$/);
      const ext = extMatch ? extMatch[0].toLowerCase() : '.jpg';
      const meta: StoredFileMeta = {
        id,
        originalName: fileName,
        mimeType: dataUrl.split(';')[0]?.replace('data:', '') || 'image/jpeg',
        sizeBytes,
        width,
        height,
        relativePath: `files/${profileId}/${id}${ext}`,
        createdAt: new Date().toISOString(),
      };
      const data = loadVault();
      if (data.profiles[profileId]) {
        const filesMap = Array.isArray(data.profiles[profileId].files)
          ? Object.fromEntries((data.profiles[profileId].files as StoredFileMeta[]).map((f) => [f.id, f]))
          : { ...(data.profiles[profileId].files ?? {}) };
        filesMap[id] = meta;
        data.profiles[profileId].files = filesMap;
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

    exportZip: async (password?: string) => {
      const data = JSON.parse(JSON.stringify(loadVault())) as VaultData;
      const zip = new JSZip();
      for (const profile of Object.values(data.profiles ?? {})) {
        const filesList = Array.isArray(profile.files)
          ? (profile.files as StoredFileMeta[])
          : Object.values((profile.files ?? {}) as Record<string, StoredFileMeta>);
        const normalizedMap: Record<string, StoredFileMeta> = {};
        for (const f of filesList) {
          const dataUrl = await idbGet(f.id);
          const extMatch = (f.originalName || '').match(/\.[^.]+$/);
          const ext = extMatch ? extMatch[0].toLowerCase() : '.bin';
          const rel = (f.relativePath && f.relativePath.includes('/'))
            ? f.relativePath.replace(/\\/g, '/').replace(/^files\//, 'files/')
            : `files/${profile.id}/${f.id}${ext}`;
          f.relativePath = rel.startsWith('files/') ? rel : `files/${rel}`;
          normalizedMap[f.id] = f;
          if (dataUrl) {
            const base64 = dataUrl.split(',')[1];
            if (base64) zip.file(f.relativePath, base64, { base64: true });
          }
        }
        profile.files = normalizedMap;
      }
      zip.file('vault.json', JSON.stringify(data, null, 2));
      const zipBytes = await zip.generateAsync({ type: 'uint8array' });
      const finalBytes = password ? await encryptBufferWeb(zipBytes, password) : zipBytes;
      const blob = new Blob([finalBytes.buffer as ArrayBuffer], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      downloadDataUrl(`formvault-backup-${Date.now()}.zip`, url);
      URL.revokeObjectURL(url);
      return { path: 'Downloads', sizeBytes: blob.size, encrypted: Boolean(password) };
    },

    importZip: async (password?: string) => {
      const file = await pickFileFromBrowser('.zip,.json');
      if (!file) return null;

      if (file.name.endsWith('.json')) {
        const data = JSON.parse(await file.text()) as VaultData;
        saveVault(data);
        return data;
      }

      let buf: Uint8Array | ArrayBuffer = await file.arrayBuffer();
      const header = new TextDecoder().decode(new Uint8Array(buf.slice(0, 7)));
      if (header === 'EVAULT1') {
        if (!password) {
          throw new Error('This backup is encrypted. Please enter the backup password.');
        }
        try {
          buf = await decryptBufferWeb(new Uint8Array(buf), password);
        } catch {
          throw new Error('Incorrect backup password or corrupted backup file.');
        }
      }

      const zip = await JSZip.loadAsync(buf);
      const vaultEntry = zip.file('vault.json');
      if (!vaultEntry) throw new Error('Invalid backup: vault.json not found in .zip');
      const data = JSON.parse(await vaultEntry.async('text')) as VaultData;

      for (const profile of Object.values(data.profiles ?? {})) {
        const filesList = Array.isArray(profile.files)
          ? profile.files
          : Object.values((profile.files ?? {}) as Record<string, StoredFileMeta>);
        for (const f of filesList) {
          const rel = (f.relativePath || '').replace(/\\/g, '/');
          const entry =
            zip.file(`files/${rel}`) ??
            zip.file(rel) ??
            Object.values(zip.files).find((zf) => !zf.dir && zf.name.endsWith(`/${f.name}`));
          if (entry) {
            const b64 = await entry.async('base64');
            const mime =
              f.mimeType || (f.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
            await idbSet(f.id, `data:${mime};base64,${b64}`);
          }
        }
      }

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
