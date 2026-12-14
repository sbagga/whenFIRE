import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  Cloud,
  CloudOff,
  CloudUpload,
  Globe,
  Loader2,
  LogOut,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import { formatLocationLabel } from '../currency';
import { SavedCloudProfile } from '../services/cloudProfiles';
import { formatCurrency } from '../simulation';

export const GoogleGIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    aria-hidden="true"
    focusable="false"
  >
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 86400 * 7) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getProfilePortfolioTotal(profile: SavedCloudProfile): number {
  return profile.planData.assets
    .filter((a) => a.enabled)
    .reduce((sum, a) => sum + (Number(a.balance) || 0), 0);
}

interface CloudAccountMenuProps {
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  showSetupModal: boolean;
  onSetShowSetupModal: (open: boolean) => void;
  cloudProfiles: SavedCloudProfile[];
  activeCloudProfileId: string | null;
  cloudProfileName: string;
  onChangeCloudProfileName: (name: string) => void;
  hasUnsavedCloudChanges: boolean;
  cloudBusy: boolean;
  cloudLoadingList: boolean;
  cloudError: string | null;
  onDismissCloudError: () => void;
  autoSaveEnabled: boolean;
  onToggleAutoSave: (enabled: boolean) => void;
  onSaveCurrentToCloud: () => Promise<void>;
  onSaveAsNewCloudProfile: () => Promise<void>;
  onLoadCloudProfile: (profile: SavedCloudProfile) => void;
  onDeleteCloudProfile: (profile: SavedCloudProfile) => Promise<void>;
  onRefreshCloudProfiles: () => Promise<void>;
  onOpenShareModal: () => void;
}

