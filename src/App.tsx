import React, { useEffect, useState } from 'react';
import {
  Users,
  Plus,
  Wand2,
  Shield,
  Lock,
  Trash2,
  FolderKanban,
  Menu,
  X,
} from 'lucide-react';
import type { ExamPreset, Profile, VaultData } from './types/vault';
import { ProfileForm } from './components/ProfileForm';
import { DocumentStudio } from './components/DocumentStudio';
import { BackupModal } from './components/BackupModal';

export default function App() {
  const [vault, setVault] = useState<VaultData | null>(null);
  const [activeProfile, setActiveProfile] = useState<Profile | null>(null);
  const [view, setView] = useState<'profile' | 'studio'>('profile');
  const [studioFileId, setStudioFileId] = useState<string | undefined>();
  const [showBackup, setShowBackup] = useState(false);
  const [showNewProfile, setShowNewProfile] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfilePin, setNewProfilePin] = useState('');
  const [showPinModal, setShowPinModal] = useState(false);
  const [appPinInput, setAppPinInput] = useState('');

  const [locked, setLocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const refreshVault = async () => {
    const data = await window.examVault.loadVault();
    setVault(data);
    if (data.appPinHash) {
      setLocked(true);
    }
    const profiles = Object.values(data.profiles);
    if (data.activeProfileId && data.profiles[data.activeProfileId]) {
      setActiveProfile(data.profiles[data.activeProfileId]);
    } else if (profiles.length > 0) {
      setActiveProfile(profiles[0]);
    } else {
      setActiveProfile(null);
    }
  };

  useEffect(() => {
    refreshVault();
  }, []);

  const handleUnlockApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await window.examVault.verifyAppPin(pinInput);
    if (ok) {
      setLocked(false);
      setPinInput('');
      setPinError('');
    } else {
      setPinError('Incorrect PIN');
    }
  };

  const handleCreateProfile = () => {
    setNewProfileName('');
    setNewProfilePin('');
    setShowNewProfile(true);
  };

  const submitCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    const created = await window.examVault.createProfile(
      newProfileName.trim(),
      newProfilePin.trim() || undefined
    );
    const data = await window.examVault.loadVault();
    setVault(data);
    setActiveProfile(created);
    setView('profile');
    setShowNewProfile(false);
  };

  const handleSaveProfile = async () => {
    if (!activeProfile) return;
    const updated = await window.examVault.updateProfile(activeProfile);
    const data = await window.examVault.loadVault();
    setVault(data);
    setActiveProfile(updated);
  };

  const handleDeleteProfile = async (id: string) => {
    if (!confirm('Delete this profile and all its stored documents?')) return;
    const data = await window.examVault.deleteProfile(id);
    setVault(data);
    const remaining = Object.values(data.profiles);
    setActiveProfile(remaining[0] ?? null);
  };

  const handleSetAppPin = () => {
    setAppPinInput('');
    setShowPinModal(true);
  };

  const submitAppPin = async (e: React.FormEvent) => {
    e.preventDefault();
    await window.examVault.setAppPin(appPinInput.trim() || null);
    setShowPinModal(false);
  };

  if (locked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4">
        <form
          onSubmit={handleUnlockApp}
          className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4 shadow-2xl"
        >
          <div className="flex items-center gap-2 text-indigo-400">
            <Lock className="w-6 h-6" />
            <h1 className="text-lg font-bold text-slate-100">FormVault Locked</h1>
          </div>
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="Enter App PIN"
            autoFocus
            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100"
          />
          {pinError && <p className="text-xs text-rose-400">{pinError}</p>}
          <button
            type="submit"
            className="w-full rounded-lg bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Unlock
          </button>
        </form>
      </div>
    );
  }

  const profiles = vault ? Object.values(vault.profiles) : [];

  return (
    <div className="flex flex-col md:flex-row min-h-screen md:h-screen bg-slate-950 text-slate-100 md:overflow-hidden">
      {/* Mobile Header */}
      <header className="flex md:hidden items-center justify-between border-b border-slate-800 bg-slate-900/90 backdrop-blur px-4 py-3 sticky top-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
            FV
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold leading-tight truncate">FormVault</h1>
            {activeProfile && (
              <p className="text-[11px] text-slate-400 truncate">{activeProfile.name}</p>
            )}
          </div>
        </div>
        {activeProfile && (
          <div className="flex items-center gap-1 rounded-lg bg-slate-800/80 p-1 shrink-0">
            <button
              type="button"
              onClick={() => setView('profile')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                view === 'profile'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Profile
            </button>
            <button
              type="button"
              onClick={() => {
                setStudioFileId(undefined);
                setView('studio');
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                view === 'studio'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Studio
            </button>
          </div>
        )}
      </header>

      {/* Mobile Drawer Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Sidebar / Mobile Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 max-w-[85vw] border-r border-slate-800 bg-slate-900 md:bg-slate-900/50 flex flex-col justify-between p-4 transition-transform duration-200 ease-out md:static md:w-64 md:translate-x-0 md:shrink-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="space-y-5 overflow-y-auto">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white">
                FV
              </div>
              <div>
                <h1 className="text-sm font-bold leading-tight">FormVault</h1>
                <p className="text-[11px] text-slate-400">100% Local & Private</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="md:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Close menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400 px-1">
              <span className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> Profiles
              </span>
              <button
                onClick={() => {
                  setMobileNavOpen(false);
                  handleCreateProfile();
                }}
                className="text-indigo-400 hover:text-indigo-300"
                title="New Profile"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1 max-h-60 overflow-y-auto overflow-x-hidden">
              {profiles.map((p) => (
                <div
                  key={p.id}
                  onClick={() => {
                    setActiveProfile(p);
                    window.examVault.setActiveProfile(p.id);
                    setView('profile');
                    setMobileNavOpen(false);
                  }}
                  className={`group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium cursor-pointer transition-all duration-200 ease-out hover:translate-x-0.5 active:scale-[0.98] ${
                    activeProfile?.id === p.id
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">{p.name}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteProfile(p.id);
                    }}
                    className="opacity-70 md:opacity-0 md:group-hover:opacity-100 text-rose-300 hover:text-rose-200 shrink-0 ml-2"
                    title="Delete Profile"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {profiles.length === 0 && (
                <p className="text-xs text-slate-500 px-1 py-2">
                  Click + to create your first profile.
                </p>
              )}
            </div>
          </div>

          {activeProfile && (
            <div className="space-y-1.5 border-t border-slate-800 pt-4">
              <button
                onClick={() => {
                  setView('profile');
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200 ease-out hover:translate-x-0.5 active:scale-[0.98] ${
                  view === 'profile'
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                }`}
              >
                <FolderKanban className="w-5 h-5" /> Profile Details
              </button>
              <button
                onClick={() => {
                  setStudioFileId(undefined);
                  setView('studio');
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200 ease-out hover:translate-x-0.5 active:scale-[0.98] ${
                  view === 'studio'
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                }`}
              >
                <Wand2 className="w-5 h-5" /> Document Studio
              </button>
            </div>
          )}
        </div>

        <div className="space-y-2 border-t border-slate-800 pt-3">
          <button
            onClick={() => {
              setMobileNavOpen(false);
              setShowBackup(true);
            }}
            className="w-full flex items-center gap-2 rounded-lg bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <Shield className="w-4 h-4 text-emerald-400" /> Backup & Drive
          </button>
          <button
            onClick={() => {
              setMobileNavOpen(false);
              handleSetAppPin();
            }}
            className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <Lock className="w-4 h-4" /> Set / Remove App PIN
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-3 sm:p-4 md:p-6 min-w-0 overflow-y-auto lg:overflow-hidden">
        {!activeProfile ? (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-4">
            <h2 className="text-xl font-bold text-slate-200">Welcome to FormVault</h2>
            <p className="text-sm text-slate-400 max-w-md">
              Store your qualifications, marksheets, PAN/DL, photos, signatures, and thumbprints locally—and resize them for any exam form in seconds.
            </p>
            <button
              onClick={handleCreateProfile}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              <Plus className="w-4 h-4" /> Create First Profile
            </button>
          </div>
        ) : view === 'profile' ? (
          <ProfileForm
            profile={activeProfile}
            onChange={setActiveProfile}
            onSave={handleSaveProfile}
            onOpenInStudio={(fileId) => {
              setStudioFileId(fileId);
              setView('studio');
            }}
          />
        ) : (
          <DocumentStudio
            profile={activeProfile}
            initialFileId={studioFileId}
            customPresets={vault?.customPresets ?? []}
            onSaveCustomPreset={async (preset: ExamPreset) => {
              const updated = await window.examVault.saveCustomPreset(preset);
              if (vault) setVault({ ...vault, customPresets: updated });
            }}
            onSavedToProfile={refreshVault}
          />
        )}
      </main>

      {showBackup && vault && (
        <BackupModal
          vault={vault}
          onClose={() => setShowBackup(false)}
          onRestored={(data) => {
            setVault(data);
            const first = Object.values(data.profiles)[0] ?? null;
            setActiveProfile(first);
          }}
        />
      )}

      {showNewProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={submitCreateProfile}
            className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-950 p-6 space-y-4 shadow-2xl"
          >
            <h2 className="text-base font-bold text-slate-100">Create New Profile</h2>
            <div className="space-y-2">
              <label className="text-xs text-slate-400">Profile Name</label>
              <input
                type="text"
                autoFocus
                required
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="e.g., Rahul or Friend's Name"
                className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs text-slate-400">Optional Profile PIN</label>
              <input
                type="password"
                value={newProfilePin}
                onChange={(e) => setNewProfilePin(e.target.value)}
                placeholder="Leave blank for no PIN"
                className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewProfile(false)}
                className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Create Profile
              </button>
            </div>
          </form>
        </div>
      )}

      {showPinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={submitAppPin}
            className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-950 p-6 space-y-4 shadow-2xl"
          >
            <h2 className="text-base font-bold text-slate-100">Set / Remove App PIN</h2>
            <input
              type="password"
              autoFocus
              value={appPinInput}
              onChange={(e) => setAppPinInput(e.target.value)}
              placeholder="Enter new PIN (leave blank to remove)"
              className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPinModal(false)}
                className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Save PIN
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
