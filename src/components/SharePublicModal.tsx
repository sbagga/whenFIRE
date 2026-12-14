import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import {
  COUNTRY_SUGGESTIONS,
  CURRENCY_OPTIONS,
  CurrencyCode,
  formatLocationLabel,
  getCurrencyMeta,
} from '../currency';
import {
  SavedCloudProfile,
  buildPublicShareUrl,
} from '../services/cloudProfiles';
import { PlanAssumptions } from '../types';
import { GoogleGIcon } from './CloudAccountMenu';

interface SharePublicModalProps {
  activeCloudProfile: SavedCloudProfile | null;
  profileName: string;
  assumptions: PlanAssumptions;
  busy: boolean;
  error: string | null;
  onDismissError: () => void;
  onChangeProfileName: (name: string) => void;
  onUpdateAssumptions: (next: PlanAssumptions) => void;
  onPublish: (publicTitle: string) => Promise<void>;
  onUnpublish: () => Promise<void>;
  onRequestGoogleSignIn: (source: string) => void;
  onClose: () => void;
}

export const SharePublicModal: React.FC<SharePublicModalProps> = ({
  activeCloudProfile,
  profileName,
  assumptions,
  busy,
  error,
  onDismissError,
  onChangeProfileName,
  onUpdateAssumptions,
  onPublish,
  onUnpublish,
  onRequestGoogleSignIn,
  onClose,
}) => {
  const { user, signingIn } = useAuth();
  const [publicTitle, setPublicTitle] = useState<string>(
    profileName || 'My Retirement Plan'
  );
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    setPublicTitle(profileName || 'My Retirement Plan');
  }, [profileName]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [busy, onClose]);

  const isPublic = Boolean(
    activeCloudProfile?.isPublic && activeCloudProfile.publicShareId
  );
  const shareUrl = activeCloudProfile?.publicShareId
    ? buildPublicShareUrl(activeCloudProfile.publicShareId)
    : '';
  const currencyMeta = getCurrencyMeta(assumptions.currency);
  const locationLabel = formatLocationLabel(
    assumptions.country,
    assumptions.city
  );

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback for older browsers
      const input = document.createElement('input');
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      onClick={() => {
        if (!busy) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-public-modal-title"
    >
      <div
        className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="share-public-modal-title"
                  className="text-base sm:text-lg font-bold text-white"
                >
                  Save &amp; Share Profile Publicly
                </h2>
                {isPublic && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-500/40 text-emerald-300 text-[10px] font-semibold">
                    <Globe className="w-3 h-3" />
                    Public
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Let others explore this retirement plan in the community gallery
                or via a direct link.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Strict No-PII Privacy Notice */}
        <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/35 space-y-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-emerald-300">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>No Personal Information Is Surfaced</span>
          </div>
          <ul className="space-y-1 text-[11px] text-slate-300 leading-relaxed list-disc list-inside">
            <li>
              <strong className="text-white">Never shared publicly:</strong>{' '}
              Your Google name, email address, profile photo, and account ID are
              never stored in or displayed on public profiles.
            </li>
            <li>
              <strong className="text-white">Visible to others:</strong> The
              anonymous title below, Currency ({currencyMeta.code}), optional
              Country &amp; City, and your plan&apos;s financial numbers &amp;
              categories.
            </li>
            <li>
              <strong className="text-white">Privacy tip:</strong> Avoid
              entering your real name, employer, or bank account details in the
              title or line-item names. You can make this private again anytime.
            </li>
          </ul>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-start justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={onDismissError}
              aria-label="Dismiss error"
              className="text-rose-300 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Editable Public Metadata (synced with Plan) */}
        <div className="space-y-3.5">
          <div>
            <label
              htmlFor="share-public-title"
              className="block text-[11px] font-semibold text-slate-300 mb-1"
            >
              Anonymous Public Title
            </label>
            <input
              id="share-public-title"
              type="text"
              maxLength={100}
              value={publicTitle}
              onChange={(e) => {
                setPublicTitle(e.target.value);
                onChangeProfileName(e.target.value);
              }}
              placeholder="e.g., Bengaluru Tech Couple — Early FIRE"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="share-currency"
                className="block text-[11px] font-semibold text-slate-300 mb-1"
              >
                Currency
              </label>
              <select
                id="share-currency"
                value={assumptions.currency}
                onChange={(e) =>
                  onUpdateAssumptions({
                    ...assumptions,
                    currency: e.target.value as CurrencyCode,
                  })
                }
                className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-indigo-500 focus:outline-none"
              >
                {CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.code} ({opt.symbol}) — {opt.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="share-country"
                className="block text-[11px] font-semibold text-slate-300 mb-1"
              >
                Country <span className="text-slate-500 font-normal">(optional)</span>
              </label>
              <input
                id="share-country"
                type="text"
                list="whenfire-country-suggestions"
                maxLength={80}
                value={assumptions.country}
                onChange={(e) =>
                  onUpdateAssumptions({
                    ...assumptions,
                    country: e.target.value,
                  })
                }
                placeholder="e.g., India, United States"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="share-city"
                className="block text-[11px] font-semibold text-slate-300 mb-1"
              >
                City <span className="text-slate-500 font-normal">(optional)</span>
              </label>
              <input
                id="share-city"
                type="text"
                maxLength={80}
                value={assumptions.city}
                onChange={(e) =>
                  onUpdateAssumptions({
                    ...assumptions,
                    city: e.target.value,
                  })
                }
                placeholder="e.g., Bengaluru, Seattle"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <datalist id="whenfire-country-suggestions">
            {COUNTRY_SUGGESTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>

          {/* Compact Public Preview Pill */}
          <div className="p-3 rounded-xl bg-slate-950/85 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
            <div className="flex items-center gap-2 min-w-0">
              <EyeOff className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">
                Posted anonymously as{' '}
                <strong className="text-white">
                  {publicTitle.trim() || 'My Retirement Plan'}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 text-[10px]">
              <span className="px-2 py-0.5 rounded-full bg-indigo-950/90 border border-indigo-500/40 text-indigo-300 font-semibold">
                {currencyMeta.code} ({currencyMeta.symbol})
              </span>
              {locationLabel && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-200">
                  <MapPin className="w-2.5 h-2.5 text-sky-400" />
                  {locationLabel}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Shareable Link Box (when already public) */}
        {isPublic && shareUrl && (
          <div className="p-3.5 rounded-xl bg-slate-950 border border-emerald-500/40 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-emerald-300">
                Public Share Link (Read-Only Anonymous Snapshot)
              </span>
              <span className="text-[10px] text-slate-400">
                Also listed in Community Profiles
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-mono text-slate-200 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        {!user ? (
          <div className="pt-2 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-[11px] text-slate-400">
              Sign in so only you can update or unpublish this profile later
              (your identity stays completely hidden).
            </p>
            <button
              type="button"
              disabled={signingIn}
              onClick={() => onRequestGoogleSignIn('share_modal')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer shrink-0 disabled:opacity-60"
            >
              {signingIn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <GoogleGIcon className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>Sign in with Google</span>
            </button>
          </div>
        ) : (
          <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
            {isPublic ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onUnpublish()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-500/50 text-slate-300 hover:text-rose-200 text-xs font-medium transition cursor-pointer disabled:opacity-60"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Make Private (Unpublish)</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition cursor-pointer"
              >
                Cancel
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void onPublish(publicTitle)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold transition shadow-md shadow-emerald-950/50 cursor-pointer"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Globe className="w-3.5 h-3.5" />
              )}
              <span>
                {busy
                  ? 'Publishing...'
                  : isPublic
                  ? 'Save & Update Public Snapshot'
                  : 'Save & Share Publicly'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
