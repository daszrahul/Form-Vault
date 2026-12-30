export interface Qualification {
  id: string;
  level: string; // e.g., 10th, 12th, Graduation, Post-Graduation, Diploma, Custom
  institution: string;
  boardOrUniversity: string;
  rollNumber?: string;
  certificateNumber?: string;
  yearOfPassing: string;
  passingDate: string;
  resultDate: string;
  marksObtained: string;
  totalMarks: string;
  percentageOrCgpa: string;
  cgpa?: string;
  marksheetFileId?: string;
  certificateFileId?: string;
}

export interface IdentityDoc {
  id: string;
  type: string; // PAN, Driving License, Aadhaar, Passport, Voter ID, Custom
  number: string;
  issueDate: string;
  expiryDate: string;
  fileId?: string;
}

export interface CertificateDoc {
  id: string;
  name: string; // Residence Proof, Caste Certificate, EWS, Income, PwD, Custom
  issueNumber: string;
  issueDate: string;
  issuingAuthority: string;
  fileId?: string;
}

export interface CustomField {
  id: string;
  label: string;
  value: string;
}

export interface StoredFileMeta {
  id: string;
  originalName: string;
  relativePath: string; // relative to vault root, e.g. files/<profileId>/<id>.jpg
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  createdAt: string;
}

export interface Profile {
  id: string;
  name: string;
  pinHash?: string; // salted SHA-256: "salt:hash"
  createdAt: string;
  updatedAt: string;
  personal: {
    fullName: string;
    fatherName: string;
    motherName: string;
    dob: string;
    gender: string;
    category: string;
    email: string;
    phone: string;
    correspondenceAddress: string;
    permanentAddress: string;
  };
  qualifications: Qualification[];
  identities: IdentityDoc[];
  biometrics: {
    photoFileId?: string;
    signatureFileId?: string;
    leftThumbFileId?: string;
    rightThumbFileId?: string;
  };
  certificates: CertificateDoc[];
  customFields: CustomField[];
  files: Record<string, StoredFileMeta>;
}

export type DimensionUnit = 'px' | 'cm' | 'mm';
export type OutputFormat = 'jpg' | 'png' | 'webp' | 'pdf';

export interface ExamPreset {
  id: string;
  name: string;
  exam: string;
  category: 'Photo' | 'Signature' | 'Thumbprint' | 'Document';
  format: OutputFormat;
  minKB: number;
  maxKB: number;
  width: number;
  height: number;
  unit: DimensionUnit;
  dpi: number;
  isCustom?: boolean;
}

export interface GoogleDriveConfig {
  clientId: string;
  clientSecret: string;
  refreshToken?: string;
}

export interface VaultData {
  version: number;
  appPinHash?: string;
  activeProfileId?: string;
  profiles: Record<string, Profile>;
  customPresets: ExamPreset[];
  googleDrive?: GoogleDriveConfig;
}
