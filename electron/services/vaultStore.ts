import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Profile, StoredFileMeta, VaultData, ExamPreset } from '../../src/types/vault';

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.createHash('sha256').update(`${salt}:${pin}`).digest('hex');
  return `${salt}:${hash}`;
}

export function verifyPin(pin: string, storedHash?: string): boolean {
  if (!storedHash) return true;
  const [salt, expected] = storedHash.split(':');
  if (!salt || !expected) return false;
  const actual = crypto.createHash('sha256').update(`${salt}:${pin}`).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
}

export function createEmptyProfile(name: string): Profile {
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
  };
}

export class VaultStore {
  public readonly vaultRoot: string;
  public readonly vaultFile: string;
  public readonly filesDir: string;

  constructor(vaultRoot: string) {
    this.vaultRoot = vaultRoot;
    this.vaultFile = path.join(vaultRoot, 'vault.json');
    this.filesDir = path.join(vaultRoot, 'files');
    fs.mkdirSync(this.filesDir, { recursive: true });
  }

  load(): VaultData {
    if (!fs.existsSync(this.vaultFile)) {
      const initial: VaultData = {
        version: 1,
        profiles: {},
        customPresets: [],
      };
      this.save(initial);
      return initial;
    }
    const raw = fs.readFileSync(this.vaultFile, 'utf-8');
    return JSON.parse(raw) as VaultData;
  }

  save(data: VaultData): void {
    fs.mkdirSync(this.vaultRoot, { recursive: true });
    const tmp = `${this.vaultFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmp, this.vaultFile);
  }

  saveFile(profileId: string, originalName: string, buffer: Buffer, mimeType: string, dims?: { width?: number; height?: number }): StoredFileMeta {
    const fileId = crypto.randomUUID();
    const ext = path.extname(originalName) || '.bin';
    const relDir = path.join('files', profileId);
    const absDir = path.join(this.vaultRoot, relDir);
    fs.mkdirSync(absDir, { recursive: true });

    const relativePath = path.join(relDir, `${fileId}${ext}`).replace(/\\/g, '/');
    const absPath = path.join(this.vaultRoot, relativePath);
    fs.writeFileSync(absPath, buffer);

    const meta: StoredFileMeta = {
      id: fileId,
      originalName,
      relativePath,
      mimeType,
      sizeBytes: buffer.length,
      width: dims?.width,
      height: dims?.height,
      createdAt: new Date().toISOString(),
    };

    const data = this.load();
    const profile = data.profiles[profileId];
    if (profile) {
      profile.files[fileId] = meta;
      profile.updatedAt = new Date().toISOString();
      this.save(data);
    }
    return meta;
  }

  getFileBuffer(profileId: string, fileId: string): { buffer: Buffer; meta: StoredFileMeta } | null {
    const data = this.load();
    const meta = data.profiles[profileId]?.files[fileId];
    if (!meta) return null;
    const absPath = path.join(this.vaultRoot, meta.relativePath);
    if (!fs.existsSync(absPath)) return null;
    return { buffer: fs.readFileSync(absPath), meta };
  }

  deleteFile(profileId: string, fileId: string): void {
    const data = this.load();
    const profile = data.profiles[profileId];
    if (!profile || !profile.files[fileId]) return;
    const absPath = path.join(this.vaultRoot, profile.files[fileId].relativePath);
    if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
    delete profile.files[fileId];
    profile.updatedAt = new Date().toISOString();
    this.save(data);
  }

  saveCustomPreset(preset: ExamPreset): ExamPreset[] {
    const data = this.load();
    const idx = data.customPresets.findIndex((p) => p.id === preset.id);
    if (idx >= 0) {
      data.customPresets[idx] = preset;
    } else {
      data.customPresets.push({ ...preset, isCustom: true });
    }
    this.save(data);
    return data.customPresets;
  }
}