export const CloudAccountMenu: React.FC<CloudAccountMenuProps> = ({
  isOpen,
  onToggleOpen,
  showSetupModal,
  onSetShowSetupModal,
  cloudProfiles,
  activeCloudProfileId,
  cloudProfileName,
  onChangeCloudProfileName,
  hasUnsavedCloudChanges,
  cloudBusy,
  cloudLoadingList,
  cloudError,
  onDismissCloudError,
  autoSaveEnabled,
  onToggleAutoSave,
  onSaveCurrentToCloud,
  onSaveAsNewCloudProfile,
  onLoadCloudProfile,
  onDeleteCloudProfile,
  onRefreshCloudProfiles,
  onOpenShareModal,
}) => {
  const {
    user,
    authLoading,
    signingIn,
    isConfigured,
    missingConfigKeys,
    projectId,
    authError,
    signInWithGoogle,
    signOutUser,
    clearAuthError,
  } = useAuth();

  const menuRef = useRef<HTMLDivElement | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onToggleOpen(false);
        setConfirmDeleteId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onToggleOpen]);

  useEffect(() => {
    if (!showSetupModal) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSetShowSetupModal(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [showSetupModal, onSetShowSetupModal]);

  const activeProfile = cloudProfiles.find((p) => p.id === activeCloudProfileId) || null;
  const combinedError = authError || cloudError;

  const initials = (user?.displayName || user?.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  if (authLoading) {
    return (
      <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-400 text-xs">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span className="hidden sm:inline">Account...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          disabled={signingIn}
          onClick={() => {
            if (!isConfigured) {
              onSetShowSetupModal(true);
              return;
            }
            void signInWithGoogle('header');
          }}
          title={
            isConfigured
              ? 'Sign in with Google to save & sync your retirement profiles'
              : 'Configure Firebase Web App env vars to enable Google Sign-In'
          }
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs font-semibold transition cursor-pointer disabled:opacity-60"
        >
          {signingIn ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
          ) : (
            <GoogleGIcon className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{signingIn ? 'Signing in...' : 'Sign in'}</span>
        </button>

        {authError && (
          <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-slate-900 border border-rose-500/50 shadow-2xl p-3.5 z-50 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="text-xs font-semibold text-rose-300">
                Google Sign-In Error
              </div>
              <button
                type="button"
                onClick={clearAuthError}
                aria-label="Dismiss error"
                className="p-0.5 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">{authError}</p>
          </div>
        )}

        {showSetupModal &&
          createPortal(
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
              onClick={() => onSetShowSetupModal(false)}
              role="dialog"
              aria-modal="true"
              aria-labelledby="firebase-setup-modal-title"
            >
              <div
                className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-6 space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center">
                      <ShieldCheck className="w-5 h-5 text-indigo-400" />
                    </div>
                    <div>
                      <h2
                        id="firebase-setup-modal-title"
                        className="text-sm sm:text-base font-bold text-white"
                      >
                        Finish Firebase Setup for Google Sign-In
                      </h2>
                      <p className="text-[11px] text-slate-400">
                        Target GCP Project:{' '}
                        <span className="font-mono text-indigo-300">{projectId}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSetShowSetupModal(false)}
                    aria-label="Close setup dialog"
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  Google Sign-In and Cloud Firestore profile saving require your
                  public Firebase Web App identifiers (no OAuth client secret or
                  private key is ever stored in the client).
                </p>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <div className="text-[11px] font-semibold text-amber-300">
                    Missing Vite environment variables:
                  </div>
                  <ul className="text-[11px] font-mono text-slate-300 space-y-0.5 list-disc list-inside">
                    {missingConfigKeys.map((key) => (
                      <li key={key}>{key}</li>
                    ))}
                  </ul>
                </div>

                <ol className="text-xs text-slate-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li>
                    Add Firebase to GCP project{' '}
                    <span className="font-mono text-indigo-300">{projectId}</span>{' '}
                    and enable <strong>Authentication → Google</strong>.
                  </li>
                  <li>
                    Register a Web App in Firebase Project Settings and copy the
                    public <span className="font-mono">apiKey</span> and{' '}
                    <span className="font-mono">appId</span> into a gitignored{' '}
                    <span className="font-mono">.env.local</span> file (see{' '}
                    <span className="font-mono">.env.example</span>).
                  </li>
                  <li>
                    Deploy <span className="font-mono">firestore.rules</span> so
                    only the signed-in owner can read/write their profiles, and
                    restart the dev server.
                  </li>
                </ol>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => onSetShowSetupModal(false)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Got it
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )}
      </div>
    );
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => {
          setConfirmDeleteId(null);
          onToggleOpen(!isOpen);
        }}
        className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs font-semibold transition cursor-pointer"
        title={`Signed in as ${user.displayName || user.email || 'Google user'}`}
      >
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt={user.displayName || 'Account avatar'}
            referrerPolicy="no-referrer"
            className="w-6 h-6 rounded-lg object-cover border border-slate-700"
          />
        ) : (
          <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center">
            {initials}
          </span>
        )}

        <span className="hidden md:inline max-w-[130px] truncate">
          {activeProfile ? activeProfile.name : user.displayName?.split(' ')[0] || 'Cloud'}
        </span>

        {cloudBusy ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400 shrink-0" />
        ) : activeProfile && !hasUnsavedCloudChanges ? (
          <span
            className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"
            title="Synced to Firestore"
          />
        ) : (
          <span
            className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
            title="Unsaved local changes"
          />
        )}

        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-[340px] sm:w-[390px] rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-4 z-50 space-y-3.5">
          {/* User Identity Row */}
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account avatar'}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-xl object-cover border border-slate-700 shrink-0"
                />
              ) : (
                <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {initials}
                </span>
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {user.displayName || 'Google Account'}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {user.email}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onToggleOpen(false);
                void signOutUser();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-[11px] font-medium transition cursor-pointer shrink-0"
              title="Sign out of Google"
            >
              <LogOut className="w-3 h-3" />
              Sign out
            </button>
          </div>

          {/* Error Banner */}
          {combinedError && (
            <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-[11px] text-rose-200 flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <CloudOff className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{combinedError}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  clearAuthError();
                  onDismissCloudError();
                }}
                aria-label="Dismiss cloud error"
                className="text-rose-300 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Current Cloud Profile Save Form */}
          <div className="p-3 rounded-xl bg-slate-950/85 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="cloud-profile-name-input"
                className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5"
              >
                <Cloud className="w-3.5 h-3.5 text-indigo-400" />
                <span>Cloud Profile Name</span>
              </label>
              {activeProfile ? (
                hasUnsavedCloudChanges ? (
                  <span className="text-[10px] font-semibold text-amber-300">
                    Unsaved changes
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                    <Check className="w-3 h-3" />
                    Synced
                  </span>
                )
              ) : (
                <span className="text-[10px] text-slate-400">Not saved yet</span>
              )}
            </div>

            <input
              id="cloud-profile-name-input"
              type="text"
              maxLength={100}
              value={cloudProfileName}
              onChange={(e) => onChangeCloudProfileName(e.target.value)}
              placeholder="My Retirement Plan"
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:border-indigo-500 focus:outline-none"
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={cloudBusy}
                onClick={() => void onSaveCurrentToCloud()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
              >
                {cloudBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5" />
                )}
                <span>{activeProfile ? 'Update Cloud Profile' : 'Save to Cloud'}</span>
              </button>

              {activeProfile && (
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => void onSaveAsNewCloudProfile()}
                  title="Save current plan as a separate cloud profile"
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 text-xs font-medium transition cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onToggleOpen(false);
                onOpenShareModal();
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-emerald-500/40 text-emerald-300 text-xs font-semibold transition cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>
                {activeProfile?.isPublic
                  ? 'Manage Public Share Link'
                  : 'Share Publicly (Anonymous)'}
              </span>
            </button>

            <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer select-none">
              <span className="text-[11px] text-slate-400">
                Auto-save edits to active cloud profile
              </span>
              <input
                type="checkbox"
                checked={autoSaveEnabled}
                onChange={(e) => onToggleAutoSave(e.target.checked)}
                className="rounded border-slate-600 accent-indigo-500 cursor-pointer"
              />
            </label>
          </div>

          {/* Saved Cloud Profiles List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[11px] font-bold text-slate-300">
                Saved Cloud Profiles ({cloudProfiles.length})
              </span>
              <button
                type="button"
                disabled={cloudLoadingList}
                onClick={() => void onRefreshCloudProfiles()}
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-indigo-300 transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${cloudLoadingList ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            </div>

            {cloudLoadingList && cloudProfiles.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                <span>Loading your saved profiles...</span>
              </div>
            ) : cloudProfiles.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-950/70 border border-dashed border-slate-800 text-center text-[11px] text-slate-400 leading-relaxed">
                No cloud profiles saved yet. Click{' '}
                <strong className="text-slate-200">Save to Cloud</strong> above
                to store your current retirement plan.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                {cloudProfiles.map((profile) => {
                  const isActive = profile.id === activeCloudProfileId;
                  const portfolioTotal = getProfilePortfolioTotal(profile);
                  const retireAge = profile.planData.assumptions.retirementAge;
                  const profileCurrency = profile.planData.assumptions.currency;
                  const profileLocation = formatLocationLabel(
                    profile.planData.assumptions.country,
                    profile.planData.assumptions.city
                  );
                  const isConfirmingDelete = confirmDeleteId === profile.id;

                  return (
                    <div
                      key={profile.id}
                      className={`p-2.5 rounded-xl border transition ${
                        isActive
                          ? 'bg-indigo-950/50 border-indigo-500/50'
                          : 'bg-slate-950/80 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onLoadCloudProfile(profile);
                          }}
                          className="flex-1 text-left min-w-0 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-semibold text-white truncate">
                              {profile.name}
                            </span>
                            {isActive && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[9px] font-semibold shrink-0">
                                Active
                              </span>
                            )}
                            {profile.isPublic && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-950/80 border border-sky-500/40 text-sky-300 text-[9px] font-semibold shrink-0">
                                <Globe className="w-2.5 h-2.5" />
                                Public
                              </span>
                            )}
                          </div>
                          {profileLocation && (
                            <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-0.5 truncate">
                              <MapPin className="w-2.5 h-2.5 text-sky-400 shrink-0" />
                              <span className="truncate">{profileLocation}</span>
                            </div>
                          )}
                          <div className="flex items-center gap-2.5 text-[10px] font-mono text-slate-400 mt-1">
                            <span>
                              Portfolio:{' '}
                              <strong className="text-emerald-400">
                                {formatCurrency(portfolioTotal, true, profileCurrency)}
                              </strong>
                            </span>
                            <span>
                              Retire:{' '}
                              <strong className="text-amber-300">
                                {retireAge}
                              </strong>
                            </span>
                            <span className="font-sans text-slate-500 ml-auto">
                              {formatRelativeTime(profile.updatedAt)}
                            </span>
                          </div>
                        </button>

                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={cloudBusy}
                              onClick={() => {
                                setConfirmDeleteId(null);
                                void onDeleteCloudProfile(profile);
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-1.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(profile.id)}
                            aria-label={`Delete ${profile.name}`}
                            title="Delete cloud profile"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800/80 transition cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Privacy Footer */}
          <div className="pt-2.5 border-t border-slate-800 flex items-center gap-1.5 text-[10px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              Saved privately to your Google account in{' '}
              <span className="font-semibold text-slate-300">whenFIRE-app</span>.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
