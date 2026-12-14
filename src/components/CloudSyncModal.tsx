import React, { useEffect } from 'react';
import { Cloud, CloudDownload, CloudUpload, MapPin, X } from 'lucide-react';
import { SavedCloudProfile } from '../services/cloudProfiles';
import { formatCurrency } from '../simulation';
import { CurrencyCode, formatLocationLabel } from '../currency';

interface CloudSyncModalProps {
  cloudProfile: SavedCloudProfile;
  totalCloudProfiles: number;
  localPortfolioTotal: number;
  localRetireAge: number;
  localCurrency: CurrencyCode;
  busy: boolean;
  onLoadCloud: () => void;
  onSaveLocalAsNew: () => void;
  onKeepLocalOnly: () => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  cloudProfile,
  totalCloudProfiles,
  localPortfolioTotal,
  localRetireAge,
  localCurrency,
  busy,
  onLoadCloud,
  onSaveLocalAsNew,
  onKeepLocalOnly,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onKeepLocalOnly();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [busy, onKeepLocalOnly]);

  const cloudPortfolioTotal = cloudProfile.planData.assets
    .filter((a) => a.enabled)
    .reduce((sum, a) => sum + (Number(a.balance) || 0), 0);
  const cloudRetireAge = cloudProfile.planData.assumptions.retirementAge;
  const cloudCurrency = cloudProfile.planData.assumptions.currency;
  const cloudLocation = formatLocationLabel(
    cloudProfile.planData.assumptions.country,
    cloudProfile.planData.assumptions.city
  );
  const updatedDate = new Date(cloudProfile.updatedAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      onClick={() => {
        if (!busy) onKeepLocalOnly();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-sync-modal-title"
    >
      <div
        className="relative w-full max-w-xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h2
                id="cloud-sync-modal-title"
                className="text-base sm:text-lg font-bold text-white"
              >
                Cloud Profile Found — How Would You Like to Sync?
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                You have unsaved edits in this browser and{' '}
                {totalCloudProfiles === 1
                  ? '1 saved profile'
                  : `${totalCloudProfiles} saved profiles`}{' '}
                in your Google account.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onKeepLocalOnly}
            aria-label="Close sync dialog"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-950/90 border border-indigo-500/40 space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-indigo-300 font-semibold">
              Latest Saved Cloud Profile
            </div>
            <div className="text-sm font-bold text-white truncate">
              {cloudProfile.name}
            </div>
            <div className="text-[11px] text-slate-400 flex items-center gap-2 flex-wrap">
              <span>Updated {updatedDate}</span>
              {cloudLocation && (
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <MapPin className="w-3 h-3" />
                  {cloudLocation}
                </span>
              )}
            </div>
            <div className="pt-1 flex items-center gap-3 font-mono text-[11px]">
              <span className="text-emerald-400 font-semibold">
                {formatCurrency(cloudPortfolioTotal, true, cloudCurrency)}
              </span>
              <span className="text-slate-400">
                Retire <strong className="text-amber-300">{cloudRetireAge}</strong>
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Current Browser Workspace
            </div>
            <div className="text-sm font-bold text-white">Local Unsaved Plan</div>
            <div className="text-[11px] text-slate-400">
              Modified in this browser
            </div>
            <div className="pt-1 flex items-center gap-3 font-mono text-[11px]">
              <span className="text-emerald-400 font-semibold">
                {formatCurrency(localPortfolioTotal, true, localCurrency)}
              </span>
              <span className="text-slate-400">
                Retire <strong className="text-amber-300">{localRetireAge}</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onKeepLocalOnly}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
          >
            Keep Local for Now
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onSaveLocalAsNew}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            <span>Save Local as New Cloud Profile</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onLoadCloud}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition shadow-md shadow-indigo-950/50 cursor-pointer"
          >
            <CloudDownload className="w-3.5 h-3.5" />
            <span>Load Cloud Profile</span>
          </button>
        </div>
      </div>
    </div>
  );
};
