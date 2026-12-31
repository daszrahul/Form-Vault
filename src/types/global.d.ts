import type { ExamPreset, Profile, StoredFileMeta, VaultData } from './vault';

export interface ExamVaultAPI {
  loadVault: () => Promise<VaultData>;
  setAppPin: (pin: string | null) => Promise<boolean>;
  verifyAppPin: (pin: string) => Promise<boolean>;

  createProfile: (name: string, pin?: string) => Promise<Profile>;
  updateProfile: (profile: Profile) => Promise<Profile>;
  deleteProfile: (profileId: string) => Promise<VaultData>;
  verifyProfilePin: (profileId: string, pin: string) => Promise<boolean>;
  setActiveProfile: (profileId: string) => Promise<boolean>;

  pickAndSaveFile: (profileId: string) => Promise<StoredFileMeta | null>;
  readFileDataUrl: (
    profileId: string,
    fileId: string
  ) => Promise<{ dataUrl: string; meta: StoredFileMeta } | null>;
  deleteFile: (profileId: string, fileId: string) => Promise<boolean>;
  extractFieldsFromFile: (
    profileId: string,
    fileId: string
  ) => Promise<{
    rollNumber?: string;
    certificateNumber?: string;
    yearOfPassing?: string;
    percentage?: string;
    rawText: string;
  }>;

  processImage: (
    base64Input: string,
    opts: Record<string, unknown>
  ) => Promise<{
    dataUrl: string;
    width: number;
    height: number;
    sizeBytes: number;
    format: string;
  }>;
  imagesToPdf: (
    base64Images: string[],
    minKB?: number,
    maxKB?: number
  ) => Promise<{ dataUrl: string; sizeBytes: number }>;
  saveProcessed: (
    profileId: string,
    fileName: string,
    dataUrl: string,
    width?: number,
    height?: number
  ) => Promise<StoredFileMeta>;
  exportFile: (defaultName: string, dataUrl: string) => Promise<string | null>;
  saveCustomPreset: (preset: ExamPreset) => Promise<ExamPreset[]>;

  exportZip: (
    password?: string
  ) => Promise<{ path: string; sizeBytes: number; encrypted: boolean } | null>;
  importZip: (password?: string) => Promise<VaultData | null>;
  saveDriveConfig: (config: VaultData['googleDrive']) => Promise<boolean>;
  googleSignIn: (clientId: string, clientSecret: string) => Promise<{ refreshToken: string }>;
  uploadDrive: (password?: string) => Promise<{ fileId: string; name: string }>;
}

declare global {
  interface Window {
    examVault: ExamVaultAPI;
  }
}
