import React, { useEffect } from 'react';
import { AlertTriangle, ArrowRight, X } from 'lucide-react';
import { SampleProfilePreset } from '../types';
import { getSampleProfileSummary } from '../sampleProfiles';
import { formatCurrency } from '../simulation';

interface SampleProfileConfirmModalProps {
  preset: SampleProfilePreset;
  onConfirm: () => void;
  onCancel: (method?: 'escape' | 'backdrop' | 'close_button' | 'cancel_button') => void;
}

export const SampleProfileConfirmModal: React.FC<
  SampleProfileConfirmModalProps
> = ({ preset, onConfirm, onCancel }) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel('escape');
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onCancel]);

  const summary = getSampleProfileSummary(preset);
  const { assumptions } = preset.data;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      onClick={() => onCancel('backdrop')}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sample-profile-confirm-title"
    >
      <div
        className="relative w-full max-w-xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h2
                id="sample-profile-confirm-title"
                className="text-base sm:text-lg font-bold text-white"
              >
                Load Sample Profile &amp; Clear Existing Values?
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Confirm before replacing your current plan data.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onCancel('close_button')}
            aria-label="Close confirmation dialog"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Warning notice */}
        <div className="p-3.5 rounded-xl bg-amber-950/50 border border-amber-500/40 text-xs text-amber-200 leading-relaxed">
          Selecting <strong className="text-white">{preset.title}</strong> will{' '}
          <strong className="text-white">
            drop your current assumptions, expenses, assets, and income values
          </strong>{' '}
          and load this estimated starting profile instead. You can freely edit
          every value once it is loaded.
        </div>

        {/* Selected preset preview */}
        <div className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={`${import.meta.env.BASE_URL}${preset.image}`}
                alt={preset.imageAlt}
                className="w-20 h-12 rounded-lg object-cover border border-slate-700 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-bold text-white truncate">
                  {preset.title}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {preset.subtitle}
                </div>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[11px] font-semibold shrink-0">
              {preset.householdTag}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Starting Portfolio
              </div>
              <div className="font-mono font-bold text-emerald-400 mt-0.5">
                {formatCurrency(summary.totalAssets, false, assumptions.currency)}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Annual Income
              </div>
              <div className="font-mono font-bold text-sky-400 mt-0.5">
                {formatCurrency(summary.annualGrossIncome, false, assumptions.currency)}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Target Retire Age
              </div>
              <div className="font-mono font-bold text-amber-300 mt-0.5">
                Age {assumptions.retirementAge}
              </div>
            </div>
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">
              Included Spending Profiles
            </div>
            <div className="grid grid-cols-3 gap-2">
              {summary.spendingTiers.map((tier) => (
                <div
                  key={tier.id}
                  className="p-2 rounded-lg bg-slate-900 border border-slate-800"
                  style={{ borderTopWidth: '2px', borderTopColor: tier.color }}
                >
                  <div className="text-[11px] font-semibold text-slate-200">
                    {tier.name}
                  </div>
                  <div className="text-xs font-mono text-slate-300 mt-0.5">
                    {formatCurrency(tier.monthly, false, assumptions.currency)}/mo
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => onCancel('cancel_button')}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer"
          >
            Cancel &amp; Keep Current Values
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition shadow-md shadow-indigo-950/50 cursor-pointer"
          >
            <span>Clear &amp; Load Profile</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
