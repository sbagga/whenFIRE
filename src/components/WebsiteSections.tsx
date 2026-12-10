import React from 'react';
import {
  ArrowRight,
  Briefcase,
  TrendingUp,
  Users,
  Home,
  Sprout,
  Check,
  Cloud,
} from 'lucide-react';
import { SampleProfilePreset } from '../types';
import {
  SAMPLE_PROFILES,
  getSampleProfileSummary,
} from '../sampleProfiles';
import { formatCurrency } from '../simulation';
import { useAuth } from '../AuthContext';
import { GoogleGIcon } from './CloudAccountMenu';

export type SimulatorSection = 'assets-income' | 'expenses' | 'dashboard';

interface LandingPageProps {
  activePresetId: string | null;
  isPlanModified: boolean;
  savedCloudProfileCount: number;
  onRequestGoogleSignIn: (source: string) => void;
  onOpenCloudMenu: () => void;
  onSelectSampleProfile: (
    preset: SampleProfilePreset,
    source: 'landing_tile' | 'header_menu' | 'reset_button'
  ) => void;
  onOpenSimulator: (section: SimulatorSection, source?: string) => void;
}

const PRESET_ICONS: Record<string, React.ReactNode> = {
  'single-early-career': <Sprout className="w-3.5 h-3.5 text-emerald-400" />,
  'single-mid-career': <Briefcase className="w-3.5 h-3.5 text-sky-400" />,
  'married-dink-faang': <TrendingUp className="w-3.5 h-3.5 text-indigo-400" />,
  'married-dual-2kids': <Users className="w-3.5 h-3.5 text-amber-400" />,
  'married-single-2kids-frugal': <Home className="w-3.5 h-3.5 text-teal-400" />,
};

export const WhenFireLandingPage: React.FC<LandingPageProps> = ({
  activePresetId,
  isPlanModified,
  savedCloudProfileCount,
  onRequestGoogleSignIn,
  onOpenCloudMenu,
  onSelectSampleProfile,
  onOpenSimulator,
}) => {
  const { user, signingIn } = useAuth();

  return (
    <div className="flex-1 flex flex-col bg-slate-950">
      {/* Clean Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/80 bg-gradient-to-b from-indigo-950/30 via-slate-950 to-slate-950 px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="max-w-4xl mx-auto text-center space-y-5">
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
            Retire Informed is{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-orange-400 to-rose-400">
              Retired Better
            </span>
          </h2>

          <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl mx-auto">
            Plan your retirement and major financial events easily — without the
            stress. Map out income, savings, recurring budgets, and life
            milestones in one clear view so every decision feels calm and
            grounded.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onOpenSimulator('assets-income', 'landing_hero_cta')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold shadow-lg shadow-indigo-950/50 transition cursor-pointer"
            >
              <span>Open Simulator</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {user ? (
              <button
                type="button"
                onClick={onOpenCloudMenu}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 text-sm font-semibold transition cursor-pointer"
              >
                <Cloud className="w-4 h-4 text-emerald-400" />
                <span>
                  {user.displayName?.split(' ')[0] || 'Account'} ·{' '}
                  {savedCloudProfileCount === 1
                    ? '1 saved profile'
                    : `${savedCloudProfileCount} saved profiles`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => onRequestGoogleSignIn('landing_hero')}
                className="inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 text-sm font-semibold transition cursor-pointer disabled:opacity-60"
              >
                <GoogleGIcon className="w-4 h-4 shrink-0" />
                <span>
                  {signingIn ? 'Signing in...' : 'Sign in with Google to Save'}
                </span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Sample Profiles Bootstrap Grid */}
      <section className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-7">
        <div className="max-w-2xl space-y-1.5">
          <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Bootstrap with a Sample Profile
          </h3>
          <p className="text-sm text-slate-400 leading-relaxed">
            Pick the closest starting point below to load estimated savings,
            income, expenses, and Frugal, Moderate, and FatFIRE spending
            profiles. You can customize every number afterward.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {SAMPLE_PROFILES.map((preset) => {
            const summary = getSampleProfileSummary(preset);
            const isActive = activePresetId === preset.id;
            const { assumptions } = preset.data;

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectSampleProfile(preset, 'landing_tile')}
                className={`group text-left rounded-2xl border overflow-hidden transition flex flex-col justify-between cursor-pointer shadow-lg ${
                  isActive
                    ? 'bg-slate-900 border-indigo-500/70 ring-1 ring-indigo-500/40'
                    : 'bg-slate-900/80 hover:bg-slate-900 border-slate-800 hover:border-indigo-500/60'
                }`}
              >
                {/* Illustrated Visual Header */}
                <div>
                  <div
                    data-keep-dark="true"
                    className="relative aspect-[16/9] w-full overflow-hidden bg-slate-950 border-b border-slate-800/80"
                  >
                    <img
                      src={`${import.meta.env.BASE_URL}${preset.image}`}
                      alt={preset.imageAlt}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/10 to-transparent pointer-events-none" />

                    {/* Top-left category badge */}
                    <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/80 backdrop-blur-sm border border-white/10 text-[11px] font-semibold text-white">
                      {PRESET_ICONS[preset.id]}
                      <span>{preset.badge}</span>
                    </div>

                    {/* Top-right status / household pill */}
                    <div className="absolute top-3 right-3 flex items-center gap-1.5">
                      {isActive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/90 backdrop-blur-sm border border-emerald-400/40 text-emerald-300 text-[10px] font-semibold">
                          <Check className="w-3 h-3" />
                          {isPlanModified ? 'Customized' : 'Loaded'}
                        </span>
                      )}
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-950/80 backdrop-blur-sm border border-white/10 text-[11px] text-slate-200 font-medium">
                        {preset.householdTag}
                      </span>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-5 space-y-4">
                    {/* Title & Subtitle */}
                    <div>
                      <h4 className="text-base font-bold text-white group-hover:text-indigo-200 transition">
                        {preset.title}
                      </h4>
                      <p className="text-xs text-slate-400 mt-1">
                        {preset.subtitle}
                      </p>
                    </div>

                    {/* Quick Financial Snapshot */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="p-2.5 rounded-xl bg-slate-950/85 border border-slate-800/90">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">
                          Est. Portfolio
                        </div>
                        <div className="text-sm font-bold font-mono text-emerald-400 mt-0.5">
                          {formatCurrency(summary.totalAssets)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950/85 border border-slate-800/90">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">
                          Annual Income
                        </div>
                        <div className="text-sm font-bold font-mono text-sky-400 mt-0.5">
                          {formatCurrency(summary.annualGrossIncome)}
                        </div>
                      </div>
                    </div>

                    {/* Highlights */}
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {preset.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-1.5 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>; optional Google Sign-In saves profiles privately to
            your account

                {/* Footer: Target Retire & Action */}
                <div className="px-5 py-3.5 border-t border-slate-800/80 flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-400 font-normal">
                    Target Retire: Age {assumptions.retirementAge}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-indigo-400 group-hover:text-indigo-300 transition">
                    Load Sample Profile
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-950 px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src={`${import.meta.env.BASE_URL}logo-whenfire.svg`}
              alt="whenFIRE.fyi"
              className="w-7 h-7 rounded-lg"
            />
            <div className="text-sm font-extrabold text-white">
              whenFIRE<span className="text-orange-400">.fyi</span>
            </div>
          </div>
          <p className="text-xs text-slate-400">
            Retire Informed is Retired Better — all calculations run locally in
            your browser.
          </p>
        </div>
      </footer>
    </div>
  );
};
