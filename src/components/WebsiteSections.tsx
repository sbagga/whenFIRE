import React, { useState, useEffect } from 'react';
import {
  Flame,
  Sparkles,
  Share2,
  CheckCircle2,
  ShieldCheck,
  Heart,
  ExternalLink,
  Camera,
  ListChecks,
  X,
  BarChart2,
  Sliders,
  Wallet,
  ArrowRight,
} from 'lucide-react';
import { ProfileSimulationResult, PlanAssumptions } from '../types';
import { formatCurrency } from '../simulation';
import { SOCIAL_PROFILES } from './ViralShareModal';

export type SimulatorSection = 'dashboard' | 'expenses' | 'assets-income';

interface SharedPayload {
  ca: number;
  ra: number;
  swr: number;
  p: Array<{ n: string; fa: number | null; pct: number }>;
}

interface HeroBannerProps {
  results: ProfileSimulationResult[];
  assumptions: PlanAssumptions;
  profileCount: number;
  totalCurrentAssets: number;
  totalCurrentNetIncome: number;
  onOpenShareModal: () => void;
  onNavigateSection: (section: SimulatorSection) => void;
}

export const WhenFireHeroBanner: React.FC<HeroBannerProps> = ({
  results,
  assumptions,
  profileCount,
  totalCurrentAssets,
  totalCurrentNetIncome,
  onOpenShareModal,
  onNavigateSection,
}) => {
  const [sharedFriendData, setSharedFriendData] =
    useState<SharedPayload | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const rawShare = params.get('share');
      if (rawShare) {
        const decoded = JSON.parse(decodeURIComponent(atob(rawShare)));
        if (decoded && Array.isArray(decoded.p)) {
          setSharedFriendData(decoded);
        }
      }
    } catch {
      // Ignore malformed share param
    }
  }, []);

  return (
    <section className="relative overflow-hidden border-b border-slate-800/80 bg-gradient-to-b from-indigo-950/35 via-slate-950 to-slate-950 px-4 sm:px-6 lg:px-8 py-8">
      <div className="max-w-[1760px] mx-auto space-y-8">
        {/* Incoming Viral Friend-Share Comparison Banner */}
        {sharedFriendData && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-950/80 via-slate-900 to-indigo-950/80 border border-amber-400/50 flex flex-wrap items-center justify-between gap-4 shadow-lg">
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-orange-400" />
                Shared whenFIRE.fyi Scorecard (Age {sharedFriendData.ca} • Target Retire {sharedFriendData.ra} • {sharedFriendData.swr}% SWR)
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-200">
                {sharedFriendData.p.map((prof, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-700 font-mono"
                  >
                    <strong>{prof.n}:</strong>{' '}
                    {prof.fa !== null ? `FIRE @ Age ${prof.fa}` : `${prof.pct}% funded`}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onOpenShareModal}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition cursor-pointer"
              >
                Share Yours Back 🔥
              </button>
              <button
                onClick={() => setSharedFriendData(null)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Column: Headline, Live Milestones & Viral CTA */}
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                100% Free Forever :) • 0 Ads • Private in Browser
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-medium">
                Multi-Profile Lean, Mod &amp; FatFIRE Engine
              </span>
            </div>

            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">
              When can you <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-orange-400 to-rose-400">actually FIRE</span> across every lifestyle tier?
            </h2>

            <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
              Tweak 50+ granular expenses, model W2/RSU/Rental income &amp; one-time life events (like kids' college in today's dollars), and watch how sequential withdrawals happen across your asset buckets through Age {assumptions.lifeExpectancy}.
            </p>

            {/* Live Personalized Milestone Pills */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              {results.slice(0, 3).map((res) => (
                <div
                  key={res.profile.id}
                  className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between"
                  style={{ borderLeftWidth: '4px', borderLeftColor: res.profile.color }}
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-300">
                      {res.profile.name}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {formatCurrency(res.monthlyExpenseToday)}/mo
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className="text-sm font-extrabold font-mono"
                      style={{ color: res.profile.color }}
                    >
                      {res.fireAgeReached !== null
                        ? `Age ${res.fireAgeReached}`
                        : 'Building'}
                    </div>
                    <div className="text-[10px] text-slate-500">FIRE Age</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={() => onNavigateSection('dashboard')}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold shadow-lg shadow-indigo-950/60 transition cursor-pointer"
              >
                <span>Open Interactive Simulator</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={onOpenShareModal}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 via-rose-500 to-pink-600 hover:opacity-95 text-white text-sm font-bold shadow-lg shadow-rose-950/60 transition cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                Share My FIRE Scorecard
              </button>
            </div>
          </div>

          {/* Right Column: Generated SVG Artwork Preview */}
          <div className="lg:col-span-5">
            <div
              data-keep-dark="true"
              className="relative rounded-2xl overflow-hidden border border-slate-800 shadow-2xl bg-slate-950 group"
            >
              <img
                src={`${import.meta.env.BASE_URL}og-whenfire.svg`}
                alt="whenFIRE.fyi Multi-Profile Trajectory Preview"
                className="w-full h-auto object-cover"
              />
              <div className="absolute bottom-3 right-3">
                <button
                  onClick={onOpenShareModal}
                  className="px-3 py-1.5 rounded-lg bg-slate-950/90 hover:bg-indigo-600 text-white text-[11px] font-semibold border border-slate-700 transition flex items-center gap-1.5 cursor-pointer shadow-lg"
                >
                  <Share2 className="w-3.5 h-3.5 text-orange-400" />
                  Generate Custom Card
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Dedicated 3-Part Simulator Entry Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
          <button
            type="button"
            onClick={() => onNavigateSection('dashboard')}
            className="group text-left p-5 rounded-2xl bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/60 transition flex items-start justify-between gap-4 cursor-pointer"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-indigo-400 text-xs font-bold uppercase tracking-wider">
                <BarChart2 className="w-4 h-4" />
                Part 1
              </div>
              <div className="text-base font-bold text-white">
                Comparison Graphs &amp; Source Drawdown
              </div>
              <p className="text-xs text-slate-400">
                Compare portfolio trajectories, FIRE ages, and sequential bucket withdrawals side by side.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-400 group-hover:translate-x-0.5 transition shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('expenses')}
            className="group text-left p-5 rounded-2xl bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/60 transition flex items-start justify-between gap-4 cursor-pointer"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
                <Sliders className="w-4 h-4" />
                Part 2
              </div>
              <div className="text-base font-bold text-white">
                Expenses &amp; Expenditure Profiles ({profileCount})
              </div>
              <p className="text-xs text-slate-400">
                Customize recurring budgets, age-bounded expenses, and one-time milestones across tiers.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 group-hover:translate-x-0.5 transition shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('assets-income')}
            className="group text-left p-5 rounded-2xl bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/60 transition flex items-start justify-between gap-4 cursor-pointer"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sky-400 text-xs font-bold uppercase tracking-wider">
                <Wallet className="w-4 h-4" />
                Part 3
              </div>
              <div className="text-base font-bold text-white">
                Assets ({formatCurrency(totalCurrentAssets, true)}) &amp; Income ({formatCurrency(totalCurrentNetIncome, true)}/yr)
              </div>
              <p className="text-xs text-slate-400">
                Configure account balances, expected returns, withdrawal priority order, and income streams.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-sky-400 group-hover:translate-x-0.5 transition shrink-0 mt-1" />
          </button>
        </div>
      </div>
    </section>
  );
};

interface WebsiteBottomSectionsProps {
  onOpenShareModal: () => void;
  onJumpToTop: () => void;
}

export const WebsiteBottomSections: React.FC<WebsiteBottomSectionsProps> = ({
  onOpenShareModal,
  onJumpToTop,
}) => {
  const [showTodosModal, setShowTodosModal] = useState<boolean>(false);

  const launchTodos = [
    {
      category: '1. Domain & Hosting Registration',
      items: [
        'Register whenfire.fyi domain via Cloudflare Registrar, Porkbun, or Namecheap',
        'Deploy production build (npm run build -> dist) to Vercel or Cloudflare Pages',
        'Bind custom domain whenfire.fyi with automatic SSL and SPA routing for ?share= links',
      ],
    },
    {
      category: '2. Social Media Handle Registration (Make Share Links Alive)',
      items: [
        'Twitter / X: Register @whenFIREfyi at https://x.com/signup and upload public/logo-whenfire.svg',
        'Instagram: Register @whenfire.fyi at https://www.instagram.com/ and add bio link to https://whenfire.fyi',
        'Facebook: Create public page at https://www.facebook.com/pages/create with vanity URL /whenFIREfyi',
        'Reddit: Register u/whenFIREfyi to share interactive scorecards on r/fatFIRE & r/financialindependence',
        'LinkedIn: Create company page https://www.linkedin.com/company/whenfire-fyi',
      ],
    },
    {
      category: '3. OpenGraph & Viral Link Previews',
      items: [
        'Export public/og-whenfire.svg to 1200x630 PNG (public/og-whenfire.png) for Twitterbot & Facebook crawler',
        'Verify preview card on Facebook Sharing Debugger, X Card Validator & LinkedIn Post Inspector',
        'Enable Plausible or Cloudflare Web Analytics to track viral share clicks & incoming ?share= referrals',
      ],
    },
  ];

  return (
    <div className="border-t border-slate-800/90 bg-slate-950">
      {/* PRICING SECTION — FREE FOREVER :) */}
      <section
        id="pricing"
        className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 py-12"
      >
        <div className="rounded-3xl bg-gradient-to-br from-indigo-950/60 via-slate-900 to-emerald-950/50 border-2 border-emerald-500/40 p-8 sm:p-10 shadow-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
                <Heart className="w-3.5 h-3.5 text-emerald-400" />
                Transparent Pricing
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-white">
                It Is Free Forever : )
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                No paywalls, no "pro tier" locks, no account sign-ups required, and your financial data never leaves your device. Save your scenarios to local `.json` files anytime and share your FIRE milestones with the community.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs text-slate-200">
                {[
                  'Unlimited Expenditure Profiles (Frugal, Mod, Ultra & Custom)',
                  'Full 56+ Line-Item Expense Customizer + Start/End Ages',
                  'One-Time Lump-Sum Milestones in Today’s Dollars',
                  'Sequential Tax-Aware Asset Bucket Withdrawal Simulator',
                  'Full JSON Export / Import & Local Browser Persistence',
                  'High-Res Viral Scorecards for X, Instagram, FB & Reddit',
                ].map((feat) => (
                  <div key={feat} className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-slate-950/90 border border-emerald-500/50 p-6 text-center space-y-4 shadow-xl">
                <div className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                  Community Edition • All Features Unlocked
                </div>
                <div className="flex items-baseline justify-center gap-2">
                  <span className="text-5xl font-extrabold text-white font-mono">
                    $0
                  </span>
                  <span className="text-sm text-slate-400">
                    / forever : )
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  100% client-side privacy • Zero credit card required
                </p>
                <div className="flex flex-col gap-2.5 pt-2">
                  <button
                    onClick={onJumpToTop}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition cursor-pointer shadow-lg shadow-emerald-950/60"
                  >
                    Launch Interactive Planner →
                  </button>
                  <button
                    onClick={onOpenShareModal}
                    className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-xs transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-orange-400" />
                    If you love it, share whenFIRE.fyi with a friend!
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* WEBSITE FOOTER WITH SOCIAL CHANNELS & TODOS.MD CHECKLIST */}
      <footer className="border-t border-slate-900 bg-slate-950 px-4 sm:px-6 lg:px-8 py-10">
        <div className="max-w-[1760px] mx-auto flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}logo-whenfire.svg`}
              alt="whenFIRE.fyi"
              className="w-9 h-9 rounded-xl"
            />
            <div>
              <div className="text-base font-extrabold text-white">
                whenFIRE<span className="text-orange-400">.fyi</span>
              </div>
              <div className="text-xs text-slate-500">
                Free Forever Multi-Profile FIRE &amp; FatFIRE Retirement Estimator
              </div>
            </div>
          </div>

          {/* Official Social & Share Links */}
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={SOCIAL_PROFILES.twitterProfileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 hover:text-white flex items-center gap-1.5 transition"
            >
              <span>𝕏 / Twitter (@whenFIREfyi)</span>
              <ExternalLink className="w-3 h-3 text-slate-500" />
            </a>

            <a
              href={SOCIAL_PROFILES.facebookPageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 hover:text-white flex items-center gap-1.5 transition"
            >
              <span>Facebook</span>
              <ExternalLink className="w-3 h-3 text-slate-500" />
            </a>

            <a
              href={SOCIAL_PROFILES.instagramProfileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 hover:text-white flex items-center gap-1.5 transition"
            >
              <Camera className="w-3.5 h-3.5 text-pink-400" />
              <span>Instagram (@whenfire.fyi)</span>
            </a>

            <a
              href={SOCIAL_PROFILES.redditUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 hover:text-white flex items-center gap-1.5 transition"
            >
              <span>Reddit r/fatFIRE</span>
              <ExternalLink className="w-3 h-3 text-slate-500" />
            </a>

            <button
              type="button"
              onClick={onOpenShareModal}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white flex items-center gap-1.5 transition cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share My Scorecard
            </button>

            <button
              type="button"
              onClick={() => setShowTodosModal(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-xs font-medium text-amber-300 flex items-center gap-1.5 transition cursor-pointer"
            >
              <ListChecks className="w-3.5 h-3.5" />
              Launch Checklist (todos.md)
            </button>
          </div>
        </div>
      </footer>

      {/* Modal to view todos.md right inside the web app */}
      {showTodosModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4"
          onClick={() => setShowTodosModal(false)}
        >
          <div
            className="relative w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <ListChecks className="w-5 h-5 text-amber-400" />
                  whenFIRE.fyi — Active Registration &amp; Viral Launch Checklist (todos.md)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Also saved to <code className="text-amber-300">todos.md</code> in your project root.
                </p>
              </div>
              <button
                onClick={() => setShowTodosModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {launchTodos.map((group) => (
                <div
                  key={group.category}
                  className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2.5"
                >
                  <div className="text-xs font-bold uppercase tracking-wider text-indigo-400">
                    {group.category}
                  </div>
                  <ul className="space-y-2 text-xs text-slate-300">
                    {group.items.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
