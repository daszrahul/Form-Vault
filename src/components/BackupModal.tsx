import React, { useState } from 'react';
import { X, Download, Upload, CloudUpload, ShieldCheck } from 'lucide-react';
import type { GoogleDriveConfig, VaultData } from '../types/vault';

interface BackupModalProps {
  vault: VaultData;
  onClose: () => void;
  onRestored: (data: VaultData) => void;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  vault,
  onClose,
  onRestored,
}) => {
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const [driveConfig, setDriveConfig] = useState<GoogleDriveConfig>(
    vault.googleDrive ?? { clientId: '', clientSecret: '', refreshToken: '' }
  );

  const handleExport = async () => {
    setBusy(true);
    setStatus('');
    try {
      const res = await window.examVault.exportZip(password || undefined);
      if (res) {
        setStatus(
          `Exported ${Math.round(res.sizeBytes / 1024)} KB (${res.encrypted ? 'Encrypted' : 'Plain ZIP'}) to ${res.path}`
        );
      }
    } catch (err) {
      setStatus(`Export failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    setBusy(true);
    setStatus('');
    try {
      const data = await window.examVault.importZip(password || undefined);
      if (data) {
        onRestored(data);
        setStatus('Backup restored successfully! All profiles and files are loaded.');
      }
    } catch (err) {
      setStatus(`Import failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setStatus('Opening Google Sign-In in your browser...');
    try {
      const { refreshToken } = await window.examVault.googleSignIn(
        driveConfig.clientId,
        driveConfig.clientSecret
      );
      const updated = { ...driveConfig, refreshToken };
      setDriveConfig(updated);
      await window.examVault.saveDriveConfig(updated);
      setStatus('Signed in with Google! Refresh token saved.');
    } catch (err) {
      setStatus(`Google Sign-In failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDriveUpload = async () => {
    setBusy(true);
    setStatus('');
    try {
      await window.examVault.saveDriveConfig(driveConfig);
      const res = await window.examVault.uploadDrive(password || undefined);
      setStatus(`Uploaded to Google Drive: ${res.name} (ID: ${res.fileId})`);
    } catch (err) {
      setStatus(`Google Drive upload failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-800 bg-slate-950 p-4 sm:p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            Backup, Export / Import & Google Drive
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-medium text-slate-400">
            Optional Backup Password (AES-256 Encryption)
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Leave blank for plain .zip"
            className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleExport}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> Export .zip
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleImport}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
          >
            <Upload className="w-4 h-4" /> Import .zip
          </button>
        </div>

        <div className="border-t border-slate-800 pt-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Optional Google Drive Upload (OAuth2)
          </h3>
          <input
            type="text"
            placeholder="Google OAuth Client ID"
            value={driveConfig.clientId}
            onChange={(e) => setDriveConfig({ ...driveConfig, clientId: e.target.value })}
            className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-100"
          />
          <input
            type="password"
            placeholder="Google OAuth Client Secret"
            value={driveConfig.clientSecret}
            onChange={(e) => setDriveConfig({ ...driveConfig, clientSecret: e.target.value })}
            className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-100"
          />
          <input
            type="password"
            placeholder="OAuth Refresh Token"
            value={driveConfig.refreshToken ?? ''}
            onChange={(e) => setDriveConfig({ ...driveConfig, refreshToken: e.target.value })}
            className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-100"
          />
          <button
            type="button"
            disabled={busy}
            onClick={handleDriveUpload}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <CloudUpload className="w-4 h-4" /> Upload Backup to Google Drive
          </button>
        </div>

        {status && (
          <div className="rounded-lg border border-slate-800 bg-slate-900 p-3 text-xs text-slate-300">
            {status}
          </div>
        )}
      </div>
    </div>
  );
};
