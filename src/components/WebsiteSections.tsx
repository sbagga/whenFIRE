import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  TrendingUp,
  Users,
  Home,
  Sprout,
  Check,
  Cloud,
  Globe,
  MapPin,
  ShieldCheck,
  Copy,
  RefreshCw,
  Loader2,
  Search,
  Pencil,
  Trash2,
} from 'lucide-react';
import { SampleProfilePreset } from '../types';
import {
  SAMPLE_PROFILES,
  getPlanSummary,
  getSampleProfileSummary,
} from '../sampleProfiles';
import { formatCurrency } from '../simulation';
import {
  CURRENCY_OPTIONS,
  formatLocationLabel,
  getCurrencyMeta,
} from '../currency';
import {
  PublicSharedProfile,
  buildPublicShareUrl,
} from '../services/cloudProfiles';
import { useAuth } from '../AuthContext';
import { GoogleGIcon } from './CloudAccountMenu';

export type SimulatorSection = 'assets-income' | 'expenses' | 'dashboard';

interface LandingPageProps {
  activePresetId: string | null;
  activePublicProfileId: string | null;
  isPlanModified: boolean;
  savedCloudProfileCount: number;
  publicProfiles: PublicSharedProfile[];
  publicProfilesLoading: boolean;
  adminBusy?: boolean;
  onRefreshPublicProfiles: () => Promise<void>;
  onSelectPublicProfile: (
    profile: PublicSharedProfile,
    source?: string,
    initialTab?: SimulatorSection
  ) => void;
  onAdminDeletePublicProfile?: (profile: PublicSharedProfile) => Promise<void>;
  onOpenShareModal: () => void;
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
  activePublicProfileId,
  isPlanModified,
  savedCloudProfileCount,
  publicProfiles,
  publicProfilesLoading,
  adminBusy = false,
  onRefreshPublicProfiles,
  onSelectPublicProfile,
  onAdminDeletePublicProfile,
  onOpenShareModal,
  onRequestGoogleSignIn,
  onOpenCloudMenu,
  onSelectSampleProfile,
  onOpenSimulator,
}) => {
  const { user, isAdmin, signingIn } = useAuth();
  const [communitySearch, setCommunitySearch] = useState<string>('');
  const [communityCurrencyFilter, setCommunityCurrencyFilter] =
    useState<string>('ALL');
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);
  const [confirmRemovePublicId, setConfirmRemovePublicId] = useState<string | null>(
    null
  );

  const availableCommunityCurrencies = useMemo(() => {
    const codes = new Set<string>();
    publicProfiles.forEach((p) => {
      if (p.planData.assumptions.currency) {
        codes.add(p.planData.assumptions.currency);
      }
    });
    return Array.from(codes);
  }, [publicProfiles]);

  const filteredPublicProfiles = useMemo(() => {
    const q = communitySearch.trim().toLowerCase();
    return publicProfiles.filter((profile) => {
      const { currency, country, city } = profile.planData.assumptions;
      if (
        communityCurrencyFilter !== 'ALL' &&
        currency !== communityCurrencyFilter
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = `${profile.title} ${country || ''} ${city || ''} ${currency}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [publicProfiles, communitySearch, communityCurrencyFilter]);

  const handleCopyShareLink = async (
    e: React.MouseEvent,
    shareId: string
  ) => {
    e.stopPropagation();
    const url = buildPublicShareUrl(shareId);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopiedShareId(shareId);
    setTimeout(() => {
      setCopiedShareId((prev) => (prev === shareId ? null : prev));
    }, 2200);
  };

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
                          {formatCurrency(summary.totalAssets, false, assumptions.currency)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950/85 border border-slate-800/90">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">
                          Annual Income
                        </div>
                        <div className="text-sm font-bold font-mono text-sky-400 mt-0.5">
                          {formatCurrency(summary.annualGrossIncome, false, assumptions.currency)}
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
                </div>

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

      {/* Community Shared Public Profiles Section */}
      <section className="border-t border-slate-800/80 bg-slate-950/60">
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-950/70 border border-emerald-500/35 text-emerald-300 text-[11px] font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>100% Anonymous — No Personal Information Surfaced</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
                <Globe className="w-5 h-5 text-emerald-400" />
                <span>Community Shared Profiles</span>
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Explore real-world retirement plans shared anonymously by other
                planners across currencies and cities. No names, emails, photos,
                or account IDs are ever published.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={publicProfilesLoading}
                onClick={() => void onRefreshPublicProfiles()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${publicProfilesLoading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={onOpenShareModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Share Your Plan Anonymously</span>
              </button>
            </div>
          </div>

          {publicProfiles.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={communitySearch}
                  onChange={(e) => setCommunitySearch(e.target.value)}
                  placeholder="Filter by title, country, or city..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {availableCommunityCurrencies.length > 1 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setCommunityCurrencyFilter('ALL')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                      communityCurrencyFilter === 'ALL'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    All Currencies
                  </button>
                  {availableCommunityCurrencies.map((code) => {
                    const meta = getCurrencyMeta(code);
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setCommunityCurrencyFilter(code)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                          communityCurrencyFilter === code
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {meta.code} ({meta.symbol})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {publicProfilesLoading && publicProfiles.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-900/70 border border-slate-800 text-center text-sm text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
              <span>Loading community shared profiles...</span>
            </div>
          ) : publicProfiles.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-900/60 border border-dashed border-slate-800 text-center space-y-3">
              <p className="text-sm text-slate-300 font-medium">
                No community profiles have been published yet.
              </p>
              <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
                Pick your currency ({CURRENCY_OPTIONS.slice(0, 5).map((c) => c.code).join(', ')}, etc.),
                optionally add your country &amp; city, and share your plan
                anonymously so others can benchmark their FIRE journey without
                exposing any personal details.
              </p>
            </div>
          ) : filteredPublicProfiles.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 text-center text-xs text-slate-400">
              No community profiles match &ldquo;{communitySearch}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredPublicProfiles.map((profile) => {
                const summary = getPlanSummary(profile.planData);
                const { assumptions } = profile.planData;
                const currencyMeta = getCurrencyMeta(assumptions.currency);
                const location = formatLocationLabel(
                  assumptions.country,
                  assumptions.city
                );
                const isLoaded = activePublicProfileId === profile.id;

                return (
                  <div
                    key={profile.id}
                    onClick={() => onSelectPublicProfile(profile, 'landing_community')}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectPublicProfile(profile, 'landing_community');
                      }
                    }}
                    className={`group text-left rounded-2xl border p-5 transition flex flex-col justify-between gap-4 cursor-pointer shadow-lg ${
                      isLoaded
                        ? 'bg-slate-900 border-emerald-500/70 ring-1 ring-emerald-500/35'
                        : 'bg-slate-900/80 hover:bg-slate-900 border-slate-800 hover:border-emerald-500/50'
                    }`}
                  >
                    <div className="space-y-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-full bg-indigo-950/90 border border-indigo-500/40 text-indigo-300 text-[10px] font-semibold">
                              {currencyMeta.code} ({currencyMeta.symbol})
                            </span>
                            {location && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950 border border-slate-700 text-slate-300 text-[10px]">
                                <MapPin className="w-2.5 h-2.5 text-sky-400" />
                                <span className="truncate max-w-[150px]">
                                  {location}
                                </span>
                              </span>
                            )}
                            {isLoaded && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/90 border border-emerald-500/40 text-emerald-300 text-[10px] font-semibold">
                                <Check className="w-2.5 h-2.5" />
                                Viewing
                              </span>
                            )}
                          </div>
                          <h4 className="text-base font-bold text-white group-hover:text-emerald-200 transition mt-2 truncate">
                            {profile.title}
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Anonymous • Age {assumptions.currentAge} → Retire Age{' '}
                            {assumptions.retirementAge} ({assumptions.safeWithdrawalRate}% SWR)
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => void handleCopyShareLink(e, profile.id)}
                            title="Copy public share link"
                            className="p-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white transition cursor-pointer shrink-0"
                          >
                            {copiedShareId === profile.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmRemovePublicId(null);
                                  onSelectPublicProfile(
                                    profile,
                                    'admin_card_edit',
                                    'assets-income'
                                  );
                                }}
                                title="Admin: Edit this public profile"
                                className="p-1.5 rounded-lg bg-slate-950 hover:bg-indigo-950 border border-slate-800 hover:border-indigo-500/50 text-slate-400 hover:text-indigo-300 transition cursor-pointer shrink-0"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>

                              {confirmRemovePublicId === profile.id ? (
                                <div
                                  className="flex items-center gap-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    disabled={adminBusy}
                                    onClick={() => {
                                      setConfirmRemovePublicId(null);
                                      void onAdminDeletePublicProfile?.(profile);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-[10px] font-semibold cursor-pointer"
                                  >
                                    Remove
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRemovePublicId(null)}
                                    className="px-1.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmRemovePublicId(profile.id);
                                  }}
                                  title="Admin: Remove this public profile"
                                  className="p-1.5 rounded-lg bg-slate-950 hover:bg-rose-950 border border-slate-800 hover:border-rose-500/50 text-slate-400 hover:text-rose-400 transition cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="p-2.5 rounded-xl bg-slate-950/85 border border-slate-800/90">
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">
                            Portfolio
                          </div>
                          <div className="text-sm font-bold font-mono text-emerald-400 mt-0.5 truncate">
                            {formatCurrency(
                              summary.totalAssets,
                              false,
                              assumptions.currency
                            )}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-950/85 border border-slate-800/90">
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">
                            Annual Income
                          </div>
                          <div className="text-sm font-bold font-mono text-sky-400 mt-0.5 truncate">
                            {formatCurrency(
                              summary.annualGrossIncome,
                              false,
                              assumptions.currency
                            )}
                          </div>
                        </div>
                      </div>

                      {summary.spendingTiers.length > 0 && (
                        <div className="grid grid-cols-3 gap-1.5">
                          {summary.spendingTiers.slice(0, 3).map((tier) => (
                            <div
                              key={tier.id}
                              className="p-2 rounded-lg bg-slate-950/80 border border-slate-800"
                              style={{
                                borderTopWidth: '2px',
                                borderTopColor: tier.color,
                              }}
                            >
                              <div className="text-[10px] font-semibold text-slate-300 truncate">
                                {tier.name}
                              </div>
                              <div className="text-[11px] font-mono text-slate-200 mt-0.5 truncate">
                                {formatCurrency(
                                  tier.monthly,
                                  false,
                                  assumptions.currency
                                )}
                                /mo
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs font-semibold">
                      <span className="text-[11px] text-slate-400 font-normal">
                        {profile.planData.profiles.length} spending tier
                        {profile.planData.profiles.length === 1 ? '' : 's'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-emerald-400 group-hover:text-emerald-300 transition">
                        Explore Plan
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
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
            Retire Informed is Retired Better — calculations run locally in your
            browser; public shares are 100% anonymous with zero personal info surfaced.
          </p>
        </div>
      </footer>
    </div>
  );
};
