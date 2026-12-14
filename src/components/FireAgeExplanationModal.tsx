import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Flame,
  Calculator,
  CheckCircle2,
  TrendingUp,
  Target,
  ChevronUp,
  ChevronDown,
  Crosshair,
} from 'lucide-react';
import {
  ProfileSimulationResult,
  PlanAssumptions,
} from '../types';
import {
  formatCurrencyDecimalValue,
  formatCurrencyValue,
  getCurrencyMeta,
} from '../currency';
import { trackEvent, sanitizeProfileLabel } from '../analytics';

interface FireAgeExplanationModalProps {
  result: ProfileSimulationResult;
  allResults?: ProfileSimulationResult[];
  onSelectProfile?: (profileId: string) => void;
  assumptions: PlanAssumptions;
  initialPortfolio: number;
  onClose: () => void;
}

export const FireAgeExplanationModal: React.FC<FireAgeExplanationModalProps> = ({
  result,
  allResults,
  onSelectProfile,
  assumptions,
  initialPortfolio,
  onClose,
}) => {
  const currency = assumptions.currency;
  const currencyMeta = getCurrencyMeta(currency);
  const currencySymbol = currencyMeta.symbol;
  const formatCurrency = (value: number, compact = false) =>
    formatCurrencyValue(value, compact, currency);
  const formatCurrencyDecimal = (value: number) =>
    formatCurrencyDecimalValue(value, currency);

  const {
    profile,
    monthlyExpenseToday,
    annualExpenseToday,
    fireTargetNumber,
    fireAgeReached,
    timeline,
  } = result;

  const [showAllYears, setShowAllYears] = useState<boolean>(true);
  const [showSummary, setShowSummary] = useState<boolean>(true);
  const milestoneRowRef = useRef<HTMLTableRowElement | null>(null);

  // Close on Escape and prevent background page scrolling while open
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const swr = assumptions.safeWithdrawalRate;
  const swrMultiplier = Number((100 / Math.max(0.1, swr)).toFixed(2));

  // Find the milestone index
  const fireIndex =
    fireAgeReached !== null
      ? timeline.findIndex((pt) => pt.age === fireAgeReached)
      : -1;

  // Find the year where start-of-year portfolio got closest to the FIRE target (% of target)
  const closestPoint = timeline.reduce((best, pt) => {
    const bestRatio =
      best.fireTargetForAge > 0
        ? best.totalPortfolioStart / best.fireTargetForAge
        : 0;
    const ptRatio =
      pt.fireTargetForAge > 0
        ? pt.totalPortfolioStart / pt.fireTargetForAge
        : 0;
    return ptRatio > bestRatio ? pt : best;
  }, timeline[0]);

  const closestPortfolioVal = closestPoint ? closestPoint.totalPortfolioStart : 0;
  const closestPctOfTarget =
    closestPoint && closestPoint.fireTargetForAge > 0
      ? (closestPortfolioVal / closestPoint.fireTargetForAge) * 100
      : 0;
  const closestDollarGap = closestPoint
    ? closestPortfolioVal - closestPoint.fireTargetForAge
    : 0;
  const closestPctGapMissed = Math.max(0, 100 - closestPctOfTarget);
  const closestSpendPctOfPortfolio =
    closestPortfolioVal > 0 && closestPoint
      ? (closestPoint.annualExpense / closestPortfolioVal) * 100
      : 0;

  const displayTimeline = showAllYears
    ? timeline
    : fireIndex >= 0
    ? timeline.slice(0, Math.min(timeline.length, fireIndex + 5))
    : timeline.slice(0, Math.min(timeline.length, 20));

  // Aggregate drivers for the years leading into fireAgeReached (Start-of-Year convention)
  const targetStepIndex =
    fireIndex >= 0
      ? fireIndex
      : closestPoint
      ? timeline.findIndex((pt) => pt.age === closestPoint.age)
      : timeline.length - 1;

  const stepsUpToFire = timeline.slice(0, Math.max(0, targetStepIndex));

  const totalScheduledContrib = stepsUpToFire.reduce(
    (s, pt) => s + pt.scheduledContributions,
    0
  );
  const totalSurplusReinvested = stepsUpToFire.reduce(
    (s, pt) => s + pt.surplusReinvested,
    0
  );
  const totalInvestmentGrowth = stepsUpToFire.reduce(
    (s, pt) => s + pt.investmentGrowth,
    0
  );
  const totalWithdrawals = stepsUpToFire.reduce(
    (s, pt) => s + pt.totalAssetWithdrawalGross,
    0
  );

  const milestonePoint = fireIndex >= 0 ? timeline[fireIndex] : null;
  const reachedAtStartOfFirstYear =
    fireAgeReached === assumptions.currentAge &&
    initialPortfolio >= fireTargetNumber;

  const highlightAge =
    fireAgeReached !== null ? fireAgeReached : closestPoint?.age ?? null;

  const handleJumpToMilestone = () => {
    if (!showAllYears && highlightAge !== null) {
      const isVisible = displayTimeline.some((pt) => pt.age === highlightAge);
      if (!isVisible) {
        setShowAllYears(true);
        setTimeout(() => {
          milestoneRowRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
        }, 50);
        return;
      }
    }
    milestoneRowRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-1.5 sm:p-3"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[1840px] h-[calc(100vh-0.75rem)] sm:h-[calc(100vh-1.5rem)] rounded-xl sm:rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Top Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-950 font-bold shadow-md shrink-0"
              style={{ backgroundColor: profile.color }}
            >
              <Flame className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white leading-tight">
                  How FIRE Age Was Reached — {profile.name}
                </h2>
                {fireAgeReached !== null ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-950 border border-emerald-500/40 text-emerald-300 text-xs font-mono font-semibold">
                    Age {fireAgeReached}
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-950 border border-rose-500/40 text-rose-300 text-xs font-mono font-semibold">
                    Not Reached (Peak: {closestPctOfTarget.toFixed(1)}% at Age {closestPoint?.age})
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                FIRE Target formula, portfolio bridge & year-by-year progression ({assumptions.showRealDollars ? `Today's Real ${currencyMeta.code}` : `Future Nominal ${currencyMeta.code}`} • {swr}% SWR).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Profile Switcher */}
            {allResults && allResults.length > 1 && onSelectProfile && (
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
                {allResults.map((r) => {
                  const isActive = r.profile.id === profile.id;
                  return (
                    <button
                      key={r.profile.id}
                      type="button"
                      onClick={() => onSelectProfile(r.profile.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-white border border-slate-700 shadow-sm'
                          : 'text-slate-400 hover:text-white hover:bg-slate-900/60 border border-transparent'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: r.profile.color }}
                      />
                      <span>{r.profile.name}</span>
                      <span className="font-mono text-[11px] opacity-80">
                        {r.fireAgeReached !== null ? `Age ${r.fireAgeReached}` : '—'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const next = !showSummary;
                setShowSummary(next);
                trackEvent('fire_explanation_action', {
                  action: 'toggle_summary',
                  show_summary: next,
                  profile_tier: sanitizeProfileLabel(profile.name),
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium transition cursor-pointer"
              title={showSummary ? 'Collapse formula summary to maximize table space' : 'Expand formula summary'}
            >
              {showSummary ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Hide Summary</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Show Summary</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              title="Close (Esc)"
              aria-label="Close modal"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs font-medium transition cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Close</span>
            </button>
          </div>
        </div>

        {/* Main Workspace Body — Single Scroll on Small/Short Screens, Fixed-Frame Full-Height Table on Desktop */}
        <div className="flex-1 min-h-0 flex flex-col gap-3.5 p-4 sm:px-6 sm:py-4 overflow-y-auto [@media(min-width:1024px)_and_(min-height:700px)]:overflow-hidden">
          {/* Collapsible Summary: Step 1 & Step 2 Side-by-Side on Wide Screens */}
          {showSummary ? (
            <div className="shrink-0 grid grid-cols-1 xl:grid-cols-12 gap-3">
              {/* Step 1: How the FIRE Target Number Is Computed */}
              <div className="xl:col-span-5 p-3 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
                    <Calculator className="w-3.5 h-3.5" />
                    Step 1: FIRE Target Formula
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">
                    {formatCurrency(annualExpenseToday)} ÷ {swr}% = {formatCurrency(fireTargetNumber)}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-stretch">
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-[10px] text-slate-400 truncate">
                      Monthly Spend (/mo)
                    </div>
                    <div className="text-xs xl:text-[13px] 2xl:text-sm font-bold font-mono tracking-tight text-white mt-0.5 tabular-nums whitespace-nowrap">
                      {formatCurrencyDecimal(monthlyExpenseToday)}
                    </div>
                  </div>

                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-[10px] text-slate-400 truncate">
                      Annual ×12 (/yr)
                    </div>
                    <div className="text-xs xl:text-[13px] 2xl:text-sm font-bold font-mono tracking-tight text-white mt-0.5 tabular-nums whitespace-nowrap">
                      {formatCurrency(annualExpenseToday)}
                    </div>
                  </div>

                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-[10px] text-slate-400 truncate">
                      SWR ({swr}%)
                    </div>
                    <div className="text-xs xl:text-[13px] 2xl:text-sm font-bold font-mono tracking-tight text-indigo-300 mt-0.5 tabular-nums whitespace-nowrap">
                      × {swrMultiplier}x
                    </div>
                  </div>

                  <div
                    className="p-2 rounded-lg bg-slate-900 border-2"
                    style={{ borderColor: profile.color }}
                  >
                    <div className="text-[10px] text-slate-300 font-medium truncate">
                      FIRE Target
                    </div>
                    <div
                      className="text-xs xl:text-[13px] 2xl:text-sm font-bold font-mono tracking-tight mt-0.5 tabular-nums whitespace-nowrap"
                      style={{ color: profile.color }}
                    >
                      {formatCurrency(fireTargetNumber)}
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 leading-snug">
                  At <strong className="text-white">{swr}% SWR</strong>,{' '}
                  <strong className="text-white">{formatCurrency(fireTargetNumber)}</strong> in real purchasing power covers{' '}
                  <strong className="text-white">{formatCurrency(annualExpenseToday)}/yr</strong> indefinitely.
                </p>
              </div>

              {/* Step 2: How Your Portfolio Reached the Target */}
              <div className="xl:col-span-7 p-3 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5" />
                    Step 2: Closeness to FIRE Target & Portfolio Bridge
                  </div>
                  {fireAgeReached !== null && !reachedAtStartOfFirstYear && totalWithdrawals > 0 && (
                    <span className="text-[11px] text-amber-300 font-mono">
                      Includes -{formatCurrency(totalWithdrawals)} gross withdrawals
                    </span>
                  )}
                </div>

                {reachedAtStartOfFirstYear ? (
                  <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                    <div>
                      Your starting portfolio at <strong>Age {assumptions.currentAge}</strong> ({formatCurrency(initialPortfolio)}) is already{' '}
                      <strong>{((initialPortfolio / fireTargetNumber) * 100).toFixed(1)}%</strong> of the required FIRE Target ({formatCurrency(fireTargetNumber)}) — a surplus of{' '}
                      <strong>+{formatCurrency(initialPortfolio - fireTargetNumber)}</strong>!
                    </div>
                  </div>
                ) : fireAgeReached !== null && milestonePoint ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs items-stretch flex-1">
                    <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex flex-col justify-center">
                      <div className="text-[10px] text-slate-400 truncate">
                        Starting (Age {assumptions.currentAge})
                      </div>
                      <div className="text-xs xl:text-[13px] 2xl:text-sm font-bold font-mono tracking-tight text-white mt-0.5 tabular-nums whitespace-nowrap">
                        {formatCurrency(initialPortfolio)}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 whitespace-nowrap">
                        {((initialPortfolio / fireTargetNumber) * 100).toFixed(1)}% of target
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex flex-col justify-center">
                      <div className="text-[10px] text-slate-400 truncate">
                        + Scheduled Contribs
                      </div>
                      <div className="text-xs xl:text-[13px] 2xl:text-sm font-bold font-mono tracking-tight text-sky-400 mt-0.5 tabular-nums whitespace-nowrap">
                        +{formatCurrency(totalScheduledContrib)}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 whitespace-nowrap">
                        {stepsUpToFire.length} yr{stepsUpToFire.length === 1 ? '' : 's'} contributed
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex flex-col justify-center">
                      <div className="text-[10px] text-slate-400 truncate">
                        + Surplus Saved
                      </div>
                      <div className="text-xs xl:text-[13px] 2xl:text-sm font-bold font-mono tracking-tight text-indigo-400 mt-0.5 tabular-nums whitespace-nowrap">
                        +{formatCurrency(totalSurplusReinvested)}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 whitespace-nowrap">
                        Reinvested income
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex flex-col justify-center">
                      <div className="text-[10px] text-slate-400 truncate">
                        {assumptions.showRealDollars
                          ? '+ Real Returns'
                          : '+ Market Returns'}
                      </div>
                      <div
                        className={`text-xs xl:text-[13px] 2xl:text-sm font-bold font-mono tracking-tight mt-0.5 tabular-nums whitespace-nowrap ${
                          totalInvestmentGrowth >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {totalInvestmentGrowth >= 0 ? '+' : '-'}
                        {formatCurrency(Math.abs(totalInvestmentGrowth))}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 whitespace-nowrap">
                        Compounded growth
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-emerald-950/50 border border-emerald-500/50 col-span-2 sm:col-span-1 flex flex-col justify-center">
                      <div className="text-[10px] text-emerald-300 font-medium truncate">
                        Start of Age {fireAgeReached}
                      </div>
                      <div className="text-xs xl:text-[13px] 2xl:text-sm font-bold font-mono tracking-tight text-white mt-0.5 tabular-nums whitespace-nowrap">
                        {formatCurrency(milestonePoint.totalPortfolioStart)}
                      </div>
                      <div className="text-[10px] text-emerald-300 mt-0.5 whitespace-nowrap">
                        {((milestonePoint.totalPortfolioStart / milestonePoint.fireTargetForAge) * 100).toFixed(1)}% (+{formatCurrency(milestonePoint.totalPortfolioStart - milestonePoint.fireTargetForAge, true)})
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-500/40 text-xs text-amber-100 flex items-start gap-2">
                      <Target className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div className="leading-relaxed">
                        <span className="font-semibold text-white">
                          Closest Point: Age {closestPoint?.age} ({closestPoint?.year}) —{' '}
                          <span className="text-amber-300 font-mono">{closestPctOfTarget.toFixed(1)}%</span> of Target
                        </span>{' '}
                        (short by{' '}
                        <span className="text-rose-300 font-mono font-semibold">{closestPctGapMissed.toFixed(1)}%</span> /{' '}
                        <span className="text-rose-300 font-mono font-semibold">{formatCurrency(Math.abs(closestDollarGap))}</span>; spend was{' '}
                        <strong className="text-amber-300">{closestSpendPctOfPortfolio.toFixed(2)}%</strong> vs {swr}% SWR).
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                        <div className="text-[10px] text-slate-400">Peak % of Target</div>
                        <div className="text-[13px] 2xl:text-sm font-bold font-mono text-amber-300 mt-0.5 tabular-nums">
                          {closestPctOfTarget.toFixed(1)}%
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Age {closestPoint?.age} ({formatCurrency(closestPortfolioVal, true)})
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                        <div className="text-[10px] text-slate-400">Smallest Gap Missed</div>
                        <div className="text-[13px] 2xl:text-sm font-bold font-mono text-rose-400 mt-0.5 tabular-nums">
                          -{formatCurrency(Math.abs(closestDollarGap), true)} ({closestPctGapMissed.toFixed(1)}%)
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Target: {formatCurrency(closestPoint?.fireTargetForAge || fireTargetNumber, true)}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                        <div className="text-[10px] text-slate-400">Spend % at Peak</div>
                        <div className="text-[13px] 2xl:text-sm font-bold font-mono text-sky-300 mt-0.5 tabular-nums">
                          {closestSpendPctOfPortfolio.toFixed(2)}% / yr
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          vs {swr}% SWR (+{(closestSpendPctOfPortfolio - swr).toFixed(2)}%)
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                        <div className="text-[10px] text-slate-400">End @ Age {assumptions.lifeExpectancy}</div>
                        <div className="text-[13px] 2xl:text-sm font-bold font-mono text-emerald-400 mt-0.5 tabular-nums">
                          {formatCurrency(result.portfolioAtEnd, true)}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {result.depletionAge === null ? 'Funded through life expectancy' : `Depletes at Age ${result.depletionAge}`}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Ultra-Compact 1-Line KPI Strip when Summary Is Collapsed */
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 py-2 rounded-xl bg-slate-950/90 border border-slate-800 text-xs">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono">
                <span>
                  <span className="text-slate-400 font-sans">Spend: </span>
                  <strong className="text-white">{formatCurrency(annualExpenseToday)}/yr</strong>
                </span>
                <span>
                  <span className="text-slate-400 font-sans">FIRE Target ({swr}% SWR): </span>
                  <strong style={{ color: profile.color }}>{formatCurrency(fireTargetNumber)}</strong>
                </span>
                <span>
                  <span className="text-slate-400 font-sans">Start (Age {assumptions.currentAge}): </span>
                  <strong className="text-white">{formatCurrency(initialPortfolio)}</strong>
                </span>
                {fireAgeReached !== null && milestonePoint ? (
                  <span>
                    <span className="text-slate-400 font-sans">Reached @ Age {fireAgeReached}: </span>
                    <strong className="text-emerald-400">
                      {formatCurrency(milestonePoint.totalPortfolioStart)} ({((milestonePoint.totalPortfolioStart / milestonePoint.fireTargetForAge) * 100).toFixed(1)}%)
                    </strong>
                  </span>
                ) : (
                  <span>
                    <span className="text-slate-400 font-sans">Peak: </span>
                    <strong className="text-amber-300">
                      {closestPctOfTarget.toFixed(1)}% at Age {closestPoint?.age}
                    </strong>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Step 3: Year-by-Year Progression Table (Expands to Fill Remaining Viewport) */}
          <div className="flex-1 min-h-[380px] [@media(min-width:1024px)_and_(min-height:700px)]:min-h-0 flex flex-col gap-2">
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Year-by-Year Portfolio % of Target, Spend %, Net Withdrawal & Gap Analysis
                </div>
                <div className="text-[11px] text-slate-400">
                  Showing {displayTimeline.length} of {timeline.length} years (Age {assumptions.currentAge}–{assumptions.lifeExpectancy})
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {highlightAge !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      trackEvent('fire_explanation_action', {
                        action: 'jump_to_milestone',
                        fire_reached: fireAgeReached !== null,
                        profile_tier: sanitizeProfileLabel(profile.name),
                      });
                      handleJumpToMilestone();
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                      fireAgeReached !== null
                        ? 'bg-emerald-950/70 hover:bg-emerald-950 border-emerald-500/40 text-emerald-300'
                        : 'bg-amber-950/70 hover:bg-amber-950 border-amber-500/40 text-amber-300'
                    }`}
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    {fireAgeReached !== null
                      ? `Jump to FIRE (Age ${fireAgeReached})`
                      : `Jump to Closest (Age ${highlightAge})`}
                  </button>
                )}

                <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAllYears(true);
                      trackEvent('fire_explanation_action', {
                        action: 'set_year_range',
                        range: 'all_years',
                        profile_tier: sanitizeProfileLabel(profile.name),
                      });
                    }}
                    className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                      showAllYears
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    All {timeline.length} Years
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAllYears(false);
                      trackEvent('fire_explanation_action', {
                        action: 'set_year_range',
                        range: 'milestone_window',
                        profile_tier: sanitizeProfileLabel(profile.name),
                      });
                    }}
                    className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                      !showAllYears
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Milestone Window
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-auto max-h-[68vh] [@media(min-width:1024px)_and_(min-height:700px)]:max-h-none rounded-xl border border-slate-800 bg-slate-950/90">
              <table className="w-full text-left border-collapse text-xs 2xl:text-[13px] tabular-nums">
                <thead className="sticky top-0 bg-slate-900 border-b border-slate-800 text-[11px] uppercase tracking-wide text-slate-400 z-10 shadow-sm">
                  <tr>
                    <th className="py-2.5 px-2 xl:px-2.5 2xl:px-3.5 whitespace-nowrap">Age (Year)</th>
                    <th className="py-2.5 px-2 xl:px-2.5 2xl:px-3.5 text-right whitespace-nowrap">Start Portfolio</th>
                    <th className="py-2.5 px-2 xl:px-2.5 2xl:px-3.5 text-right whitespace-nowrap">Net Income</th>
                    <th className="py-2.5 px-2 xl:px-2.5 2xl:px-3.5 text-right whitespace-nowrap">Annual Spend</th>
                    <th className="py-2.5 px-2 xl:px-2.5 2xl:px-3.5 text-right whitespace-nowrap">
                      Spend %
                      <div className="text-[10px] font-normal normal-case text-slate-500">
                        vs {swr}% SWR
                      </div>
                    </th>
                    <th
                      className="py-2.5 px-2 xl:px-2.5 2xl:px-3.5 text-right whitespace-nowrap"
                      title="Actual amount withdrawn from the portfolio after Net Income (including withdrawal taxes), plus percentage of Start Portfolio."
                    >
                      Net Withdrawal
                      <div className="text-[10px] font-normal normal-case text-slate-500">
                        Amt &amp; % of Port.
                      </div>
                    </th>
                    <th className="py-2.5 px-2 xl:px-2.5 2xl:px-3.5 text-right whitespace-nowrap">
                      {assumptions.showRealDollars ? 'Real Growth' : 'Market Growth'}
                    </th>
                    <th className="py-2.5 px-2 xl:px-2.5 2xl:px-3.5 text-right whitespace-nowrap border-r border-slate-800/80">
                      End Portfolio
                    </th>
                    <th className="py-2.5 px-2 xl:px-2.5 2xl:px-3.5 text-right whitespace-nowrap">FIRE Target</th>
                    <th className="py-2.5 px-2 xl:px-2.5 2xl:px-3.5 text-right whitespace-nowrap">
                      Gap ({currencySymbol})
                      <div className="text-[10px] font-normal normal-case text-slate-500">
                        Start vs Target
                      </div>
                    </th>
                    <th className="py-2.5 px-2 xl:px-2.5 2xl:px-3.5 text-right min-w-[145px] 2xl:min-w-[170px] whitespace-nowrap">
                      % of Target & Gap %
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {displayTimeline.map((pt) => {
                    const isMilestoneRow = pt.age === fireAgeReached;
                    const isClosestRow =
                      fireAgeReached === null && closestPoint?.age === pt.age;
                    const isRetireRow = pt.age === assumptions.retirementAge;

                    const portAtStart = pt.totalPortfolioStart;
                    const pctOfTarget =
                      pt.fireTargetForAge > 0
                        ? (portAtStart / pt.fireTargetForAge) * 100
                        : 100;
                    const gapDollars = portAtStart - pt.fireTargetForAge;
                    const gapPct = pctOfTarget - 100;

                    const spendPctOfPort =
                      pt.totalPortfolioStart > 0
                        ? (pt.annualExpense / pt.totalPortfolioStart) * 100
                        : 0;

                    const portfolioWithdrawal = pt.totalAssetWithdrawalGross;
                    const withdrawalPctOfPort =
                      pt.totalPortfolioStart > 0
                        ? (portfolioWithdrawal / pt.totalPortfolioStart) * 100
                        : 0;

                    return (
                      <tr
                        key={pt.age}
                        ref={isMilestoneRow || isClosestRow ? milestoneRowRef : undefined}
                        className={`transition ${
                          isMilestoneRow
                            ? 'bg-emerald-950/60 border-l-4 border-l-emerald-400'
                            : isClosestRow
                            ? 'bg-amber-950/40 border-l-4 border-l-amber-400'
                            : 'hover:bg-slate-900/60'
                        }`}
                      >
                        <td className="py-2 px-2 xl:px-2.5 2xl:px-3.5 font-semibold text-white whitespace-nowrap">
                          <div>
                            Age {pt.age}{' '}
                            <span className="text-slate-500 font-normal">
                              ({pt.year})
                            </span>
                          </div>
                          {(isMilestoneRow || isClosestRow || isRetireRow) && (
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              {isMilestoneRow && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-sans font-bold leading-none">
                                  ★ FIRE REACHED
                                </span>
                              )}
                              {isClosestRow && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-sans font-bold leading-none">
                                  ★ CLOSEST ({pctOfTarget.toFixed(1)}%)
                                </span>
                              )}
                              {isRetireRow && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-sans font-semibold leading-none">
                                  Retire
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2 xl:px-2.5 2xl:px-3.5 text-right text-slate-300 whitespace-nowrap">
                          {formatCurrency(pt.totalPortfolioStart)}
                        </td>
                        <td className="py-2 px-2 xl:px-2.5 2xl:px-3.5 text-right text-sky-400 whitespace-nowrap">
                          {formatCurrency(pt.netIncome)}
                        </td>
                        <td className="py-2 px-2 xl:px-2.5 2xl:px-3.5 text-right text-slate-200 whitespace-nowrap">
                          {formatCurrency(pt.annualExpense)}
                        </td>
                        <td className="py-2 px-2 xl:px-2.5 2xl:px-3.5 text-right whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              spendPctOfPort <= swr
                                ? 'text-emerald-400'
                                : spendPctOfPort <= swr + 1.0
                                ? 'text-amber-300'
                                : 'text-rose-300'
                            }`}
                          >
                            {spendPctOfPort.toFixed(2)}%
                          </span>
                        </td>
                        <td
                          className="py-2 px-2 xl:px-2.5 2xl:px-3.5 text-right whitespace-nowrap"
                          title={
                            portfolioWithdrawal > 0.5
                              ? pt.withdrawalTaxes > 0.5
                                ? `Withdrawn from portfolio: ${formatCurrency(portfolioWithdrawal)} (${formatCurrency(pt.totalAssetWithdrawalNet)} for expenses + ${formatCurrency(pt.withdrawalTaxes)} withdrawal tax) — ${withdrawalPctOfPort.toFixed(2)}% of Start Portfolio`
                                : `Withdrawn from portfolio: ${formatCurrency(portfolioWithdrawal)} (${withdrawalPctOfPort.toFixed(2)}% of Start Portfolio)`
                              : pt.scheduledContributions + pt.surplusReinvested > 0.5
                              ? `No portfolio withdrawal (income covered expenses; +${formatCurrency(pt.scheduledContributions + pt.surplusReinvested)} added to portfolio)`
                              : 'No portfolio withdrawal'
                          }
                        >
                          {portfolioWithdrawal > 0.5 ? (
                            <div className="flex flex-col items-end leading-tight">
                              <span className="font-semibold text-amber-200">
                                {formatCurrency(portfolioWithdrawal)}
                              </span>
                              <span
                                className={`text-[11px] font-semibold mt-0.5 ${
                                  withdrawalPctOfPort <= swr
                                    ? 'text-emerald-400'
                                    : withdrawalPctOfPort <= swr + 1.0
                                    ? 'text-amber-300'
                                    : 'text-rose-300'
                                }`}
                              >
                                {withdrawalPctOfPort.toFixed(2)}%
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-col items-end leading-tight text-slate-500">
                              <span>{formatCurrency(0)}</span>
                              <span className="text-[11px] mt-0.5">0.00%</span>
                            </div>
                          )}
                        </td>
                        <td
                          className={`py-2 px-2 xl:px-2.5 2xl:px-3.5 text-right whitespace-nowrap ${
                            pt.investmentGrowth >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {pt.investmentGrowth >= 0 ? '+' : '-'}
                          {formatCurrency(Math.abs(pt.investmentGrowth))}
                        </td>
                        <td className="py-2 px-2 xl:px-2.5 2xl:px-3.5 text-right font-bold text-white whitespace-nowrap border-r border-slate-800/60">
                          {formatCurrency(pt.totalPortfolioEnd)}
                        </td>
                        <td
                          className="py-2 px-2 xl:px-2.5 2xl:px-3.5 text-right whitespace-nowrap"
                          style={{ color: profile.color }}
                        >
                          {formatCurrency(pt.fireTargetForAge)}
                        </td>
                        <td
                          className={`py-2 px-2 xl:px-2.5 2xl:px-3.5 text-right font-semibold whitespace-nowrap ${
                            gapDollars >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {gapDollars >= 0
                            ? `+${formatCurrency(gapDollars)}`
                            : `-${formatCurrency(Math.abs(gapDollars))}`}
                        </td>
                        <td className="py-2 px-2 xl:px-2.5 2xl:px-3.5 whitespace-nowrap">
                          <div className="flex flex-col items-end gap-1">
                            <div className="flex items-center gap-1.5 text-xs">
                              <span
                                className={`font-bold ${
                                  pctOfTarget >= 100
                                    ? 'text-emerald-300'
                                    : pctOfTarget >= 85
                                    ? 'text-amber-300'
                                    : 'text-slate-300'
                                }`}
                              >
                                {pctOfTarget.toFixed(1)}%
                              </span>
                              <span
                                className={`text-[11px] ${
                                  gapPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                ({gapPct >= 0 ? `+${gapPct.toFixed(1)}%` : `${gapPct.toFixed(1)}%`})
                              </span>
                            </div>
                            <div className="w-24 2xl:w-32 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  pctOfTarget >= 100
                                    ? 'bg-emerald-500'
                                    : pctOfTarget >= 85
                                    ? 'bg-amber-400'
                                    : 'bg-indigo-500'
                                }`}
                                style={{
                                  width: `${Math.min(100, Math.max(0, pctOfTarget))}%`,
                                }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
