import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import {
  TrendingUp,
  Layers,
  BarChart3,
  PieChart,
  AlertTriangle,
  CheckCircle2,
  Columns,
  Maximize2,
  HelpCircle,
  Flag,
  CalendarClock,
} from 'lucide-react';
import {
  RetirementPlanData,
  ProfileSimulationResult,
} from '../types';
import {
  formatCompactCurrency,
  formatCurrencyValue,
  getCurrencyMeta,
} from '../currency';
import { FireAgeExplanationModal } from './FireAgeExplanationModal';
import { useTheme } from '../ThemeContext';
import {
  trackEvent,
  sanitizeProfileLabel,
  bucketAge,
} from '../analytics';

const EXPENSE_CATEGORY_COLORS = [
  '#6366f1', // Indigo
  '#10b981', // Emerald
  '#0ea5e9', // Sky
  '#f59e0b', // Amber
  '#a855f7', // Purple
  '#14b8a6', // Teal
  '#ec4899', // Pink
  '#84cc16', // Lime
  '#f97316', // Orange
  '#06b6d4', // Cyan
  '#8b5cf6', // Violet
  '#22c55e', // Green
  '#eab308', // Yellow
  '#3b82f6', // Blue
  '#d946ef', // Fuchsia
  '#64748b', // Slate
  '#fb7185', // Rose Light
  '#2dd4bf', // Teal Light
  '#818cf8', // Indigo Light
  '#fbbf24', // Amber Light
];

const ONE_TIME_OVERLAY_COLOR = '#f43f5e';

type KeyEventKind =
  | 'retirement'
  | 'one-time'
  | 'income'
  | 'expense'
  | 'asset-unlock'
  | 'depletion';

interface KeyEventItem {
  age: number;
  kind: KeyEventKind;
  shortLabel: string;
  detail: string;
  color: string;
}

interface GroupedAgeEvent {
  age: number;
  primaryColor: string;
  pillText: string;
  events: KeyEventItem[];
}

const EVENT_KIND_META: Record<
  KeyEventKind,
  { label: string; color: string; priority: number }
> = {
  depletion: { label: 'Depletion', color: '#ef4444', priority: 6 },
  'one-time': { label: 'One-Time Expense', color: '#f43f5e', priority: 5 },
  retirement: { label: 'Retirement', color: '#f59e0b', priority: 4 },
  income: { label: 'Income Change', color: '#0ea5e9', priority: 3 },
  expense: { label: 'Expense Change', color: '#14b8a6', priority: 2 },
  'asset-unlock': { label: 'Asset Unlock', color: '#a855f7', priority: 1 },
};

function truncateLabel(text: string, maxLen = 14): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

interface ComparisonGraphsSectionProps {
  data: RetirementPlanData;
  results: ProfileSimulationResult[];
}

