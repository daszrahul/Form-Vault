import React, { useState } from 'react';
import {
  User,
  GraduationCap,
  CreditCard,
  Fingerprint,
  FileBadge,
  Plus,
  Trash2,
  Upload,
  Wand2,
  Save,
  Pencil,
} from 'lucide-react';
import type { Profile } from '../types/vault';
import { CopyField } from './CopyField';

interface ProfileFormProps {
  profile: Profile;
  onChange: (updated: Profile) => void;
  onSave: () => void;
  onOpenInStudio: (fileId: string) => void;
}

type TabKey = 'personal' | 'qualifications' | 'identities' | 'biometrics' | 'certificates';

export const ProfileForm: React.FC<ProfileFormProps> = ({
  profile,
  onChange,
  onSave,
  onOpenInStudio,
}) => {
  const [tab, setTab] = useState<TabKey>('personal');
  const [isEditing, setIsEditing] = useState<boolean>(!profile.personal.fullName);

  const updatePersonal = (key: keyof Profile['personal'], val: string) => {
    onChange({
      ...profile,
      personal: { ...profile.personal, [key]: val },
    });
  };

  const attachFile = async (
    onAttached: (fileId: string, updatedFiles: Profile['files']) => void
  ) => {
    const meta = await window.examVault.pickAndSaveFile(profile.id);
    if (!meta) return;
    const updatedFiles = { ...profile.files, [meta.id]: meta };
    onAttached(meta.id, updatedFiles);
  };

  const renderFileBadge = (
    fileId?: string,
    onRemove?: () => void,
    onAutoFill?: (parsed: { rollNumber?: string; certificateNumber?: string; yearOfPassing?: string; percentage?: string }) => void
  ) => {
    if (!fileId || !profile.files[fileId]) return null;
    const meta = profile.files[fileId];
    return (
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs">
        <span className="min-w-0 truncate text-slate-300" title={meta.originalName}>
          {meta.originalName} ({Math.round(meta.sizeBytes / 1024)} KB)
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {onAutoFill && (
            <button
              type="button"
              onClick={async () => {
                const parsed = await window.examVault.extractFieldsFromFile(profile.id, fileId);
                onAutoFill(parsed);
              }}
              className="inline-flex items-center gap-1 rounded bg-emerald-600/20 px-2 py-1 text-emerald-300 hover:bg-emerald-600/30"
              title="Auto-fill fields from document"
            >
              Auto-fill
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenInStudio(fileId)}
            className="inline-flex items-center gap-1 rounded bg-indigo-600/20 px-2 py-1 text-indigo-300 hover:bg-indigo-600/30"
          >
            <Wand2 className="w-3 h-3" /> Studio
          </button>
          {onRemove && (
            <button
              type="button"
              onClick={onRemove}
              className="rounded p-1 text-rose-400 hover:bg-rose-500/10"
              title="Remove attachment"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'personal', label: 'Personal & Address', icon: <User className="w-4 h-4" /> },
    { key: 'qualifications', label: 'Qualifications', icon: <GraduationCap className="w-4 h-4" /> },
    { key: 'identities', label: 'Identities', icon: <CreditCard className="w-4 h-4" /> },
    { key: 'biometrics', label: 'Photo, Sig & Thumb', icon: <Fingerprint className="w-4 h-4" /> },
    { key: 'certificates', label: 'Certificates & Custom', icon: <FileBadge className="w-4 h-4" /> },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Top Tabs + Save */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-b border-slate-800 pb-3 mb-4">
        <div className="flex flex-nowrap sm:flex-wrap gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`shrink-0 inline-flex items-center gap-2 rounded-xl px-3 sm:px-3.5 py-2 text-xs font-medium transition-all duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.98] ${
                tab === t.key
                  ? 'bg-indigo-600 text-white shadow'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
        {isEditing ? (
          <button
            type="button"
            onClick={() => {
              onSave();
              setIsEditing(false);
            }}
            className="shrink-0 self-end sm:self-auto inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition"
          >
            <Save className="w-4 h-4" />
            Save Profile
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="shrink-0 self-end sm:self-auto inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition"
          >
            <Pencil className="w-4 h-4" />
            Edit Profile
          </button>
        )}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto pr-1 space-y-6">
        {tab === 'personal' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <CopyField readOnly={!isEditing} label="Full Name" value={profile.personal.fullName} onChange={(v) => updatePersonal('fullName', v)} placeholder="As per 10th marksheet" />
            <CopyField readOnly={!isEditing} label="Father's Name" value={profile.personal.fatherName} onChange={(v) => updatePersonal('fatherName', v)} />
            <CopyField readOnly={!isEditing} label="Mother's Name" value={profile.personal.motherName} onChange={(v) => updatePersonal('motherName', v)} />
            <CopyField readOnly={!isEditing} label="Date of Birth" type="date" value={profile.personal.dob} onChange={(v) => updatePersonal('dob', v)} />
            <CopyField readOnly={!isEditing} label="Gender" value={profile.personal.gender} onChange={(v) => updatePersonal('gender', v)} options={['Male', 'Female', 'Other']} placeholder="Select Gender" />
            <CopyField readOnly={!isEditing} label="Category" value={profile.personal.category} onChange={(v) => updatePersonal('category', v)} options={['General', 'OBC', 'OBC-NCL', 'SC', 'ST', 'EWS']} placeholder="Select Category" />
            <CopyField readOnly={!isEditing} label="Email Address" type="email" value={profile.personal.email} onChange={(v) => updatePersonal('email', v)} />
            <CopyField readOnly={!isEditing} label="Phone Number" value={profile.personal.phone} onChange={(v) => updatePersonal('phone', v)} />
            <CopyField readOnly={!isEditing} label="Correspondence Address" multiline value={profile.personal.correspondenceAddress} onChange={(v) => updatePersonal('correspondenceAddress', v)} />
            <CopyField readOnly={!isEditing} label="Permanent Address" multiline value={profile.personal.permanentAddress} onChange={(v) => updatePersonal('permanentAddress', v)} />
          </div>
        )}

        {tab === 'qualifications' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <p className="text-xs text-slate-400">Add 10th, 12th, Graduation, Diploma, or any other qualification.</p>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...profile,
                    qualifications: [
                      ...profile.qualifications,
                      {
                        id: crypto.randomUUID(),
                        level: 'Graduation',
                        institution: '',
                        boardOrUniversity: '',
                        yearOfPassing: '',
                        passingDate: '',
                        resultDate: '',
                        marksObtained: '',
                        totalMarks: '',
                        percentageOrCgpa: '',
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <Plus className="w-3.5 h-3.5" /> Add Qualification
              </button>
            </div>

            {profile.qualifications.map((q, idx) => {
              const updateQ = (patch: Partial<typeof q>) => {
                const next = [...profile.qualifications];
                const merged = { ...q, ...patch };
                if (patch.marksObtained !== undefined || patch.totalMarks !== undefined) {
                  const obt = parseFloat(merged.marksObtained);
                  const tot = parseFloat(merged.totalMarks);
                  if (!isNaN(obt) && !isNaN(tot) && tot > 0) {
                    const pct = ((obt / tot) * 100).toFixed(2);
                    merged.percentageOrCgpa = pct;
                    merged.cgpa = (parseFloat(pct) / 9.5).toFixed(2);
                  }
                }
                next[idx] = merged;
                onChange({ ...profile, qualifications: next });
              };
              const levels = ['10th', '12th', 'Diploma', 'Graduation', 'Post-Graduation', 'PhD', 'Other'];
              return (
                <div key={q.id} className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-indigo-300">{q.level || 'Qualification'}</span>
                    <div className="flex items-center gap-3">
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => setIsEditing(true)}
                          className="text-indigo-400 hover:text-indigo-300 text-xs inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...profile,
                            qualifications: profile.qualifications.filter((item) => item.id !== q.id),
                          })
                        }
                        className="text-rose-400 hover:text-rose-300 text-xs inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between min-h-[20px]">
                        <label className="text-xs font-medium text-slate-400">Level</label>
                      </div>
                      <select
                        value={levels.includes(q.level) ? q.level : 'Other'}
                        onChange={(e) => updateQ({ level: e.target.value })}
                        className="w-full h-[38px] rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                      >
                        {levels.map((lvl) => (
                          <option key={lvl} value={lvl}>{lvl}</option>
                        ))}
                      </select>
                    </div>
                    <CopyField readOnly={!isEditing} label="College / School Name" value={q.institution} onChange={(v) => updateQ({ institution: v })} />
                    <CopyField readOnly={!isEditing} label="Board / University" value={q.boardOrUniversity} onChange={(v) => updateQ({ boardOrUniversity: v })} />
                    <CopyField readOnly={!isEditing} label="Roll No" value={q.rollNumber ?? ''} onChange={(v) => updateQ({ rollNumber: v })} />
                    <CopyField readOnly={!isEditing} label="Certificate Number" value={q.certificateNumber ?? ''} onChange={(v) => updateQ({ certificateNumber: v })} />
                    <CopyField readOnly={!isEditing} label="Year of Passing" value={q.yearOfPassing} onChange={(v) => updateQ({ yearOfPassing: v })} />
                    <CopyField readOnly={!isEditing} label="Passing Date" type="date" value={q.passingDate} onChange={(v) => updateQ({ passingDate: v })} />
                    <CopyField readOnly={!isEditing} label="Result Date" type="date" value={q.resultDate} onChange={(v) => updateQ({ resultDate: v })} />
                    <CopyField readOnly={!isEditing} label="Marks Obtained" value={q.marksObtained} onChange={(v) => updateQ({ marksObtained: v })} />
                    <CopyField readOnly={!isEditing} label="Total Marks" value={q.totalMarks} onChange={(v) => updateQ({ totalMarks: v })} />
                    <div className="grid grid-cols-2 gap-2">
                      <CopyField
                        readOnly={!isEditing}
                        label="Percentage (%)"
                        value={q.percentageOrCgpa}
                        onChange={(v) => {
                          const num = parseFloat(v);
                          updateQ({
                            percentageOrCgpa: v,
                            cgpa: !isNaN(num) ? (num / 9.5).toFixed(2) : q.cgpa,
                          });
                        }}
                      />
                      <CopyField
                        readOnly={!isEditing}
                        label="CGPA (÷9.5)"
                        value={q.cgpa ?? ''}
                        onChange={(v) => {
                          const num = parseFloat(v);
                          updateQ({
                            cgpa: v,
                            percentageOrCgpa: !isNaN(num) ? (num * 9.5).toFixed(2) : q.percentageOrCgpa,
                          });
                        }}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-400">Marksheet</span>
                        <button
                          type="button"
                          onClick={() =>
                            attachFile((fileId, files) => {
                              const next = [...profile.qualifications];
                              next[idx] = { ...q, marksheetFileId: fileId };
                              onChange({ ...profile, files, qualifications: next });
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
                        >
                          <Upload className="w-3 h-3" /> Upload
                        </button>
                      </div>
                      {renderFileBadge(
                        q.marksheetFileId,
                        () => updateQ({ marksheetFileId: undefined }),
                        (parsed) =>
                          updateQ({
                            rollNumber: parsed.rollNumber ?? q.rollNumber,
                            certificateNumber: parsed.certificateNumber ?? q.certificateNumber,
                            yearOfPassing: parsed.yearOfPassing ?? q.yearOfPassing,
                            percentageOrCgpa: parsed.percentage ?? q.percentageOrCgpa,
                          })
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-400">Certificate</span>
                        <button
                          type="button"
                          onClick={() =>
                            attachFile((fileId, files) => {
                              const next = [...profile.qualifications];
                              next[idx] = { ...q, certificateFileId: fileId };
                              onChange({ ...profile, files, qualifications: next });
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
                        >
                          <Upload className="w-3 h-3" /> Upload
                        </button>
                      </div>
                      {renderFileBadge(q.certificateFileId, () => updateQ({ certificateFileId: undefined }))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'identities' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <p className="text-xs text-slate-400">PAN, Driving License, Aadhaar, Passport, Voter ID (single or multiple).</p>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...profile,
                    identities: [
                      ...profile.identities,
                      { id: crypto.randomUUID(), type: 'PAN Card', number: '', issueDate: '', expiryDate: '' },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <Plus className="w-3.5 h-3.5" /> Add Identity
              </button>
            </div>
            {profile.identities.map((idDoc, idx) => {
              const updateId = (patch: Partial<typeof idDoc>) => {
                const next = [...profile.identities];
                next[idx] = { ...idDoc, ...patch };
                onChange({ ...profile, identities: next });
              };
              return (
                <div key={idDoc.id} className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-semibold text-indigo-300">{idDoc.type || 'Identity'}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...profile,
                          identities: profile.identities.filter((item) => item.id !== idDoc.id),
                        })
                      }
                      className="text-rose-400 hover:text-rose-300 text-xs inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <CopyField readOnly={!isEditing} label="ID Type" value={idDoc.type} onChange={(v) => updateId({ type: v })} />
                    <CopyField readOnly={!isEditing} label="ID Number" value={idDoc.number} onChange={(v) => updateId({ number: v })} />
                    <CopyField readOnly={!isEditing} label="Issue Date" type="date" value={idDoc.issueDate} onChange={(v) => updateId({ issueDate: v })} />
                    <CopyField readOnly={!isEditing} label="Expiry Date" type="date" value={idDoc.expiryDate} onChange={(v) => updateId({ expiryDate: v })} />
                  </div>
                  <div className="pt-1 space-y-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        attachFile((fileId, files) => {
                          const next = [...profile.identities];
                          next[idx] = { ...idDoc, fileId };
                          onChange({ ...profile, files, identities: next });
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
                    >
                      <Upload className="w-3 h-3" /> Upload Document
                    </button>
                    {renderFileBadge(idDoc.fileId, () => updateId({ fileId: undefined }))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'biometrics' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(
              [
                ['photoFileId', 'Passport Photo'],
                ['signatureFileId', 'Signature'],
                ['leftThumbFileId', 'Left Thumb Impression'],
                ['rightThumbFileId', 'Right Thumb Impression'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-200">{label}</span>
                  <button
                    type="button"
                    onClick={() =>
                      attachFile((fileId, files) =>
                        onChange({
                          ...profile,
                          files,
                          biometrics: { ...profile.biometrics, [key]: fileId },
                        })
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
                  >
                    <Upload className="w-3.5 h-3.5" /> Upload
                  </button>
                </div>
                {renderFileBadge(profile.biometrics[key], () =>
                  onChange({
                    ...profile,
                    biometrics: { ...profile.biometrics, [key]: undefined },
                  })
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'certificates' && (
          <div className="space-y-6">
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <p className="text-xs text-slate-400">Residence Proof, Caste, EWS, Income, PwD, etc.</p>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...profile,
                      certificates: [
                        ...profile.certificates,
                        { id: crypto.randomUUID(), name: 'Residence Proof', issueNumber: '', issueDate: '', issuingAuthority: '' },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Certificate
                </button>
              </div>
              {profile.certificates.map((cert, idx) => {
                const updateCert = (patch: Partial<typeof cert>) => {
                  const next = [...profile.certificates];
                  next[idx] = { ...cert, ...patch };
                  onChange({ ...profile, certificates: next });
                };
                return (
                  <div key={cert.id} className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-semibold text-indigo-300">{cert.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...profile,
                            certificates: profile.certificates.filter((c) => c.id !== cert.id),
                          })
                        }
                        className="text-rose-400 hover:text-rose-300 text-xs inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between min-h-[20px]">
                          <label className="text-xs font-medium text-slate-400">Certificate Name</label>
                        </div>
                        <select
                          value={[
                            'Residence Proof',
                            'Domicile Certificate',
                            'Caste Certificate',
                            'OBC-NCL Certificate',
                            'EWS Certificate',
                            'Income Certificate',
                            'PwD / Disability Certificate',
                            'Character Certificate',
                            'Migration Certificate',
                            'Transfer Certificate',
                            'Experience Certificate',
                            'Other',
                          ].includes(cert.name) ? cert.name : 'Other'}
                          onChange={(e) => updateCert({ name: e.target.value })}
                          className="w-full h-[38px] rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                        >
                          {[
                            'Residence Proof',
                            'Domicile Certificate',
                            'Caste Certificate',
                            'OBC-NCL Certificate',
                            'EWS Certificate',
                            'Income Certificate',
                            'PwD / Disability Certificate',
                            'Character Certificate',
                            'Migration Certificate',
                            'Transfer Certificate',
                            'Experience Certificate',
                            'Other',
                          ].map((name) => (
                            <option key={name} value={name}>{name}</option>
                          ))}
                        </select>
                      </div>
                      <CopyField readOnly={!isEditing} label="Certificate Number" value={cert.issueNumber} onChange={(v) => updateCert({ issueNumber: v })} />
                      <CopyField readOnly={!isEditing} label="Issue Date" type="date" value={cert.issueDate} onChange={(v) => updateCert({ issueDate: v })} />
                      <CopyField readOnly={!isEditing} label="Issuing Authority" value={cert.issuingAuthority} onChange={(v) => updateCert({ issuingAuthority: v })} />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        attachFile((fileId, files) => {
                          const next = [...profile.certificates];
                          next[idx] = { ...cert, fileId };
                          onChange({ ...profile, files, certificates: next });
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
                    >
                      <Upload className="w-3 h-3" /> Upload Certificate
                    </button>
                    {renderFileBadge(cert.fileId, () => updateCert({ fileId: undefined }))}
                  </div>
                );
              })}
            </div>

            {/* Custom Fields */}
            <div className="space-y-3 border-t border-slate-800 pt-4">
              <div className="flex justify-between items-center">
                <p className="text-xs text-slate-400">Custom Fields (any extra details you frequently paste)</p>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...profile,
                      customFields: [
                        ...profile.customFields,
                        { id: crypto.randomUUID(), label: 'Custom Field', value: '' },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Custom Field
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {profile.customFields.map((cf, idx) => (
                  <div key={cf.id} className="rounded-lg border border-slate-800 bg-slate-900/40 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        value={cf.label}
                        onChange={(e) => {
                          const next = [...profile.customFields];
                          next[idx] = { ...cf, label: e.target.value };
                          onChange({ ...profile, customFields: next });
                        }}
                        className="bg-transparent text-xs font-semibold text-indigo-300 focus:outline-none border-b border-slate-800"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...profile,
                            customFields: profile.customFields.filter((item) => item.id !== cf.id),
                          })
                        }
                        className="text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <CopyField
                      label="Value"
                      value={cf.value}
                      onChange={(v) => {
                        const next = [...profile.customFields];
                        next[idx] = { ...cf, value: v };
                        onChange({ ...profile, customFields: next });
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