export const ComparisonGraphsSection: React.FC<ComparisonGraphsSectionProps> = ({
  data,
  results,
}) => {
  const { isDark } = useTheme();
  const { assumptions, profiles, expenses, incomes, assets } = data;
  const currency = assumptions.currency;
  const currencyMeta = getCurrencyMeta(currency);
  const currencySymbol = currencyMeta.symbol;
  const formatCurrency = (val: number, compact = false) =>
    formatCurrencyValue(val, compact, currency);
  const formatCompactDollars = (val: number) =>
    formatCompactCurrency(val, currency);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    profiles[1]?.id || profiles[0]?.id || 'mod'
  );
  const [drawViewMode, setDrawViewMode] = useState<'side-by-side' | 'detailed'>(
    'side-by-side'
  );
  const [fireExplanationProfileId, setFireExplanationProfileId] = useState<
    string | null
  >(null);
  const [showEventMarkers, setShowEventMarkers] = useState<boolean>(true);
  const [showDrawEventMarkers, setShowDrawEventMarkers] = useState<boolean>(true);
  const [showAssetEventMarkers, setShowAssetEventMarkers] = useState<boolean>(true);
  const [assetChartMode, setAssetChartMode] = useState<'both' | 'dollars' | 'percent'>('both');
  const [expenseTimeScale, setExpenseTimeScale] = useState<'dollars' | 'percent'>('dollars');
  const [showExpenseLiveEvents, setShowExpenseLiveEvents] = useState<boolean>(true);
  const [showExpenseOneTimeOverlay, setShowExpenseOneTimeOverlay] = useState<boolean>(true);

  const chartGridColor = isDark ? '#1e293b' : '#e2e8f0';
  const chartAxisColor = isDark ? '#94a3b8' : '#475569';
  const chartCursorLineColor = isDark ? '#22d3ee' : '#4f46e5';
  const chartCursorBarFill = isDark
    ? 'rgba(34, 211, 238, 0.12)'
    : 'rgba(79, 70, 229, 0.08)';
  const tooltipStyle = useMemo(
    () => ({
      backgroundColor: isDark ? '#0f172a' : '#ffffff',
      borderColor: isDark ? '#334155' : '#cbd5e1',
      color: isDark ? '#f8fafc' : '#0f172a',
      borderRadius: '0.75rem',
      fontSize: '12px',
      boxShadow: isDark
        ? '0 10px 25px -5px rgba(0, 0, 0, 0.5)'
        : '0 10px 25px -5px rgba(15, 23, 42, 0.12)',
    }),
    [isDark]
  );
  const smallTooltipStyle = useMemo(
    () => ({ ...tooltipStyle, fontSize: '11px' }),
    [tooltipStyle]
  );

  const activeProfileId = profiles.some((p) => p.id === selectedProfileId)
    ? selectedProfileId
    : profiles[0]?.id || '';

  const enabledAssets = useMemo(
    () =>
      assets
        .filter((a) => a.enabled)
        .sort((a, b) => a.withdrawalPriority - b.withdrawalPriority),
    [assets]
  );

  const useWithdrawalWeights = Boolean(assumptions.useWithdrawalWeights);

  const totalEnabledWeight = useMemo(
    () =>
      enabledAssets.reduce(
        (sum, a) => sum + Math.max(0, Number(a.withdrawalWeight) || 0),
        0
      ),
    [enabledAssets]
  );

  const formatWeightPct = (asset: (typeof enabledAssets)[number]) => {
    if (totalEnabledWeight <= 0) return '0%';
    const pct =
      (Math.max(0, Number(asset.withdrawalWeight) || 0) / totalEnabledWeight) *
      100;
    return `${Number(pct.toFixed(1))}%`;
  };

  const getAssetDrawLabel = (
    asset: (typeof enabledAssets)[number],
    index: number,
    prefix: 'Draw' | 'Asset' = 'Draw'
  ) =>
    useWithdrawalWeights
      ? `${prefix} (${formatWeightPct(asset)}): ${asset.name}`
      : `${prefix} #${index + 1}: ${asset.name}`;

  const enabledIncomes = useMemo(
    () => incomes.filter((i) => i.enabled),
    [incomes]
  );

  // 1. Combined Portfolio Trajectory Data across all N profiles
  const trajectoryData = useMemo(() => {
    if (results.length === 0) return [];
    const baseTimeline = results[0].timeline;
    return baseTimeline.map((pt, idx) => {
      const row: Record<string, number | string> = {
        age: pt.age,
        year: pt.year,
      };
      for (const res of results) {
        row[res.profile.id] = Math.round(
          res.timeline[idx]?.totalPortfolioEnd || 0
        );
      }
      return row;
    });
  }, [results]);

  // 2. Memoized Source Drawdown chart data keyed by profileId
  const sourceDrawDataByProfile = useMemo(() => {
    const map: Record<string, Array<Record<string, number | string>>> = {};
    for (const res of results) {
      map[res.profile.id] = res.timeline.map((pt) => {
        const row: Record<string, number | string> = {
          age: pt.age,
          year: pt.year,
          annualExpense: Math.round(pt.annualExpense),
          withdrawalTaxes: Math.round(pt.withdrawalTaxes),
          unfundedDeficit: Math.round(pt.unfundedDeficit),
        };
        for (const inc of enabledIncomes) {
          row[`inc_${inc.id}`] = Math.round(pt.incomeBySource[inc.id] || 0);
        }
        for (const asset of enabledAssets) {
          row[`asset_${asset.id}`] = Math.round(
            pt.assetWithdrawals[asset.id] || 0
          );
        }
        return row;
      });
    }
    return map;
  }, [results, enabledIncomes, enabledAssets]);

  // 3. Memoized Asset Bucket Balance data ($ and 100% stacked mix) keyed by profileId
  const { assetBalanceDataByProfile, assetMixPercentDataByProfile } = useMemo(() => {
    const dollarMap: Record<string, Array<Record<string, number | string>>> = {};
    const pctMap: Record<string, Array<Record<string, number | string>>> = {};

    for (const res of results) {
      dollarMap[res.profile.id] = [];
      pctMap[res.profile.id] = [];

      for (const pt of res.timeline) {
        const dollarRow: Record<string, number | string> = {
          age: pt.age,
          year: pt.year,
        };
        const pctRow: Record<string, number | string> = {
          age: pt.age,
          year: pt.year,
        };

        const rawBalances = enabledAssets.map((a) =>
          Math.max(0, pt.assetBalances[a.id] || 0)
        );
        const total = rawBalances.reduce((s, v) => s + v, 0);
        let runningPct = 0;
        const lastNonZeroIdx = rawBalances.reduce(
          (last, val, i) => (val > 0 ? i : last),
          -1
        );

        enabledAssets.forEach((asset, idx) => {
          const val = rawBalances[idx];
          dollarRow[`bal_${asset.id}`] = Math.round(val);
          pctRow[`bal_${asset.id}`] = Math.round(val);
          if (total <= 0 || val <= 0) {
            pctRow[`pct_${asset.id}`] = 0;
          } else if (idx === lastNonZeroIdx) {
            pctRow[`pct_${asset.id}`] = Number(
              Math.max(0, 100 - runningPct).toFixed(2)
            );
          } else {
            const share = Number(((val / total) * 100).toFixed(2));
            runningPct += share;
            pctRow[`pct_${asset.id}`] = share;
          }
        });

        dollarRow.totalBalance = Math.round(total);
        pctRow.totalBalance = Math.round(total);

        dollarMap[res.profile.id].push(dollarRow);
        pctMap[res.profile.id].push(pctRow);
      }
    }

    return {
      assetBalanceDataByProfile: dollarMap,
      assetMixPercentDataByProfile: pctMap,
    };
  }, [results, enabledAssets]);

  // 4. Cumulative Lifetime Draw by Source across all N profiles
  const lifetimeSourceComparisonData = useMemo(() => {
    return results.map((res) => {
      const row: Record<string, number | string> = {
        profileName: res.profile.name,
      };
      for (const inc of enabledIncomes) {
        const sumInc = res.timeline.reduce(
          (s, pt) => s + (pt.incomeBySource[inc.id] || 0),
          0
        );
        row[`inc_${inc.id}`] = Math.round(sumInc);
      }
      for (const asset of enabledAssets) {
        const sumAsset = res.timeline.reduce(
          (s, pt) => s + (pt.assetWithdrawals[asset.id] || 0),
          0
        );
        row[`asset_${asset.id}`] = Math.round(sumAsset);
      }
      const sumDeficit = res.timeline.reduce(
        (s, pt) => s + (pt.unfundedDeficit || 0),
        0
      );
      row.unfundedDeficit = Math.round(sumDeficit);
      return row;
    });
  }, [results, enabledIncomes, enabledAssets]);

  // 5. Category Breakdown across all N profiles (recurring monthly expenses)
  const categoryComparisonData = useMemo(() => {
    const map: Record<string, Record<string, number | string>> = {};
    for (const item of expenses) {
      if (!item.enabled || item.isOneTime) continue;
      const cat = item.baseCategory || 'Other';
      if (!map[cat]) {
        map[cat] = { category: cat };
        for (const p of profiles) map[cat][p.id] = 0;
      }
      for (const p of profiles) {
        map[cat][p.id] =
          (Number(map[cat][p.id]) || 0) + (Number(item.values[p.id]) || 0);
      }
    }
    return Object.values(map).map((row) => {
      const formatted: Record<string, number | string> = {
        category: row.category,
      };
      for (const p of profiles) {
        formatted[p.id] = Number(Number(row[p.id] || 0).toFixed(1));
      }
      return formatted;
    });
  }, [expenses, profiles]);

  // 6. Over-Time Stacked Expense Category Contribution (with optional One-Time Events overlay)
  const {
    expenseCategoriesMeta,
    expenseTimelineDollarsByProfile,
    expenseTimelinePctByProfile,
    oneTimeDetailsByProfileAge,
    hasAnyOneTimeExpense,
  } = useMemo(() => {
    const startAge = assumptions.currentAge;
    const endAge = assumptions.lifeExpectancy;
    const inflationRate = assumptions.inflationRate / 100;
    const currentYear = new Date().getFullYear();

    // Discover base categories from enabled recurring expenses and rank by total annual spend across profiles
    const catTotals = new Map<string, number>();
    let anyOneTime = false;
    for (const item of expenses) {
      if (!item.enabled) continue;
      if (item.isOneTime) {
        const hasPositive = profiles.some((p) => (Number(item.values[p.id]) || 0) > 0);
        if (hasPositive) anyOneTime = true;
        continue;
      }
      const cat = item.baseCategory || 'Other';
      const sumAcrossProfiles = profiles.reduce(
        (s, p) => s + (Number(item.values[p.id]) || 0),
        0
      );
      catTotals.set(cat, (catTotals.get(cat) || 0) + sumAcrossProfiles);
    }

    const sortedCategories = Array.from(catTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name], idx) => ({
        name,
        key: `cat_${idx}`,
        color: EXPENSE_CATEGORY_COLORS[idx % EXPENSE_CATEGORY_COLORS.length],
      }));

    const catKeyByName = new Map(sortedCategories.map((c) => [c.name, c.key]));

    const dollarsMap: Record<string, Array<Record<string, number | string>>> = {};
    const pctMap: Record<string, Array<Record<string, number | string>>> = {};
    const oneTimeDetails: Record<
      string,
      Record<number, Array<{ name: string; amount: number }>>
    > = {};

    for (const profile of profiles) {
      dollarsMap[profile.id] = [];
      pctMap[profile.id] = [];
      oneTimeDetails[profile.id] = {};

      for (let age = startAge; age <= endAge; age++) {
        const yearsElapsed = age - startAge;
        const year = currentYear + yearsElapsed;
        const inflationFactor = Math.pow(1 + inflationRate, yearsElapsed);
        const deflator = assumptions.showRealDollars ? inflationFactor : 1;

        const catAmounts: Record<string, number> = {};
        for (const c of sortedCategories) {
          catAmounts[c.key] = 0;
        }

        let oneTimeSum = 0;
        const ageOneTimeItems: Array<{ name: string; amount: number }> = [];

        for (const item of expenses) {
          if (!item.enabled) continue;
          if (item.isOneTime) {
            const targetAge = item.startAge ?? item.endAge ?? startAge;
            if (age !== targetAge) continue;
            const rawToday = Number(item.values[profile.id]) || 0;
            if (rawToday <= 0) continue;
            const nominalVal = item.inflationAdjusted
              ? rawToday * inflationFactor
              : rawToday;
            const adjustedVal = nominalVal / deflator;
            oneTimeSum += adjustedVal;
            ageOneTimeItems.push({
              name: item.fineCategory?.trim() || item.baseCategory,
              amount: Math.round(adjustedVal),
            });
          } else {
            if (item.startAge !== undefined && age < item.startAge) continue;
            if (item.endAge !== undefined && age > item.endAge) continue;
            const baseMonthly = Number(item.values[profile.id]) || 0;
            if (baseMonthly <= 0) continue;
            const nominalAnnual =
              baseMonthly * 12 * (item.inflationAdjusted ? inflationFactor : 1);
            const adjustedAnnual = nominalAnnual / deflator;
            const cat = item.baseCategory || 'Other';
            const k = catKeyByName.get(cat);
            if (k) {
              catAmounts[k] = (catAmounts[k] || 0) + adjustedAnnual;
            }
          }
        }

        if (ageOneTimeItems.length > 0) {
          oneTimeDetails[profile.id][age] = ageOneTimeItems;
        }

        const recurringTotal = Object.values(catAmounts).reduce((s, v) => s + v, 0);
        const totalWithOneTime = recurringTotal + oneTimeSum;
        const activeTotal = showExpenseOneTimeOverlay ? totalWithOneTime : recurringTotal;

        const dRow: Record<string, number | string> = {
          age,
          year,
          recurringTotal: Math.round(recurringTotal),
          oneTimeTotal: Math.round(oneTimeSum),
          activeTotal: Math.round(activeTotal),
        };
        const pRow: Record<string, number | string> = {
          age,
          year,
          recurringTotal: Math.round(recurringTotal),
          oneTimeTotal: Math.round(oneTimeSum),
          activeTotal: Math.round(activeTotal),
        };

        const seriesEntries: Array<{ key: string; val: number }> = sortedCategories.map(
          (c) => ({ key: c.key, val: catAmounts[c.key] || 0 })
        );
        if (showExpenseOneTimeOverlay) {
          seriesEntries.push({ key: 'oneTimeTotal', val: oneTimeSum });
        }

        let runningPct = 0;
        const lastNonZeroIdx = seriesEntries.reduce(
          (last, entry, idx) => (entry.val > 0 ? idx : last),
          -1
        );

        for (const c of sortedCategories) {
          dRow[c.key] = Math.round(catAmounts[c.key] || 0);
          pRow[`raw_${c.key}`] = Math.round(catAmounts[c.key] || 0);
        }
        pRow.raw_oneTimeTotal = Math.round(oneTimeSum);

        seriesEntries.forEach((entry, idx) => {
          if (activeTotal <= 0 || entry.val <= 0) {
            pRow[entry.key] = 0;
          } else if (idx === lastNonZeroIdx) {
            pRow[entry.key] = Number(Math.max(0, 100 - runningPct).toFixed(2));
          } else {
            const share = Number(((entry.val / activeTotal) * 100).toFixed(2));
            runningPct += share;
            pRow[entry.key] = share;
          }
        });
        if (!showExpenseOneTimeOverlay) {
          pRow.oneTimeTotal = 0;
        }

        dollarsMap[profile.id].push(dRow);
        pctMap[profile.id].push(pRow);
      }
    }

    return {
      expenseCategoriesMeta: sortedCategories,
      expenseTimelineDollarsByProfile: dollarsMap,
      expenseTimelinePctByProfile: pctMap,
      oneTimeDetailsByProfileAge: oneTimeDetails,
      hasAnyOneTimeExpense: anyOneTime,
    };
  }, [assumptions, expenses, profiles, showExpenseOneTimeOverlay]);

  const activeResult =
    results.find((r) => r.profile.id === activeProfileId) || results[0];

  // Helper to build grouped key events (all profiles or scoped to a single profile)
  const { groupedKeyEvents, eventsByAge, presentEventKinds, keyEventsByProfile } = useMemo(() => {
    const startAge = assumptions.currentAge;
    const endAge = assumptions.lifeExpectancy;

    const buildEventBundle = (scopedProfileId?: string) => {
      const raw: KeyEventItem[] = [];

      // 1. Retirement age
      if (assumptions.retirementAge >= startAge && assumptions.retirementAge <= endAge) {
        raw.push({
          age: assumptions.retirementAge,
          kind: 'retirement',
          shortLabel: 'Retire',
          detail: `Target Retirement (Age ${assumptions.retirementAge})`,
          color: EVENT_KIND_META.retirement.color,
        });
      }

      // 2. One-time lump-sum expenses
      for (const item of expenses) {
        if (!item.enabled || !item.isOneTime) continue;
        const targetAge = item.startAge ?? item.endAge ?? startAge;
        if (targetAge < startAge || targetAge > endAge) continue;
        const labelName = item.fineCategory?.trim() || item.baseCategory;
        const relevantVal = scopedProfileId
          ? Number(item.values[scopedProfileId]) || 0
          : Math.max(0, ...profiles.map((p) => Number(item.values[p.id]) || 0));
        if (scopedProfileId && relevantVal <= 0) continue;
        const amtTag = relevantVal > 0 ? ` (${formatCompactDollars(relevantVal)})` : '';
        raw.push({
          age: targetAge,
          kind: 'one-time',
          shortLabel: truncateLabel(labelName, 13),
          detail: `One-Time Expense: ${labelName}${amtTag}`,
          color: EVENT_KIND_META['one-time'].color,
        });
      }

      // 3. Income stream starts & ends
      for (const inc of enabledIncomes) {
        if (inc.startAge > startAge && inc.startAge <= endAge) {
          raw.push({
            age: inc.startAge,
            kind: 'income',
            shortLabel: `+${truncateLabel(inc.name, 11)}`,
            detail: `Income Starts: ${inc.name} (${formatCompactDollars(inc.annualAmount)}/yr gross)`,
            color: EVENT_KIND_META.income.color,
          });
        }
        const endDropAge = inc.endAge + 1;
        if (inc.endAge >= startAge && endDropAge <= endAge) {
          raw.push({
            age: endDropAge,
            kind: 'income',
            shortLabel: `-${truncateLabel(inc.name, 11)}`,
            detail: `Income Ends: ${inc.name} (last paid Age ${inc.endAge})`,
            color: EVENT_KIND_META.income.color,
          });
        }
      }

      // 4. Recurring expense start / end milestones
      for (const item of expenses) {
        if (!item.enabled || item.isOneTime) continue;
        if (scopedProfileId && (Number(item.values[scopedProfileId]) || 0) <= 0) continue;
        const labelName = item.fineCategory?.trim() || item.baseCategory;
        if (item.startAge !== undefined && item.startAge > startAge && item.startAge <= endAge) {
          raw.push({
            age: item.startAge,
            kind: 'expense',
            shortLabel: `+${truncateLabel(labelName, 11)}`,
            detail: `Expense Starts: ${labelName}`,
            color: EVENT_KIND_META.expense.color,
          });
        }
        if (item.endAge !== undefined && item.endAge >= startAge && item.endAge + 1 <= endAge) {
          raw.push({
            age: item.endAge + 1,
            kind: 'expense',
            shortLabel: `${truncateLabel(labelName, 11)} ends`,
            detail: `Expense Ends: ${labelName} (last paid Age ${item.endAge})`,
            color: EVENT_KIND_META.expense.color,
          });
        }
      }

      // 5. Asset bucket unlock ages (minWithdrawalAge)
      for (const asset of enabledAssets) {
        if (asset.minWithdrawalAge > startAge && asset.minWithdrawalAge <= endAge) {
          raw.push({
            age: asset.minWithdrawalAge,
            kind: 'asset-unlock',
            shortLabel: `${truncateLabel(asset.name, 11)} unlock`,
            detail: `Asset Unlocked: ${asset.name} (Min Age ${asset.minWithdrawalAge})`,
            color: EVENT_KIND_META['asset-unlock'].color,
          });
        }
      }

      // 6. Portfolio depletion ages
      for (const res of results) {
        if (scopedProfileId && res.profile.id !== scopedProfileId) continue;
        if (res.depletionAge !== null && res.depletionAge >= startAge && res.depletionAge <= endAge) {
          raw.push({
            age: res.depletionAge,
            kind: 'depletion',
            shortLabel: scopedProfileId ? 'Depleted' : `${truncateLabel(res.profile.name, 9)} ${currencySymbol}0`,
            detail: `Portfolio Depletes: ${res.profile.name}`,
            color: EVENT_KIND_META.depletion.color,
          });
        }
      }

      const byAge = new Map<number, KeyEventItem[]>();
      const kindSet = new Set<KeyEventKind>();
      for (const ev of raw) {
        kindSet.add(ev.kind);
        const list = byAge.get(ev.age) || [];
        list.push(ev);
        byAge.set(ev.age, list);
      }

      const grouped: GroupedAgeEvent[] = Array.from(byAge.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([age, evs]) => {
          const sorted = [...evs].sort(
            (a, b) => EVENT_KIND_META[b.kind].priority - EVENT_KIND_META[a.kind].priority
          );
          const primary = sorted[0];
          const pillText =
            sorted.length > 1
              ? `${primary.shortLabel} +${sorted.length - 1}`
              : primary.shortLabel;
          return {
            age,
            primaryColor: primary.color,
            pillText,
            events: sorted,
          };
        });

      const lookup: Record<number, KeyEventItem[]> = {};
      for (const g of grouped) {
        lookup[g.age] = g.events;
      }

      const orderedKinds: KeyEventKind[] = (
        ['retirement', 'one-time', 'income', 'expense', 'asset-unlock', 'depletion'] as KeyEventKind[]
      ).filter((k) => kindSet.has(k));

      return { grouped, byAge: lookup, kinds: orderedKinds };
    };

    const allBundle = buildEventBundle();
    const perProfile: Record<
      string,
      {
        grouped: GroupedAgeEvent[];
        byAge: Record<number, KeyEventItem[]>;
        kinds: KeyEventKind[];
      }
    > = {};
    for (const p of profiles) {
      perProfile[p.id] = buildEventBundle(p.id);
    }

    return {
      groupedKeyEvents: allBundle.grouped,
      eventsByAge: allBundle.byAge,
      presentEventKinds: allBundle.kinds,
      keyEventsByProfile: perProfile,
    };
  }, [assumptions, expenses, profiles, enabledIncomes, enabledAssets, results]);

  const activeProfileEvents =
    (activeResult && keyEventsByProfile[activeResult.profile.id]) || {
      grouped: groupedKeyEvents,
      byAge: eventsByAge,
      kinds: presentEventKinds,
    };

  // Filtered event overlay for Expense Category Over Time (respects Live Events & One-Time Overlay toggles independently)
  const expenseChartEvents = useMemo(() => {
    const allowedKinds = new Set<KeyEventKind>();
    if (showExpenseLiveEvents) {
      allowedKinds.add('retirement');
      allowedKinds.add('income');
      allowedKinds.add('expense');
      allowedKinds.add('asset-unlock');
      allowedKinds.add('depletion');
    }
    if (showExpenseOneTimeOverlay) {
      allowedKinds.add('one-time');
    }
    if (allowedKinds.size === 0) {
      return {
        grouped: [] as GroupedAgeEvent[],
        byAge: {} as Record<number, KeyEventItem[]>,
        kinds: [] as KeyEventKind[],
      };
    }

    const grouped: GroupedAgeEvent[] = [];
    const byAge: Record<number, KeyEventItem[]> = {};
    const kindSet = new Set<KeyEventKind>();

    for (const g of activeProfileEvents.grouped) {
      const filtered = g.events.filter((e) => allowedKinds.has(e.kind));
      if (filtered.length === 0) continue;
      filtered.forEach((e) => kindSet.add(e.kind));
      const primary = filtered[0];
      const pillText =
        filtered.length > 1
          ? `${primary.shortLabel} +${filtered.length - 1}`
          : primary.shortLabel;
      grouped.push({
        age: g.age,
        primaryColor: primary.color,
        pillText,
        events: filtered,
      });
      byAge[g.age] = filtered;
    }

    const kinds = (
      ['retirement', 'one-time', 'income', 'expense', 'asset-unlock', 'depletion'] as KeyEventKind[]
    ).filter((k) => kindSet.has(k));

    return { grouped, byAge, kinds };
  }, [activeProfileEvents, showExpenseLiveEvents, showExpenseOneTimeOverlay]);

  return (
    <div className="space-y-12">
      {/* PROFILE COMPARISON SUMMARY CARDS & TABLE */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-indigo-400" />
              Side-by-Side Retirement Plan Comparison ({results.length} Profiles)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Comparing all expenditure profiles from Age {assumptions.currentAge} to Age{' '}
              {assumptions.lifeExpectancy} (Retirement at Age {assumptions.retirementAge},{' '}
              {assumptions.showRealDollars
                ? `Today's Real ${currencyMeta.code}`
                : `Future Nominal ${currencyMeta.code}`}
              ).
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900/90 border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-3 px-4">Expenditure Profile</th>
                <th className="py-3 px-4 text-right">Monthly Spend</th>
                <th className="py-3 px-4 text-right">Annual Spend</th>
                <th className="py-3 px-4 text-right">
                  FIRE Target ({assumptions.safeWithdrawalRate}%)
                </th>
                <th className="py-3 px-4 text-center">FIRE Age Reached</th>
                <th className="py-3 px-4 text-right">
                  Portfolio @ Retire (Age {assumptions.retirementAge})
                </th>
                <th className="py-3 px-4 text-right">
                  Lifetime Asset Draws
                </th>
                <th className="py-3 px-4 text-right">
                  Portfolio @ Age {assumptions.lifeExpectancy}
                </th>
                <th className="py-3 px-4 text-center">Plan Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {results.map((res) => {
                const isSuccess = res.depletionAge === null;
                return (
                  <tr
                    key={res.profile.id}
                    className="hover:bg-slate-900/40 transition"
                  >
                    <td className="py-3 px-4 font-semibold text-white">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: res.profile.color }}
                        />
                        <span>{res.profile.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">
                      {formatCurrency(res.monthlyExpenseToday)}/mo
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-300">
                      {formatCurrency(res.annualExpenseToday)}/yr
                    </td>
                    <td
                      className="py-3 px-4 text-right font-mono font-semibold"
                      style={{ color: res.profile.color }}
                    >
                      {formatCurrency(res.fireTargetNumber, true)}
                    </td>
                    <td className="py-3 px-4 text-center font-mono">
                      <button
                        type="button"
                        onClick={() => {
                          setFireExplanationProfileId(res.profile.id);
                          trackEvent('fire_explanation_open', {
                            profile_tier: sanitizeProfileLabel(res.profile.name),
                            fire_reached: res.fireAgeReached !== null,
                            fire_age_bucket: bucketAge(res.fireAgeReached),
                            is_funded: res.depletionAge === null,
                          });
                        }}
                        title="Click to see how FIRE Age was calculated"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-950/90 hover:bg-indigo-900 border border-indigo-500/40 hover:border-indigo-400 text-indigo-200 text-xs font-semibold transition cursor-pointer shadow-sm"
                      >
                        {res.fireAgeReached !== null ? (
                          <span>Age {res.fireAgeReached}</span>
                        ) : (
                          <span className="text-slate-400">Not Reached</span>
                        )}
                        <HelpCircle className="w-3.5 h-3.5 text-indigo-400" />
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-200">
                      {formatCurrency(res.portfolioAtRetirement, true)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-amber-300">
                      {formatCurrency(res.totalLifetimeWithdrawals, true)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-white">
                      {formatCurrency(res.portfolioAtEnd, true)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {isSuccess ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Funded {assumptions.lifeExpectancy}+
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-950/80 border border-rose-500/40 text-rose-300 text-xs font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Depletes Age {res.depletionAge}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* CHART 1: PORTFOLIO TRAJECTORY COMPARISON ACROSS ALL N PROFILES */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-lg [&_svg]:outline-none">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
              Total Portfolio Trajectory Comparison Across All Expenditure Profiles
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Shows how your combined assets compound during working years and draw down after retirement (Age {assumptions.retirementAge}) under each expenditure profile.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !showEventMarkers;
              setShowEventMarkers(next);
              trackEvent('chart_option_change', {
                chart_name: 'portfolio_trajectory',
                option: 'event_markers',
                value: next,
              });
            }}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium transition cursor-pointer shrink-0 ${
              showEventMarkers
                ? 'bg-indigo-950/70 border-indigo-500/50 text-indigo-200'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Toggle vertical markers for retirement, income changes, one-time expenses, expense milestones, and asset unlocks"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>
              Event Markers{groupedKeyEvents.length > 0 ? ` (${groupedKeyEvents.length})` : ''}
            </span>
            <span
              className={`px-1.5 py-0.2 rounded text-[10px] font-bold uppercase ${
                showEventMarkers
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {showEventMarkers ? 'On' : 'Off'}
            </span>
          </button>
        </div>

        {showEventMarkers && presentEventKinds.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mb-3 text-[11px] text-slate-400">
            <span className="font-medium text-slate-300">Markers:</span>
            {presentEventKinds.map((kind) => (
              <span key={kind} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-0.5 inline-block rounded-full"
                  style={{ backgroundColor: EVENT_KIND_META[kind].color }}
                />
                <span>{EVENT_KIND_META[kind].label}</span>
              </span>
            ))}
            <span className="text-slate-500 hidden sm:inline">
              • Hover any marked age for full event details
            </span>
          </div>
        )}

        <div className="h-[380px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={trajectoryData}
              syncId="retirementAgeSync"
              margin={{
                top: showEventMarkers && groupedKeyEvents.length > 0 ? 34 : 14,
                right: 25,
                left: 15,
                bottom: 5,
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
              <XAxis
                dataKey="age"
                stroke={chartAxisColor}
                tick={{ fontSize: 12, fill: chartAxisColor }}
                label={{
                  value: 'Age',
                  position: 'insideBottomRight',
                  offset: -5,
                  fill: chartAxisColor,
                  fontSize: 12,
                }}
              />
              <YAxis
                stroke={chartAxisColor}
                tick={{ fontSize: 12, fill: chartAxisColor }}
                tickFormatter={(v) => formatCurrency(v, true)}
              />
              <Tooltip
                isAnimationActive={false}
                cursor={{ stroke: chartCursorLineColor, strokeWidth: 2 }}
                content={({ active, payload, label }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const ageNum = Number(label);
                  const ageEvents = showEventMarkers ? eventsByAge[ageNum] || [] : [];
                  return (
                    <div
                      className="rounded-xl border px-3 py-2.5 text-xs shadow-xl space-y-2 min-w-[210px]"
                      style={{
                        backgroundColor: tooltipStyle.backgroundColor,
                        borderColor: tooltipStyle.borderColor,
                        color: tooltipStyle.color,
                      }}
                    >
                      <div className="font-semibold border-b border-slate-800 pb-1">
                        Age {label} ({new Date().getFullYear() + (ageNum - assumptions.currentAge)})
                      </div>
                      <div className="space-y-1">
                        {payload.map((entry) => {
                          const prof = profiles.find((p) => p.id === String(entry.dataKey));
                          return (
                            <div
                              key={String(entry.dataKey)}
                              className="flex items-center justify-between gap-4"
                            >
                              <span className="flex items-center gap-1.5">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: String(entry.color || '#6366f1') }}
                                />
                                <span>{prof ? prof.name : String(entry.name)}</span>
                              </span>
                              <span className="font-mono font-semibold">
                                {formatCurrency(Number(entry.value || 0))}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      {ageEvents.length > 0 && (
                        <div className="border-t border-slate-800 pt-1.5 space-y-1">
                          <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                            Key Events
                          </div>
                          {ageEvents.map((ev, idx) => (
                            <div key={idx} className="flex items-start gap-1.5 text-[11px]">
                              <span
                                className="w-2 h-2 rounded-full mt-1 shrink-0"
                                style={{ backgroundColor: ev.color }}
                              />
                              <span>{ev.detail}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <Legend
                formatter={(value) => {
                  const prof = profiles.find((p) => p.id === value);
                  return prof ? prof.name : value;
                }}
              />
              {showEventMarkers &&
                groupedKeyEvents.map((group, idx) => (
                  <ReferenceLine
                    key={`evt-${group.age}`}
                    x={group.age}
                    stroke={group.primaryColor}
                    strokeOpacity={0.75}
                    strokeDasharray={
                      group.events.some((e) => e.kind === 'one-time' || e.kind === 'depletion')
                        ? '2 2'
                        : '4 4'
                    }
                    label={{
                      value: group.pillText,
                      fill: group.primaryColor,
                      fontSize: 10,
                      fontWeight: 600,
                      position: 'top',
                      dy: idx % 2 === 0 ? -14 : 0,
                    }}
                  />
                ))}
              {results.map((res) => (
                <Line
                  key={res.profile.id}
                  type="monotone"
                  dataKey={res.profile.id}
                  name={res.profile.id}
                  stroke={res.profile.color}
                  strokeWidth={3}
                  dot={false}
                  activeDot={{ r: 6 }}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* CHART 2: HOW DRAW IS HAPPENING FROM SOURCES (INCOME + ASSET BUCKETS) */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-lg space-y-5 [&_svg]:outline-none">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-sky-400" />
              How Draw Is Happening From Your Sources (Income Streams + Asset Withdrawals)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {useWithdrawalWeights
                ? `Visualizes year-by-year how annual spending is covered by W2 / other income sources and weighted withdrawals across asset buckets (${enabledAssets
                    .map((a) => `${a.name} ${formatWeightPct(a)}`)
                    .join(' • ')}).`
                : `Visualizes year-by-year how annual spending is covered by W2 / other income sources and sequential withdrawals from each asset bucket (${enabledAssets
                    .map((a, i) => `${i + 1}. ${a.name}`)
                    .join(' → ')}).`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                const next = !showDrawEventMarkers;
                setShowDrawEventMarkers(next);
                trackEvent('chart_option_change', {
                  chart_name: 'source_drawdown',
                  option: 'event_markers',
                  value: next,
                });
              }}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium transition cursor-pointer shrink-0 ${
                showDrawEventMarkers
                  ? 'bg-indigo-950/70 border-indigo-500/50 text-indigo-200'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
              title="Toggle vertical key event markers on source drawdown graphs and ledger"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>
                Key Events
                {drawViewMode === 'detailed'
                  ? activeProfileEvents.grouped.length > 0
                    ? ` (${activeProfileEvents.grouped.length})`
                    : ''
                  : groupedKeyEvents.length > 0
                  ? ` (${groupedKeyEvents.length})`
                  : ''}
              </span>
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] font-bold uppercase ${
                  showDrawEventMarkers
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {showDrawEventMarkers ? 'On' : 'Off'}
              </span>
            </button>

            <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-slate-800">
              <button
                onClick={() => {
                  setDrawViewMode('side-by-side');
                  trackEvent('chart_option_change', {
                    chart_name: 'source_drawdown',
                    option: 'view_mode',
                    value: 'side-by-side',
                  });
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  drawViewMode === 'side-by-side'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Columns className="w-3.5 h-3.5" />
                Compare All Profiles
              </button>
              <button
                onClick={() => {
                  setDrawViewMode('detailed');
                  trackEvent('chart_option_change', {
                    chart_name: 'source_drawdown',
                    option: 'view_mode',
                    value: 'detailed',
                  });
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  drawViewMode === 'detailed'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                Single Profile Deep-Dive
              </button>
            </div>
          </div>
        </div>

        {showDrawEventMarkers && presentEventKinds.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
            <span className="font-medium text-slate-300">Key Events:</span>
            {presentEventKinds.map((kind) => (
              <span key={kind} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-0.5 inline-block rounded-full"
                  style={{ backgroundColor: EVENT_KIND_META[kind].color }}
                />
                <span>{EVENT_KIND_META[kind].label}</span>
              </span>
            ))}
            <span className="text-slate-500 hidden sm:inline">
              • Hover any marked age for event details
            </span>
          </div>
        )}

        {drawViewMode === 'side-by-side' ? (
          <div
            className={`grid grid-cols-1 lg:grid-cols-2 gap-8 ${
              results.length >= 3 ? '2xl:grid-cols-3' : ''
            }`}
          >
            {results.map((res) => {
              const chartData = sourceDrawDataByProfile[res.profile.id] || [];
              const profEvents = keyEventsByProfile[res.profile.id] || {
                grouped: groupedKeyEvents,
                byAge: eventsByAge,
                kinds: presentEventKinds,
              };
              return (
                <div
                  key={res.profile.id}
                  className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: res.profile.color }}
                      />
                      <span className="font-semibold text-sm text-white">
                        {res.profile.name}
                      </span>
                      <span className="text-xs text-slate-400">
                        ({formatCurrency(res.monthlyExpenseToday)}/mo)
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedProfileId(res.profile.id);
                        setDrawViewMode('detailed');
                        trackEvent('chart_option_change', {
                          chart_name: 'source_drawdown',
                          option: 'inspect_ledger',
                          profile_tier: sanitizeProfileLabel(res.profile.name),
                        });
                      }}
                      className="text-xs text-indigo-400 hover:text-indigo-300 cursor-pointer"
                    >
                      Inspect Ledger →
                    </button>
                  </div>

                  <div className="h-[305px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        syncId="retirementAgeSync"
                        margin={{
                          top:
                            showDrawEventMarkers && profEvents.grouped.length > 0
                              ? 28
                              : 10,
                          right: 10,
                          left: 5,
                          bottom: 0,
                        }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
                        <XAxis
                          dataKey="age"
                          stroke={chartAxisColor}
                          tick={{ fontSize: 11, fill: chartAxisColor }}
                        />
                        <YAxis
                          stroke={chartAxisColor}
                          tick={{ fontSize: 11, fill: chartAxisColor }}
                          tickFormatter={(v) => formatCurrency(v, true)}
                        />
                        <Tooltip
                          isAnimationActive={false}
                          cursor={{ fill: chartCursorBarFill }}
                          content={({ active, payload, label }) => {
                            if (!active || !payload || payload.length === 0) return null;
                            const ageNum = Number(label);
                            const ageEvents = showDrawEventMarkers
                              ? profEvents.byAge[ageNum] || []
                              : [];
                            const nonZero = payload.filter(
                              (entry) => Number(entry.value || 0) > 0
                            );
                            const rowsToShow = nonZero.length > 0 ? nonZero : payload.slice(0, 4);
                            return (
                              <div
                                className="rounded-xl border px-3 py-2 text-[11px] shadow-xl space-y-1.5 min-w-[210px]"
                                style={{
                                  backgroundColor: smallTooltipStyle.backgroundColor,
                                  borderColor: smallTooltipStyle.borderColor,
                                  color: smallTooltipStyle.color,
                                }}
                              >
                                <div className="font-semibold border-b border-slate-800 pb-1">
                                  Age {label} ({res.profile.name})
                                </div>
                                <div className="space-y-0.5">
                                  {rowsToShow.map((entry) => (
                                    <div
                                      key={String(entry.dataKey)}
                                      className="flex items-center justify-between gap-3"
                                    >
                                      <span className="flex items-center gap-1.5 truncate">
                                        <span
                                          className="w-2 h-2 rounded-full shrink-0"
                                          style={{
                                            backgroundColor: String(entry.color || '#6366f1'),
                                          }}
                                        />
                                        <span className="truncate">{String(entry.name)}</span>
                                      </span>
                                      <span className="font-mono font-semibold shrink-0">
                                        {formatCurrency(Number(entry.value || 0))}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                                {ageEvents.length > 0 && (
                                  <div className="border-t border-slate-800 pt-1.5 space-y-1">
                                    <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                                      Key Events
                                    </div>
                                    {ageEvents.map((ev, idx) => (
                                      <div key={idx} className="flex items-start gap-1.5">
                                        <span
                                          className="w-2 h-2 rounded-full mt-1 shrink-0"
                                          style={{ backgroundColor: ev.color }}
                                        />
                                        <span>{ev.detail}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        {showDrawEventMarkers &&
                          profEvents.grouped.map((group, idx) => (
                            <ReferenceLine
                              key={`draw-evt-${res.profile.id}-${group.age}`}
                              x={group.age}
                              stroke={group.primaryColor}
                              strokeOpacity={0.75}
                              strokeDasharray={
                                group.events.some(
                                  (e) => e.kind === 'one-time' || e.kind === 'depletion'
                                )
                                  ? '2 2'
                                  : '3 3'
                              }
                              label={{
                                value: group.pillText,
                                fill: group.primaryColor,
                                fontSize: 9,
                                fontWeight: 600,
                                position: 'top',
                                dy: idx % 2 === 0 ? -12 : 0,
                              }}
                            />
                          ))}
                        {enabledIncomes.map((inc) => (
                          <Bar
                            key={`inc_${inc.id}`}
                            dataKey={`inc_${inc.id}`}
                            name={`Income: ${inc.name}`}
                            stackId="draw"
                            fill={inc.color}
                            isAnimationActive={false}
                          />
                        ))}
                        {enabledAssets.map((asset, i) => (
                          <Bar
                            key={`asset_${asset.id}`}
                            dataKey={`asset_${asset.id}`}
                            name={getAssetDrawLabel(asset, i, 'Draw')}
                            stackId="draw"
                            fill={asset.color}
                            isAnimationActive={false}
                          />
                        ))}
                        <Bar
                          dataKey="unfundedDeficit"
                          name="Unfunded Deficit"
                          stackId="draw"
                          fill="#ef4444"
                          isAnimationActive={false}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Profile Selector Tabs for Detailed View */}
            <div className="flex flex-wrap items-center gap-2">
              {results.map((res) => (
                <button
                  key={res.profile.id}
                  onClick={() => {
                    setSelectedProfileId(res.profile.id);
                    trackEvent('chart_profile_select', {
                      chart_name: 'source_drawdown',
                      profile_tier: sanitizeProfileLabel(res.profile.name),
                    });
                  }}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    activeResult?.profile.id === res.profile.id
                      ? 'bg-slate-800 text-white border-indigo-500'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: res.profile.color }}
                  />
                  {res.profile.name} ({formatCurrency(res.monthlyExpenseToday)}/mo)
                </button>
              ))}
            </div>

            {activeResult && (
              <>
                <div className="h-[380px] w-full p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={sourceDrawDataByProfile[activeResult.profile.id] || []}
                      syncId="retirementAgeSync"
                      margin={{
                        top:
                          showDrawEventMarkers && activeProfileEvents.grouped.length > 0
                            ? 34
                            : 12,
                        right: 20,
                        left: 10,
                        bottom: 5,
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
                      <XAxis dataKey="age" stroke={chartAxisColor} tick={{ fontSize: 12, fill: chartAxisColor }} />
                      <YAxis
                        stroke={chartAxisColor}
                        tick={{ fontSize: 12, fill: chartAxisColor }}
                        tickFormatter={(v) => formatCurrency(v, true)}
                      />
                      <Tooltip
                        isAnimationActive={false}
                        cursor={{ fill: chartCursorBarFill }}
                        content={({ active, payload, label }) => {
                          if (!active || !payload || payload.length === 0) return null;
                          const ageNum = Number(label);
                          const ageEvents = showDrawEventMarkers
                            ? activeProfileEvents.byAge[ageNum] || []
                            : [];
                          const nonZero = payload.filter(
                            (entry) => Number(entry.value || 0) > 0
                          );
                          const rowsToShow = nonZero.length > 0 ? nonZero : payload.slice(0, 4);
                          return (
                            <div
                              className="rounded-xl border px-3 py-2.5 text-xs shadow-xl space-y-2 min-w-[230px]"
                              style={{
                                backgroundColor: tooltipStyle.backgroundColor,
                                borderColor: tooltipStyle.borderColor,
                                color: tooltipStyle.color,
                              }}
                            >
                              <div className="font-semibold border-b border-slate-800 pb-1">
                                Age {label} ({activeResult.profile.name})
                              </div>
                              <div className="space-y-1">
                                {rowsToShow.map((entry) => (
                                  <div
                                    key={String(entry.dataKey)}
                                    className="flex items-center justify-between gap-4"
                                  >
                                    <span className="flex items-center gap-1.5">
                                      <span
                                        className="w-2 h-2 rounded-full shrink-0"
                                        style={{
                                          backgroundColor: String(entry.color || '#6366f1'),
                                        }}
                                      />
                                      <span>{String(entry.name)}</span>
                                    </span>
                                    <span className="font-mono font-semibold">
                                      {formatCurrency(Number(entry.value || 0))}
                                    </span>
                                  </div>
                                ))}
                              </div>
                              {ageEvents.length > 0 && (
                                <div className="border-t border-slate-800 pt-1.5 space-y-1">
                                  <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                                    Key Events
                                  </div>
                                  {ageEvents.map((ev, idx) => (
                                    <div key={idx} className="flex items-start gap-1.5 text-[11px]">
                                      <span
                                        className="w-2 h-2 rounded-full mt-1 shrink-0"
                                        style={{ backgroundColor: ev.color }}
                                      />
                                      <span>{ev.detail}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        }}
                      />
                      <Legend />
                      {showDrawEventMarkers &&
                        activeProfileEvents.grouped.map((group, idx) => (
                          <ReferenceLine
                            key={`deep-draw-evt-${group.age}`}
                            x={group.age}
                            stroke={group.primaryColor}
                            strokeOpacity={0.75}
                            strokeDasharray={
                              group.events.some(
                                (e) => e.kind === 'one-time' || e.kind === 'depletion'
                              )
                                ? '2 2'
                                : '4 4'
                            }
                            label={{
                              value: group.pillText,
                              fill: group.primaryColor,
                              fontSize: 10,
                              fontWeight: 600,
                              position: 'top',
                              dy: idx % 2 === 0 ? -14 : 0,
                            }}
                          />
                        ))}
                      {enabledIncomes.map((inc) => (
                        <Bar
                          key={`inc_${inc.id}`}
                          dataKey={`inc_${inc.id}`}
                          name={`Income: ${inc.name}`}
                          stackId="draw"
                          fill={inc.color}
                          isAnimationActive={false}
                        />
                      ))}
                      {enabledAssets.map((asset, i) => (
                        <Bar
                          key={`asset_${asset.id}`}
                          dataKey={`asset_${asset.id}`}
                          name={getAssetDrawLabel(asset, i, 'Draw')}
                          stackId="draw"
                          fill={asset.color}
                          isAnimationActive={false}
                        />
                      ))}
                      <Bar
                        dataKey="unfundedDeficit"
                        name="Unfunded Deficit"
                        stackId="draw"
                        fill="#ef4444"
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Year-by-Year Source Drawdown Table */}
                <div className="overflow-x-auto max-h-[340px] rounded-xl border border-slate-800 bg-slate-950/80">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-900 border-b border-slate-800 text-[11px] uppercase text-slate-400">
                      <tr>
                        <th className="py-2.5 px-3">Age</th>
                        <th className="py-2.5 px-3 text-right">Annual Spend</th>
                        {enabledIncomes.map((inc) => (
                          <th
                            key={inc.id}
                            className="py-2.5 px-3 text-right"
                            style={{ color: inc.color }}
                          >
                            Income: {inc.name}
                          </th>
                        ))}
                        {enabledAssets.map((a, idx) => (
                          <th
                            key={a.id}
                            className="py-2.5 px-3 text-right"
                            style={{ color: a.color }}
                          >
                            {getAssetDrawLabel(a, idx, 'Draw')}
                          </th>
                        ))}
                        <th className="py-2.5 px-3 text-right">Withdraw Tax</th>
                        <th className="py-2.5 px-3 text-right">Ending Portfolio</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono">
                      {activeResult.timeline.map((pt) => {
                        const rowEvents = showDrawEventMarkers
                          ? activeProfileEvents.byAge[pt.age] || []
                          : [];
                        return (
                          <tr
                            key={pt.age}
                            className={`transition ${
                              pt.age === assumptions.retirementAge
                                ? 'bg-indigo-950/30 hover:bg-cyan-950/40'
                                : 'hover:bg-cyan-950/40'
                            }`}
                          >
                            <td className="py-2 px-3 font-semibold text-white">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span>{pt.age}</span>
                                {rowEvents.map((ev, i) => (
                                  <span
                                    key={i}
                                    title={ev.detail}
                                    className="px-1.5 py-0.2 rounded text-[10px] font-sans font-semibold border whitespace-nowrap"
                                    style={{
                                      color: ev.color,
                                      borderColor: `${ev.color}55`,
                                      backgroundColor: `${ev.color}18`,
                                    }}
                                  >
                                    {ev.shortLabel}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="py-2 px-3 text-right text-slate-200">
                              {formatCurrency(pt.annualExpense)}
                            </td>
                            {enabledIncomes.map((inc) => (
                              <td
                                key={inc.id}
                                className="py-2 px-3 text-right text-sky-300"
                              >
                                {(pt.incomeBySource[inc.id] || 0) > 0
                                  ? formatCurrency(pt.incomeBySource[inc.id])
                                  : '—'}
                              </td>
                            ))}
                            {enabledAssets.map((a) => (
                              <td
                                key={a.id}
                                className="py-2 px-3 text-right text-slate-300"
                              >
                                {pt.assetWithdrawals[a.id] > 0
                                  ? formatCurrency(pt.assetWithdrawals[a.id])
                                  : '—'}
                              </td>
                            ))}
                            <td className="py-2 px-3 text-right text-amber-400/80">
                              {pt.withdrawalTaxes > 0
                                ? formatCurrency(pt.withdrawalTaxes)
                                : '—'}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold text-emerald-400">
                              {formatCurrency(pt.totalPortfolioEnd)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* CHART 3: ASSET BUCKET BALANCES OVER TIME ($ + 100% STACKED MIX + KEY EVENTS) */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-lg space-y-5 [&_svg]:outline-none">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <PieChart className="w-5 h-5 text-purple-400" />
              Asset Bucket Balances Over Time
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {useWithdrawalWeights
                ? 'Track dollar balances and 100% stacked asset allocation share over time as buckets grow and draw down proportionally by withdrawal weights.'
                : 'Track dollar balances and 100% stacked asset allocation share over time as buckets grow and deplete in priority order.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={activeProfileId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedProfileId(nextId);
                const prof = profiles.find((p) => p.id === nextId);
                trackEvent('chart_profile_select', {
                  chart_name: 'asset_buckets',
                  profile_tier: sanitizeProfileLabel(prof?.name),
                });
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-medium text-white focus:border-indigo-500 focus:outline-none"
            >
              {results.map((r) => (
                <option key={r.profile.id} value={r.profile.id}>
                  Profile: {r.profile.name}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setAssetChartMode('both');
                  trackEvent('chart_option_change', {
                    chart_name: 'asset_buckets',
                    option: 'display_mode',
                    value: 'both',
                  });
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  assetChartMode === 'both'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Side-by-Side
              </button>
              <button
                type="button"
                onClick={() => {
                  setAssetChartMode('dollars');
                  trackEvent('chart_option_change', {
                    chart_name: 'asset_buckets',
                    option: 'display_mode',
                    value: 'dollars',
                  });
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  assetChartMode === 'dollars'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Balances ({currencySymbol})
              </button>
              <button
                type="button"
                onClick={() => {
                  setAssetChartMode('percent');
                  trackEvent('chart_option_change', {
                    chart_name: 'asset_buckets',
                    option: 'display_mode',
                    value: 'percent',
                  });
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  assetChartMode === 'percent'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                100% Mix
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !showAssetEventMarkers;
                setShowAssetEventMarkers(next);
                trackEvent('chart_option_change', {
                  chart_name: 'asset_buckets',
                  option: 'event_markers',
                  value: next,
                });
              }}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium transition cursor-pointer shrink-0 ${
                showAssetEventMarkers
                  ? 'bg-indigo-950/70 border-indigo-500/50 text-indigo-200'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
              title="Toggle vertical key event markers on both asset balance and 100% mix graphs"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>
                Key Events
                {activeProfileEvents.grouped.length > 0
                  ? ` (${activeProfileEvents.grouped.length})`
                  : ''}
              </span>
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] font-bold uppercase ${
                  showAssetEventMarkers
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {showAssetEventMarkers ? 'On' : 'Off'}
              </span>
            </button>
          </div>
        </div>

        {showAssetEventMarkers && activeProfileEvents.kinds.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
            <span className="font-medium text-slate-300">Key Events:</span>
            {activeProfileEvents.kinds.map((kind) => (
              <span key={kind} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-0.5 inline-block rounded-full"
                  style={{ backgroundColor: EVENT_KIND_META[kind].color }}
                />
                <span>{EVENT_KIND_META[kind].label}</span>
              </span>
            ))}
            <span className="text-slate-500 hidden sm:inline">
              • Hover any marked age for event details
            </span>
          </div>
        )}

        {activeResult && (
          <div
            className={`grid grid-cols-1 gap-8 ${
              assetChartMode === 'both' ? 'lg:grid-cols-2' : ''
            }`}
          >
            {/* 3A: Portfolio Balances Stacked Area */}
            {(assetChartMode === 'both' || assetChartMode === 'dollars') && (
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    Portfolio Balances ({currencySymbol}) — {activeResult.profile.name}
                  </span>
                  <span className="text-slate-400">
                    {assumptions.showRealDollars
                      ? `Today's Real ${currencySymbol}`
                      : `Nominal ${currencySymbol}`}
                  </span>
                </div>
                <div className="h-[340px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={assetBalanceDataByProfile[activeResult.profile.id] || []}
                      syncId="retirementAgeSync"
                      margin={{
                        top:
                          showAssetEventMarkers && activeProfileEvents.grouped.length > 0
                            ? 32
                            : 12,
                        right: 15,
                        left: 5,
                        bottom: 0,
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
                      <XAxis
                        dataKey="age"
                        stroke={chartAxisColor}
                        tick={{ fontSize: 11, fill: chartAxisColor }}
                      />
                      <YAxis
                        stroke={chartAxisColor}
                        tick={{ fontSize: 11, fill: chartAxisColor }}
                        tickFormatter={(v) => formatCurrency(v, true)}
                      />
                      <Tooltip
                        isAnimationActive={false}
                        cursor={{ stroke: chartCursorLineColor, strokeWidth: 2 }}
                        content={({ active, payload, label }) => {
                          if (!active || !payload || payload.length === 0) return null;
                          const ageNum = Number(label);
                          const ageEvents = showAssetEventMarkers
                            ? activeProfileEvents.byAge[ageNum] || []
                            : [];
                          const total = payload.reduce(
                            (s, e) => s + Number(e.value || 0),
                            0
                          );
                          return (
                            <div
                              className="rounded-xl border px-3 py-2.5 text-xs shadow-xl space-y-2 min-w-[230px]"
                              style={{
                                backgroundColor: tooltipStyle.backgroundColor,
                                borderColor: tooltipStyle.borderColor,
                                color: tooltipStyle.color,
                              }}
                            >
                              <div className="flex items-center justify-between gap-4 font-semibold border-b border-slate-800 pb-1">
                                <span>
                                  Age {label} ({activeResult.profile.name})
                                </span>
                                <span className="font-mono text-emerald-400">
                                  {formatCurrency(total)}
                                </span>
                              </div>
                              <div className="space-y-1">
                                {payload.map((entry) => {
                                  const val = Number(entry.value || 0);
                                  const pct = total > 0 ? (val / total) * 100 : 0;
                                  return (
                                    <div
                                      key={String(entry.dataKey)}
                                      className="flex items-center justify-between gap-4"
                                    >
                                      <span className="flex items-center gap-1.5">
                                        <span
                                          className="w-2 h-2 rounded-full shrink-0"
                                          style={{
                                            backgroundColor: String(entry.color || '#6366f1'),
                                          }}
                                        />
                                        <span>{String(entry.name)}</span>
                                      </span>
                                      <span className="font-mono font-semibold">
                                        {formatCurrency(val)}{' '}
                                        <span className="text-slate-400 font-normal">
                                          ({pct.toFixed(1)}%)
                                        </span>
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                              {ageEvents.length > 0 && (
                                <div className="border-t border-slate-800 pt-1.5 space-y-1">
                                  <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                                    Key Events
                                  </div>
                                  {ageEvents.map((ev, idx) => (
                                    <div key={idx} className="flex items-start gap-1.5 text-[11px]">
                                      <span
                                        className="w-2 h-2 rounded-full mt-1 shrink-0"
                                        style={{ backgroundColor: ev.color }}
                                      />
                                      <span>{ev.detail}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      {showAssetEventMarkers &&
                        activeProfileEvents.grouped.map((group, idx) => (
                          <ReferenceLine
                            key={`asset-bal-evt-${group.age}`}
                            x={group.age}
                            stroke={group.primaryColor}
                            strokeOpacity={0.75}
                            strokeDasharray={
                              group.events.some(
                                (e) => e.kind === 'one-time' || e.kind === 'depletion'
                              )
                                ? '2 2'
                                : '3 3'
                            }
                            label={{
                              value: group.pillText,
                              fill: group.primaryColor,
                              fontSize: 9,
                              fontWeight: 600,
                              position: 'top',
                              dy: idx % 2 === 0 ? -12 : 0,
                            }}
                          />
                        ))}
                      {enabledAssets.map((asset) => (
                        <Area
                          key={`bal_${asset.id}`}
                          type="monotone"
                          dataKey={`bal_${asset.id}`}
                          name={asset.name}
                          stackId="1"
                          stroke={asset.color}
                          fill={asset.color}
                          fillOpacity={0.55}
                          isAnimationActive={false}
                        />
                      ))}
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* 3B: 100% Stacked Asset Composition Share Over Time */}
            {(assetChartMode === 'both' || assetChartMode === 'percent') && (
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    Asset Mix Composition (100% Stacked) — {activeResult.profile.name}
                  </span>
                  <span className="text-slate-400">
                    Share of Total Portfolio (%)
                  </span>
                </div>
                <div className="h-[340px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={assetMixPercentDataByProfile[activeResult.profile.id] || []}
                      syncId="retirementAgeSync"
                      margin={{
                        top:
                          showAssetEventMarkers && activeProfileEvents.grouped.length > 0
                            ? 32
                            : 12,
                        right: 15,
                        left: 5,
                        bottom: 0,
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
                      <XAxis
                        dataKey="age"
                        stroke={chartAxisColor}
                        tick={{ fontSize: 11, fill: chartAxisColor }}
                      />
                      <YAxis
                        stroke={chartAxisColor}
                        tick={{ fontSize: 11, fill: chartAxisColor }}
                        domain={[0, 100]}
                        ticks={[0, 25, 50, 75, 100]}
                        tickFormatter={(v) => `${v}%`}
                      />
                      <Tooltip
                        isAnimationActive={false}
                        cursor={{ stroke: chartCursorLineColor, strokeWidth: 2 }}
                        content={({ active, payload, label }) => {
                          if (!active || !payload || payload.length === 0) return null;
                          const ageNum = Number(label);
                          const ageEvents = showAssetEventMarkers
                            ? activeProfileEvents.byAge[ageNum] || []
                            : [];
                          const row = payload[0]?.payload as Record<string, number> | undefined;
                          const totalBal = Number(row?.totalBalance || 0);
                          return (
                            <div
                              className="rounded-xl border px-3 py-2.5 text-xs shadow-xl space-y-2 min-w-[240px]"
                              style={{
                                backgroundColor: tooltipStyle.backgroundColor,
                                borderColor: tooltipStyle.borderColor,
                                color: tooltipStyle.color,
                              }}
                            >
                              <div className="flex items-center justify-between gap-4 font-semibold border-b border-slate-800 pb-1">
                                <span>
                                  Age {label} ({activeResult.profile.name})
                                </span>
                                <span className="font-mono text-emerald-400">
                                  100% ({formatCurrency(totalBal)})
                                </span>
                              </div>
                              <div className="space-y-1">
                                {enabledAssets.map((asset) => {
                                  const pct = Number(row?.[`pct_${asset.id}`] || 0);
                                  const bal = Number(row?.[`bal_${asset.id}`] || 0);
                                  return (
                                    <div
                                      key={asset.id}
                                      className="flex items-center justify-between gap-4"
                                    >
                                      <span className="flex items-center gap-1.5">
                                        <span
                                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                                          style={{ backgroundColor: asset.color }}
                                        />
                                        <span>{asset.name}</span>
                                      </span>
                                      <span className="font-mono font-semibold">
                                        {pct.toFixed(1)}%{' '}
                                        <span className="text-slate-400 font-normal">
                                          ({formatCurrency(bal)})
                                        </span>
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                              {ageEvents.length > 0 && (
                                <div className="border-t border-slate-800 pt-1.5 space-y-1">
                                  <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                                    Key Events
                                  </div>
                                  {ageEvents.map((ev, idx) => (
                                    <div key={idx} className="flex items-start gap-1.5 text-[11px]">
                                      <span
                                        className="w-2 h-2 rounded-full mt-1 shrink-0"
                                        style={{ backgroundColor: ev.color }}
                                      />
                                      <span>{ev.detail}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      {showAssetEventMarkers &&
                        activeProfileEvents.grouped.map((group, idx) => (
                          <ReferenceLine
                            key={`asset-mix-evt-${group.age}`}
                            x={group.age}
                            stroke={group.primaryColor}
                            strokeOpacity={0.85}
                            strokeDasharray={
                              group.events.some(
                                (e) => e.kind === 'one-time' || e.kind === 'depletion'
                              )
                                ? '2 2'
                                : '3 3'
                            }
                            label={{
                              value: group.pillText,
                              fill: group.primaryColor,
                              fontSize: 9,
                              fontWeight: 600,
                              position: 'top',
                              dy: idx % 2 === 0 ? -12 : 0,
                            }}
                          />
                        ))}
                      {enabledAssets.map((asset) => (
                        <Area
                          key={`pct_${asset.id}`}
                          type="monotone"
                          dataKey={`pct_${asset.id}`}
                          name={asset.name}
                          stackId="mix100"
                          stroke={asset.color}
                          strokeWidth={1.5}
                          fill={asset.color}
                          fillOpacity={0.78}
                          isAnimationActive={false}
                        />
                      ))}
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* CHART 4: CUMULATIVE LIFETIME FUNDING BY SOURCE ACROSS PROFILES */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-lg space-y-4 [&_svg]:outline-none">
        <div>
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-amber-400" />
            Cumulative Lifetime Funding by Source Across Profiles
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Compares total lifetime dollars drawn from each income stream and asset bucket from Age {assumptions.currentAge} to {assumptions.lifeExpectancy}.
          </p>
        </div>

        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={lifetimeSourceComparisonData}
              margin={{ top: 10, right: 15, left: 5, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
              <XAxis
                dataKey="profileName"
                stroke={chartAxisColor}
                tick={{ fontSize: 12, fill: chartAxisColor }}
              />
              <YAxis
                stroke={chartAxisColor}
                tick={{ fontSize: 11, fill: chartAxisColor }}
                tickFormatter={(v) => formatCurrency(v, true)}
              />
              <Tooltip
                isAnimationActive={false}
                contentStyle={tooltipStyle}
                formatter={(val: number, name: string) => [
                  formatCurrency(val),
                  name,
                ]}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              {enabledIncomes.map((inc) => (
                <Bar
                  key={`inc_${inc.id}`}
                  dataKey={`inc_${inc.id}`}
                  name={`Income: ${inc.name}`}
                  stackId="lifetime"
                  fill={inc.color}
                  isAnimationActive={false}
                />
              ))}
              {enabledAssets.map((asset, i) => (
                <Bar
                  key={`asset_${asset.id}`}
                  dataKey={`asset_${asset.id}`}
                  name={getAssetDrawLabel(asset, i, 'Asset')}
                  stackId="lifetime"
                  fill={asset.color}
                  isAnimationActive={false}
                />
              ))}
              <Bar
                dataKey="unfundedDeficit"
                name="Unfunded Deficit"
                stackId="lifetime"
                fill="#ef4444"
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* CHART 5: MONTHLY EXPENSE BREAKDOWN BY BASE CATEGORY ACROSS PROFILES */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-lg space-y-4 [&_svg]:outline-none">
        <div>
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-400" />
            Monthly Expense Breakdown by Base Category Across Profiles
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Direct category-level comparison across {profiles.map((p) => p.name).join(', ')}.
          </p>
        </div>

        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={categoryComparisonData}
              margin={{ top: 10, right: 20, left: 5, bottom: 25 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
              <XAxis
                dataKey="category"
                stroke={chartAxisColor}
                tick={{ fontSize: 11, fill: chartAxisColor }}
                angle={-25}
                textAnchor="end"
                height={55}
              />
              <YAxis
                stroke={chartAxisColor}
                tick={{ fontSize: 11, fill: chartAxisColor }}
                tickFormatter={(v) => formatCurrency(v)}
              />
              <Tooltip
                isAnimationActive={false}
                contentStyle={tooltipStyle}
                formatter={(val: number, name: string) => {
                  const prof = profiles.find((p) => p.id === name);
                  return [`${formatCurrency(val)}/mo`, prof ? prof.name : name];
                }}
              />
              <Legend
                formatter={(value) => {
                  const prof = profiles.find((p) => p.id === value);
                  return prof ? prof.name : value;
                }}
              />
              {profiles.map((prof) => (
                <Bar
                  key={prof.id}
                  dataKey={prof.id}
                  name={prof.id}
                  fill={prof.color}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* CHART 6: STACKED EXPENSE CATEGORY CONTRIBUTION OVER TIME (WITH LIVE & ONE-TIME EVENTS OVERLAY) */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-lg space-y-5 [&_svg]:outline-none">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-emerald-400" />
              Expense Category Contribution Over Time (Stacked)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Stacked year-by-year contribution of each expense base category from Age {assumptions.currentAge} to {assumptions.lifeExpectancy} ({assumptions.showRealDollars ? `Today's Real ${currencySymbol}` : `Nominal ${currencySymbol}`}), with optional life/key event markers and one-time lump-sum expense overlay.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={activeProfileId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedProfileId(nextId);
                const prof = profiles.find((p) => p.id === nextId);
                trackEvent('chart_profile_select', {
                  chart_name: 'expense_over_time',
                  profile_tier: sanitizeProfileLabel(prof?.name),
                });
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-medium text-white focus:border-indigo-500 focus:outline-none"
            >
              {results.map((r) => (
                <option key={r.profile.id} value={r.profile.id}>
                  Profile: {r.profile.name}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setExpenseTimeScale('dollars');
                  trackEvent('chart_option_change', {
                    chart_name: 'expense_over_time',
                    option: 'scale',
                    value: 'dollars',
                  });
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  expenseTimeScale === 'dollars'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Annual ({currencySymbol}/yr)
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpenseTimeScale('percent');
                  trackEvent('chart_option_change', {
                    chart_name: 'expense_over_time',
                    option: 'scale',
                    value: 'percent',
                  });
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  expenseTimeScale === 'percent'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                100% Share
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !showExpenseLiveEvents;
                setShowExpenseLiveEvents(next);
                trackEvent('chart_option_change', {
                  chart_name: 'expense_over_time',
                  option: 'live_events',
                  value: next,
                });
              }}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium transition cursor-pointer shrink-0 ${
                showExpenseLiveEvents
                  ? 'bg-indigo-950/70 border-indigo-500/50 text-indigo-200'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
              title="Toggle vertical markers for life & key events (retirement, income changes, recurring expense milestones, asset unlocks)"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Live / Key Events</span>
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] font-bold uppercase ${
                  showExpenseLiveEvents
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {showExpenseLiveEvents ? 'On' : 'Off'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !showExpenseOneTimeOverlay;
                setShowExpenseOneTimeOverlay(next);
                trackEvent('chart_option_change', {
                  chart_name: 'expense_over_time',
                  option: 'one_time_overlay',
                  value: next,
                });
              }}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium transition cursor-pointer shrink-0 ${
                showExpenseOneTimeOverlay
                  ? 'bg-rose-950/70 border-rose-500/50 text-rose-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
              title="Toggle overlay of one-time lump-sum expenses (e.g. Kids College, Wedding) on top of recurring categories"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>One-Time Events</span>
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] font-bold uppercase ${
                  showExpenseOneTimeOverlay
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {showExpenseOneTimeOverlay ? 'On' : 'Off'}
              </span>
            </button>
          </div>
        </div>

        {expenseChartEvents.kinds.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
            <span className="font-medium text-slate-300">Overlays Active:</span>
            {expenseChartEvents.kinds.map((kind) => (
              <span key={kind} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-0.5 inline-block rounded-full"
                  style={{ backgroundColor: EVENT_KIND_META[kind].color }}
                />
                <span>{EVENT_KIND_META[kind].label}</span>
              </span>
            ))}
            {showExpenseOneTimeOverlay && hasAnyOneTimeExpense && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 inline-block rounded-sm"
                  style={{ backgroundColor: ONE_TIME_OVERLAY_COLOR }}
                />
                <span>One-Time Lump-Sum Bar</span>
              </span>
            )}
          </div>
        )}

        {activeResult && (
          <div className="h-[400px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={
                  expenseTimeScale === 'percent'
                    ? expenseTimelinePctByProfile[activeResult.profile.id] || []
                    : expenseTimelineDollarsByProfile[activeResult.profile.id] || []
                }
                syncId="retirementAgeSync"
                barCategoryGap="4%"
                margin={{
                  top: expenseChartEvents.grouped.length > 0 ? 34 : 12,
                  right: 20,
                  left: 10,
                  bottom: 5,
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
                <XAxis
                  dataKey="age"
                  stroke={chartAxisColor}
                  tick={{ fontSize: 11, fill: chartAxisColor }}
                />
                <YAxis
                  stroke={chartAxisColor}
                  tick={{ fontSize: 11, fill: chartAxisColor }}
                  domain={expenseTimeScale === 'percent' ? [0, 100] : ['auto', 'auto']}
                  ticks={expenseTimeScale === 'percent' ? [0, 25, 50, 75, 100] : undefined}
                  tickFormatter={(v) =>
                    expenseTimeScale === 'percent' ? `${v}%` : formatCurrency(v, true)
                  }
                />
                <Tooltip
                  isAnimationActive={false}
                  cursor={{ fill: chartCursorBarFill }}
                  content={({ active, payload, label }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const ageNum = Number(label);
                    const row = payload[0]?.payload as Record<string, number> | undefined;
                    const totalActive = Number(row?.activeTotal || 0);
                    const ageEvents = expenseChartEvents.byAge[ageNum] || [];
                    const ageOneTimes =
                      showExpenseOneTimeOverlay
                        ? oneTimeDetailsByProfileAge[activeResult.profile.id]?.[ageNum] || []
                        : [];

                    const activeCatRows = expenseCategoriesMeta
                      .map((c) => {
                        const rawAmt =
                          expenseTimeScale === 'percent'
                            ? Number(row?.[`raw_${c.key}`] || 0)
                            : Number(row?.[c.key] || 0);
                        const pct =
                          expenseTimeScale === 'percent'
                            ? Number(row?.[c.key] || 0)
                            : totalActive > 0
                            ? (rawAmt / totalActive) * 100
                            : 0;
                        return { ...c, rawAmt, pct };
                      })
                      .filter((c) => c.rawAmt > 0)
                      .sort((a, b) => b.rawAmt - a.rawAmt);

                    const oneTimeAmt =
                      expenseTimeScale === 'percent'
                        ? Number(row?.raw_oneTimeTotal || 0)
                        : Number(row?.oneTimeTotal || 0);
                    const oneTimePct =
                      expenseTimeScale === 'percent'
                        ? Number(row?.oneTimeTotal || 0)
                        : totalActive > 0
                        ? (oneTimeAmt / totalActive) * 100
                        : 0;

                    return (
                      <div
                        className="rounded-xl border px-3 py-2.5 text-xs shadow-xl space-y-2 min-w-[260px] max-w-[340px]"
                        style={{
                          backgroundColor: tooltipStyle.backgroundColor,
                          borderColor: tooltipStyle.borderColor,
                          color: tooltipStyle.color,
                        }}
                      >
                        <div className="flex items-center justify-between gap-4 font-semibold border-b border-slate-800 pb-1">
                          <span>
                            Age {label} ({activeResult.profile.name})
                          </span>
                          <span className="font-mono text-indigo-400">
                            {formatCurrency(totalActive)}/yr
                          </span>
                        </div>

                        <div className="space-y-1 max-h-[200px] overflow-y-auto pr-1">
                          {showExpenseOneTimeOverlay && oneTimeAmt > 0 && (
                            <div className="flex items-center justify-between gap-3 text-[11px] font-semibold">
                              <span className="flex items-center gap-1.5">
                                <span
                                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                                  style={{ backgroundColor: ONE_TIME_OVERLAY_COLOR }}
                                />
                                <span>One-Time Events</span>
                              </span>
                              <span className="font-mono">
                                {formatCurrency(oneTimeAmt)}{' '}
                                <span className="text-slate-400 font-normal">
                                  ({oneTimePct.toFixed(1)}%)
                                </span>
                              </span>
                            </div>
                          )}
                          {activeCatRows.map((c) => (
                            <div
                              key={c.key}
                              className="flex items-center justify-between gap-3 text-[11px]"
                            >
                              <span className="flex items-center gap-1.5 truncate">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: c.color }}
                                />
                                <span className="truncate">{c.name}</span>
                              </span>
                              <span className="font-mono font-semibold shrink-0">
                                {formatCurrency(c.rawAmt)}{' '}
                                <span className="text-slate-400 font-normal">
                                  ({c.pct.toFixed(1)}%)
                                </span>
                              </span>
                            </div>
                          ))}
                        </div>

                        {ageOneTimes.length > 0 && (
                          <div className="border-t border-slate-800 pt-1.5 space-y-1">
                            <div className="text-[10px] uppercase tracking-wider font-semibold text-rose-400">
                              One-Time Lump Sums
                            </div>
                            {ageOneTimes.map((ot, i) => (
                              <div
                                key={i}
                                className="flex items-center justify-between gap-3 text-[11px]"
                              >
                                <span className="truncate">{ot.name}</span>
                                <span className="font-mono font-semibold text-rose-400 shrink-0">
                                  {formatCurrency(ot.amount)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {ageEvents.length > 0 && (
                          <div className="border-t border-slate-800 pt-1.5 space-y-1">
                            <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                              Key Events
                            </div>
                            {ageEvents.map((ev, idx) => (
                              <div key={idx} className="flex items-start gap-1.5 text-[11px]">
                                <span
                                  className="w-2 h-2 rounded-full mt-1 shrink-0"
                                  style={{ backgroundColor: ev.color }}
                                />
                                <span>{ev.detail}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                {expenseChartEvents.grouped.map((group, idx) => (
                  <ReferenceLine
                    key={`exp-evt-${group.age}`}
                    x={group.age}
                    stroke={group.primaryColor}
                    strokeOpacity={0.8}
                    strokeDasharray={
                      group.events.some(
                        (e) => e.kind === 'one-time' || e.kind === 'depletion'
                      )
                        ? '2 2'
                        : '4 4'
                    }
                    label={{
                      value: group.pillText,
                      fill: group.primaryColor,
                      fontSize: 10,
                      fontWeight: 600,
                      position: 'top',
                      dy: idx % 2 === 0 ? -14 : 0,
                    }}
                  />
                ))}
                {expenseCategoriesMeta.map((cat) => (
                  <Bar
                    key={cat.key}
                    dataKey={cat.key}
                    name={cat.name}
                    stackId="expenseCatTime"
                    fill={cat.color}
                    isAnimationActive={false}
                  />
                ))}
                {showExpenseOneTimeOverlay && hasAnyOneTimeExpense && (
                  <Bar
                    dataKey="oneTimeTotal"
                    name="One-Time Events"
                    stackId="expenseCatTime"
                    fill={ONE_TIME_OVERLAY_COLOR}
                    isAnimationActive={false}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {fireExplanationProfileId && (
        <FireAgeExplanationModal
          result={
            results.find((r) => r.profile.id === fireExplanationProfileId) ||
            results[0]
          }
          allResults={results}
          onSelectProfile={(profileId) => {
            setFireExplanationProfileId(profileId);
            const prof = profiles.find((p) => p.id === profileId);
            trackEvent('fire_explanation_action', {
              action: 'switch_profile',
              profile_tier: sanitizeProfileLabel(prof?.name),
            });
          }}
          assumptions={assumptions}
          initialPortfolio={enabledAssets.reduce((s, a) => s + a.balance, 0)}
          onClose={() => setFireExplanationProfileId(null)}
        />
      )}
    </div>
  );
};
