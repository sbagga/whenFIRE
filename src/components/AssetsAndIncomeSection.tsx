import React from 'react';
import {
  Wallet,
  Briefcase,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  AssetSource,
  AssetAccountType,
  IncomeSource,
  IncomeType,
  PlanAssumptions,
} from '../types';
import { PROFILE_COLOR_PALETTE } from '../defaultData';
import { formatCurrency, computeBalanceBasedWeights } from '../simulation';
import { getCurrencySymbol } from '../currency';
import { FormattedNumberInput } from './FormattedNumberInput';
import {
  trackEvent,
  trackDebouncedEvent,
  bucketCurrency,
  bucketRate,
} from '../analytics';

interface AssetsAndIncomeSectionProps {
  assets: AssetSource[];
  incomes: IncomeSource[];
  assumptions: PlanAssumptions;
  onUpdateAssets: (assets: AssetSource[]) => void;
  onUpdateIncomes: (incomes: IncomeSource[]) => void;
  onUpdateAssumptions: (assumptions: PlanAssumptions) => void;
}

const ASSET_TYPES: AssetAccountType[] = [
  'Cash / HYSA',
  'Taxable Brokerage',
  'Tax-Deferred (401k/IRA)',
  'Tax-Free (Roth)',
  'Real Estate / Other',
];

const INCOME_TYPES: IncomeType[] = [
  'W2',
  'Spouse W2',
  'RSU / Bonus',
  'Self-Employed / 1099',
  'Rental',
  'Social Security / Pension',
  'Passive / Other',
];

export const AssetsAndIncomeSection: React.FC<AssetsAndIncomeSectionProps> = ({
  assets,
  incomes,
  assumptions,
  onUpdateAssets,
  onUpdateIncomes,
  onUpdateAssumptions,
}) => {
  const currency = assumptions.currency;
  const currencySymbol = getCurrencySymbol(currency);

  const sortedAssets = [...assets].sort(
    (a, b) => a.withdrawalPriority - b.withdrawalPriority
  );

  const useWithdrawalWeights = Boolean(assumptions.useWithdrawalWeights);

  const totalEnabledWeight = assets
    .filter((a) => a.enabled)
    .reduce((sum, a) => sum + Math.max(0, Number(a.withdrawalWeight) || 0), 0);

  const totalAssets = assets
    .filter((a) => a.enabled)
    .reduce((sum, a) => sum + a.balance, 0);

  const totalAnnualContributions = assets
    .filter((a) => a.enabled)
    .reduce((sum, a) => sum + a.annualContribution, 0);

  const weightedReturn =
    totalAssets > 0
      ? assets
          .filter((a) => a.enabled)
          .reduce((sum, a) => sum + a.balance * a.expectedReturn, 0) / totalAssets
      : 0;

  const totalGrossIncomeNow = incomes
    .filter(
      (inc) =>
        inc.enabled &&
        assumptions.currentAge >= inc.startAge &&
        assumptions.currentAge <= inc.endAge
    )
    .reduce((sum, inc) => sum + inc.annualAmount, 0);

  const totalNetIncomeNow = incomes
    .filter(
      (inc) =>
        inc.enabled &&
        assumptions.currentAge >= inc.startAge &&
        assumptions.currentAge <= inc.endAge
    )
    .reduce(
      (sum, inc) => sum + inc.annualAmount * (1 - inc.effectiveTaxRate / 100),
      0
    );

  const handleUpdateAsset = (
    id: string,
    field: keyof AssetSource,
    value: unknown
  ) => {
    const target = assets.find((a) => a.id === id);
    onUpdateAssets(
      assets.map((a) => (a.id === id ? { ...a, [field]: value } : a))
    );
    if (field === 'enabled') {
      trackEvent('asset_toggle', {
        asset_type: target?.type || 'unknown',
        enabled: Boolean(value),
      });
    } else if (field === 'type') {
      trackEvent('asset_edit', {
        field: 'type',
        asset_type: String(value),
      });
    } else if (field === 'balance' || field === 'annualContribution') {
      trackDebouncedEvent(`asset_${field}_${id}`, 'asset_edit', {
        field,
        asset_type: target?.type || 'unknown',
        amount_bucket: bucketCurrency(Number(value)),
      });
    } else if (field === 'expectedReturn' || field === 'withdrawalTaxRate') {
      trackDebouncedEvent(`asset_${field}_${id}`, 'asset_edit', {
        field,
        asset_type: target?.type || 'unknown',
        rate_bucket: bucketRate(Number(value)),
      });
    } else if (field === 'withdrawalWeight') {
      trackDebouncedEvent(`asset_weight_${id}`, 'asset_edit', {
        field: 'withdrawalWeight',
        asset_type: target?.type || 'unknown',
      });
    }
  };

  const handleToggleWithdrawalWeights = (checked: boolean) => {
    onUpdateAssumptions({
      ...assumptions,
      useWithdrawalWeights: checked,
    });
    if (checked && totalEnabledWeight <= 0) {
      const defaults = computeBalanceBasedWeights(assets);
      onUpdateAssets(
        assets.map((a) => ({
          ...a,
          withdrawalWeight: defaults[a.id] ?? 0,
        }))
      );
    }
    trackEvent('assumption_change', {
      parameter: 'use_withdrawal_weights',
      enabled: checked,
    });
  };

  const handleMatchBalanceWeights = () => {
    const defaults = computeBalanceBasedWeights(assets);
    onUpdateAssets(
      assets.map((a) => ({
        ...a,
        withdrawalWeight: defaults[a.id] ?? 0,
      }))
    );
    trackEvent('asset_weights_preset', { preset: 'match_balances' });
  };

  const handleEqualWeights = () => {
    const enabledIds = assets.filter((a) => a.enabled).map((a) => a.id);
    if (enabledIds.length === 0) return;
    const perAsset = Number((100 / enabledIds.length).toFixed(1));
    let assigned = 0;
    const weightMap: Record<string, number> = {};
    enabledIds.forEach((id, idx) => {
      if (idx === enabledIds.length - 1) {
        weightMap[id] = Number(Math.max(0, 100 - assigned).toFixed(1));
      } else {
        weightMap[id] = perAsset;
        assigned += perAsset;
      }
    });
    onUpdateAssets(
      assets.map((a) => ({
        ...a,
        withdrawalWeight: a.enabled ? weightMap[a.id] ?? 0 : 0,
      }))
    );
    trackEvent('asset_weights_preset', { preset: 'equal_split' });
  };

  const handleNormalizeWeights = () => {
    if (totalEnabledWeight <= 0) return;
    const positiveEnabled = assets.filter(
      (a) => a.enabled && Math.max(0, Number(a.withdrawalWeight) || 0) > 0
    );
    let assigned = 0;
    const weightMap: Record<string, number> = {};
    positiveEnabled.forEach((asset, idx) => {
      if (idx === positiveEnabled.length - 1) {
        weightMap[asset.id] = Number(Math.max(0, 100 - assigned).toFixed(1));
      } else {
        const scaled = Number(
          (((Number(asset.withdrawalWeight) || 0) / totalEnabledWeight) * 100).toFixed(1)
        );
        weightMap[asset.id] = scaled;
        assigned += scaled;
      }
    });
    onUpdateAssets(
      assets.map((a) => ({
        ...a,
        withdrawalWeight: a.enabled ? weightMap[a.id] ?? 0 : a.withdrawalWeight,
      }))
    );
    trackEvent('asset_weights_preset', { preset: 'normalize_100' });
  };

  const handleMoveAssetPriority = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sortedAssets.length) return;
    const reordered = [...sortedAssets];
    const temp = reordered[index];
    reordered[index] = reordered[targetIdx];
    reordered[targetIdx] = temp;

    const withUpdatedPriorities = reordered.map((asset, idx) => ({
      ...asset,
      withdrawalPriority: idx + 1,
    }));
    onUpdateAssets(withUpdatedPriorities);
    trackEvent('asset_priority_reorder', {
      asset_type: temp.type,
      direction: direction === -1 ? 'up' : 'down',
      new_priority: targetIdx + 1,
    });
  };

  const handleAddAsset = () => {
    const nextPriority = assets.length + 1;
    const color =
      PROFILE_COLOR_PALETTE[(assets.length + 2) % PROFILE_COLOR_PALETTE.length];
    const newAsset: AssetSource = {
      id: `asset-${Date.now()}`,
      name: `Asset Bucket ${nextPriority}`,
      type: 'Taxable Brokerage',
      balance: 250000,
      expectedReturn: 7.0,
      annualContribution: 12000,
      withdrawalPriority: nextPriority,
      withdrawalWeight: 20,
      withdrawalTaxRate: 15,
      minWithdrawalAge: 0,
      enabled: true,
      color,
    };
    onUpdateAssets([...assets, newAsset]);
    trackEvent('asset_add', {
      asset_type: newAsset.type,
      total_assets: assets.length + 1,
    });
  };

  const handleDeleteAsset = (id: string) => {
    const target = assets.find((a) => a.id === id);
    const remaining = assets
      .filter((a) => a.id !== id)
      .sort((a, b) => a.withdrawalPriority - b.withdrawalPriority)
      .map((a, idx) => ({ ...a, withdrawalPriority: idx + 1 }));
    onUpdateAssets(remaining);
    trackEvent('asset_delete', {
      asset_type: target?.type || 'unknown',
      remaining_assets: remaining.length,
    });
  };

  const handleUpdateIncome = (
    id: string,
    field: keyof IncomeSource,
    value: unknown
  ) => {
    const target = incomes.find((inc) => inc.id === id);
    onUpdateIncomes(
      incomes.map((inc) => (inc.id === id ? { ...inc, [field]: value } : inc))
    );
    if (field === 'enabled') {
      trackEvent('income_toggle', {
        income_type: target?.type || 'unknown',
        enabled: Boolean(value),
      });
    } else if (field === 'type') {
      trackEvent('income_edit', {
        field: 'type',
        income_type: String(value),
      });
    } else if (field === 'annualAmount') {
      trackDebouncedEvent(`income_amount_${id}`, 'income_edit', {
        field: 'annualAmount',
        income_type: target?.type || 'unknown',
        amount_bucket: bucketCurrency(Number(value)),
      });
    } else if (field === 'effectiveTaxRate' || field === 'annualGrowthRate') {
      trackDebouncedEvent(`income_${field}_${id}`, 'income_edit', {
        field,
        income_type: target?.type || 'unknown',
        rate_bucket: bucketRate(Number(value)),
      });
    }
  };

  const handleAddIncome = () => {
    const color =
      PROFILE_COLOR_PALETTE[(incomes.length + 4) % PROFILE_COLOR_PALETTE.length];
    const newIncome: IncomeSource = {
      id: `inc-${Date.now()}`,
      name: 'New Income Stream',
      type: 'W2',
      annualAmount: 100000,
      effectiveTaxRate: 24,
      annualGrowthRate: 2.5,
      startAge: assumptions.currentAge,
      endAge: assumptions.retirementAge - 1,
      enabled: true,
      color,
    };
    onUpdateIncomes([...incomes, newIncome]);
    trackEvent('income_add', {
      income_type: newIncome.type,
      total_incomes: incomes.length + 1,
    });
  };

  const handleDeleteIncome = (id: string) => {
    const target = incomes.find((inc) => inc.id === id);
    onUpdateIncomes(incomes.filter((inc) => inc.id !== id));
    trackEvent('income_delete', {
      income_type: target?.type || 'unknown',
      remaining_incomes: incomes.length - 1,
    });
  };

  return (
    <div className="space-y-12">
      {/* ASSETS RELIED ON FOR WITHDRAWALS */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-lg space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Wallet className="w-5 h-5 text-emerald-400" />
              Assets
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {useWithdrawalWeights
                ? 'Configure your investment buckets, expected returns, tax drag on withdrawal, and the withdrawal weights used to draw proportionally across buckets together.'
                : 'Configure your investment buckets, expected returns, tax drag on withdrawal, and the exact priority order in which retirement shortfalls are drawn.'}
            </p>
          </div>
          <button
            onClick={handleAddAsset}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Asset Bucket
          </button>
        </div>

        {/* Asset Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="text-xs text-slate-400">Total Enabled Portfolio</div>
            <div className="text-2xl font-bold text-emerald-400 mt-1">
              {formatCurrency(totalAssets, false, currency)}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="text-xs text-slate-400">Weighted Nominal Return</div>
            <div className="text-2xl font-bold text-indigo-400 mt-1">
              {weightedReturn.toFixed(2)}% / yr
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {(((1 + weightedReturn / 100) / (1 + assumptions.inflationRate / 100) - 1) * 100).toFixed(2)}% real @ {assumptions.inflationRate}% inflation
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="text-xs text-slate-400">
              Scheduled Working Contributions
            </div>
            <div className="text-2xl font-bold text-sky-400 mt-1">
              {formatCurrency(totalAnnualContributions, false, currency)} / yr
            </div>
          </div>
        </div>

        {/* Surplus Income Reinvestment Setting */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 rounded-xl bg-indigo-950/30 border border-indigo-500/30 text-xs text-slate-300">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={assumptions.reinvestSurplusIncome}
              onChange={(e) => {
                const checked = e.target.checked;
                onUpdateAssumptions({
                  ...assumptions,
                  reinvestSurplusIncome: checked,
                });
                trackEvent('assumption_change', {
                  parameter: 'reinvest_surplus_income',
                  enabled: checked,
                });
              }}
              className="rounded border-slate-700 bg-slate-900 text-indigo-600 cursor-pointer"
            />
            <span className="font-medium text-white">
              Automatically invest surplus net income (when net income exceeds expenses + scheduled contributions)
            </span>
          </label>
          {assumptions.reinvestSurplusIncome && (
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Deposit Surplus Into:</span>
              <select
                value={assumptions.surplusTargetAssetId}
                onChange={(e) => {
                  const targetId = e.target.value;
                  const targetAsset = sortedAssets.find((a) => a.id === targetId);
                  onUpdateAssumptions({
                    ...assumptions,
                    surplusTargetAssetId: targetId,
                  });
                  trackEvent('assumption_change', {
                    parameter: 'surplus_target_asset',
                    asset_type: targetAsset?.type || 'unknown',
                  });
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs focus:border-indigo-500 focus:outline-none"
              >
                {sortedAssets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Withdrawal Weights Setting */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 rounded-xl bg-emerald-950/25 border border-emerald-500/30 text-xs text-slate-300">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={useWithdrawalWeights}
              onChange={(e) => handleToggleWithdrawalWeights(e.target.checked)}
              className="mt-0.5 rounded border-slate-700 bg-slate-900 text-emerald-500 cursor-pointer"
            />
            <div>
              <span className="font-medium text-white">
                Add withdrawal weights (draw from all eligible assets together)
              </span>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {useWithdrawalWeights
                  ? 'Withdrawals are split across unlocked asset buckets by their weights instead of draining one bucket at a time. Buckets below Min Age or already depleted are skipped and their share redistributes proportionally.'
                  : 'Currently withdrawing sequentially one asset after another by Draw Order. Check to assign weights and draw across buckets together.'}
              </p>
            </div>
          </label>
          {useWithdrawalWeights && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 font-mono text-[11px]">
                Total Weight:{' '}
                <strong
                  className={
                    totalEnabledWeight > 0 ? 'text-emerald-400' : 'text-amber-400'
                  }
                >
                  {Number(totalEnabledWeight.toFixed(1))}
                </strong>
                {totalEnabledWeight > 0 &&
                  Math.abs(totalEnabledWeight - 100) > 0.05 && (
                    <span className="text-slate-400 font-sans">
                      {' '}
                      (auto-normalized)
                    </span>
                  )}
                {totalEnabledWeight <= 0 && (
                  <span className="text-amber-300 font-sans">
                    {' '}
                    (add positive weights)
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={handleMatchBalanceWeights}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-medium transition cursor-pointer"
                title="Set each enabled bucket's withdrawal weight to match its share of current portfolio balances"
              >
                Match Balances
              </button>
              <button
                type="button"
                onClick={handleEqualWeights}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-medium transition cursor-pointer"
                title="Split withdrawal weights equally across enabled buckets"
              >
                Equal Split
              </button>
              {totalEnabledWeight > 0 &&
                Math.abs(totalEnabledWeight - 100) > 0.05 && (
                  <button
                    type="button"
                    onClick={handleNormalizeWeights}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition cursor-pointer"
                    title="Scale current weights proportionally so they sum to 100"
                  >
                    Normalize to 100%
                  </button>
                )}
            </div>
          )}
        </div>

        {/* Assets Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900/90 border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-3 px-3 text-center w-10">On</th>
                {useWithdrawalWeights ? (
                  <th
                    className="py-3 px-3 text-center min-w-[135px]"
                    title="Relative withdrawal weight for this bucket. Weights are automatically normalized across eligible unlocked buckets."
                  >
                    Draw Weight
                    <div className="text-[9px] font-normal normal-case tracking-normal text-slate-500">
                      Share of draw
                    </div>
                  </th>
                ) : (
                  <th className="py-3 px-3 text-center w-24">Draw Order</th>
                )}
                <th className="py-3 px-3 min-w-[180px]">Asset Bucket Name</th>
                <th className="py-3 px-3 min-w-[160px]">Account Type</th>
                <th className="py-3 px-3 text-right min-w-[140px]">
                  Current Balance ({currencySymbol})
                </th>
                <th
                  className="py-3 px-3 text-right min-w-[145px]"
                  title="Absolute (nominal) annual return before inflation. Real purchasing-power return is calculated after subtracting inflation."
                >
                  Nominal Return (%/yr)
                  <div className="text-[9px] font-normal normal-case tracking-normal text-slate-500">
                    Absolute (incl. inflation)
                  </div>
                </th>
                <th className="py-3 px-3 text-right min-w-[130px]">
                  Annual Contrib ({currencySymbol})
                </th>
                <th className="py-3 px-3 text-right min-w-[115px]">
                  Withdraw Tax (%)
                </th>
                <th className="py-3 px-3 text-right min-w-[110px]">
                  Min Age
                </th>
                <th className="py-3 px-3 text-center w-10">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {sortedAssets.map((asset, idx) => {
                const effectiveWeightPct =
                  asset.enabled && totalEnabledWeight > 0
                    ? ((Math.max(0, Number(asset.withdrawalWeight) || 0) / totalEnabledWeight) * 100)
                    : 0;
                return (
                <tr
                  key={asset.id}
                  className={`transition ${
                    asset.enabled ? 'hover:bg-slate-900/40' : 'opacity-45 bg-slate-950'
                  }`}
                >
                  <td className="py-2.5 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={asset.enabled}
                      onChange={(e) =>
                        handleUpdateAsset(asset.id, 'enabled', e.target.checked)
                      }
                      className="rounded border-slate-700 bg-slate-900 text-emerald-500 cursor-pointer"
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    {useWithdrawalWeights ? (
                      <div className="flex items-center justify-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: asset.color }}
                        />
                        <div className="flex flex-col items-end">
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="1000"
                            aria-label={`Withdrawal weight for ${asset.name}`}
                            value={asset.withdrawalWeight ?? 0}
                            onChange={(e) =>
                              handleUpdateAsset(
                                asset.id,
                                'withdrawalWeight',
                                Math.max(0, Number(e.target.value))
                              )
                            }
                            className="w-20 text-right px-2 py-1 rounded-lg bg-slate-900 border border-emerald-500/40 text-white text-sm font-mono focus:border-emerald-400 focus:outline-none"
                          />
                          <span className="text-[10px] font-mono text-slate-400 mt-0.5">
                            {asset.enabled
                              ? `${effectiveWeightPct.toFixed(effectiveWeightPct % 1 === 0 ? 0 : 1)}% share`
                              : 'disabled'}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center gap-1">
                        <span
                          className="inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold text-slate-950"
                          style={{ backgroundColor: asset.color }}
                        >
                          {idx + 1}
                        </span>
                        <div className="flex flex-col">
                          <button
                            onClick={() => handleMoveAssetPriority(idx, -1)}
                            disabled={idx === 0}
                            className="text-slate-500 hover:text-white disabled:opacity-25 cursor-pointer"
                            title="Draw earlier"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleMoveAssetPriority(idx, 1)}
                            disabled={idx === sortedAssets.length - 1}
                            className="text-slate-500 hover:text-white disabled:opacity-25 cursor-pointer"
                            title="Draw later"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <input
                      type="text"
                      value={asset.name}
                      onChange={(e) =>
                        handleUpdateAsset(asset.id, 'name', e.target.value)
                      }
                      className="w-full bg-transparent text-white font-medium text-sm border-b border-transparent hover:border-slate-700 focus:border-indigo-500 focus:outline-none py-0.5"
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <select
                      value={asset.type}
                      onChange={(e) =>
                        handleUpdateAsset(
                          asset.id,
                          'type',
                          e.target.value as AssetAccountType
                        )
                      }
                      className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                    >
                      {ASSET_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <FormattedNumberInput
                      step={500}
                      min={0}
                      value={asset.balance}
                      onChange={(val) =>
                        handleUpdateAsset(
                          asset.id,
                          'balance',
                          Math.max(0, val)
                        )
                      }
                      title={`Use Up/Down arrow keys to adjust by ${currencySymbol}500`}
                      className="w-32 text-right px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-white text-sm font-mono focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <input
                      type="number"
                      step="0.25"
                      min="-10"
                      max="30"
                      value={asset.expectedReturn}
                      onChange={(e) =>
                        handleUpdateAsset(
                          asset.id,
                          'expectedReturn',
                          Number(e.target.value)
                        )
                      }
                      className="w-20 text-right px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-white text-sm font-mono focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <FormattedNumberInput
                      step={500}
                      min={0}
                      value={asset.annualContribution}
                      onChange={(val) =>
                        handleUpdateAsset(
                          asset.id,
                          'annualContribution',
                          Math.max(0, val)
                        )
                      }
                      title={`Use Up/Down arrow keys to adjust annual contribution by ${currencySymbol}500`}
                      className="w-28 text-right px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-white text-sm font-mono focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="60"
                      value={asset.withdrawalTaxRate}
                      onChange={(e) =>
                        handleUpdateAsset(
                          asset.id,
                          'withdrawalTaxRate',
                          Math.max(0, Number(e.target.value))
                        )
                      }
                      className="w-20 text-right px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-white text-sm font-mono focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="90"
                      value={asset.minWithdrawalAge}
                      onChange={(e) =>
                        handleUpdateAsset(
                          asset.id,
                          'minWithdrawalAge',
                          Math.max(0, Number(e.target.value))
                        )
                      }
                      className="w-20 text-right px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 text-sm font-mono focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <button
                      onClick={() => handleDeleteAsset(asset.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                      title="Delete asset bucket"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* SOURCES OF INCOME (W2 OR OTHERS) */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-lg space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-sky-400" />
              Incomes 
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              (W2, RSU, Rental, Social Security & Others)          </p>
          </div>
          <button
            onClick={handleAddIncome}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-medium transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Income Source
          </button>
        </div>

        {/* Income Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="text-xs text-slate-400">
              Current Gross Income (Age {assumptions.currentAge})
            </div>
            <div className="text-2xl font-bold text-sky-400 mt-1">
              {formatCurrency(totalGrossIncomeNow, false, currency)} / yr
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="text-xs text-slate-400">
              Current After-Tax Net Income
            </div>
            <div className="text-2xl font-bold text-emerald-400 mt-1">
              {formatCurrency(totalNetIncomeNow, false, currency)} / yr
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {formatCurrency(totalNetIncomeNow / 12, false, currency)} / month net
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="text-xs text-slate-400">Registered Income Streams</div>
            <div className="text-2xl font-bold text-white mt-1">
              {incomes.filter((i) => i.enabled).length} Active{' '}
              <span className="text-xs font-normal text-slate-400">
                / {incomes.length} total
              </span>
            </div>
          </div>
        </div>

        {/* Incomes Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900/90 border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-3 px-3 text-center w-10">On</th>
                <th className="py-3 px-3 min-w-[180px]">Income Source Name</th>
                <th className="py-3 px-3 min-w-[150px]">Category / Type</th>
                <th className="py-3 px-3 text-right min-w-[140px]">
                  Gross Annual ({currencySymbol})
                </th>
                <th className="py-3 px-3 text-right min-w-[125px]">
                  Gross Monthly ({currencySymbol})
                </th>
                <th className="py-3 px-3 text-right min-w-[110px]">
                  Tax Rate (%)
                </th>
                <th
                  className="py-3 px-3 text-right min-w-[130px]"
                  title="Real annual growth rate applied on top of inflation."
                >
                  Real Growth (%/yr)
                  <div className="text-[9px] font-normal normal-case tracking-normal text-slate-500">
                    Above inflation
                  </div>
                </th>
                <th className="py-3 px-3 text-center min-w-[100px]">
                  Start Age
                </th>
                <th className="py-3 px-3 text-center min-w-[100px]">
                  End Age
                </th>
                <th className="py-3 px-3 text-center w-10">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {incomes.map((inc) => (
                <tr
                  key={inc.id}
                  className={`transition ${
                    inc.enabled ? 'hover:bg-slate-900/40' : 'opacity-45 bg-slate-950'
                  }`}
                >
                  <td className="py-2.5 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={inc.enabled}
                      onChange={(e) =>
                        handleUpdateIncome(inc.id, 'enabled', e.target.checked)
                      }
                      className="rounded border-slate-700 bg-slate-900 text-sky-500 cursor-pointer"
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: inc.color }}
                      />
                      <input
                        type="text"
                        value={inc.name}
                        onChange={(e) =>
                          handleUpdateIncome(inc.id, 'name', e.target.value)
                        }
                        className="w-full bg-transparent text-white font-medium text-sm border-b border-transparent hover:border-slate-700 focus:border-indigo-500 focus:outline-none py-0.5"
                      />
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <select
                      value={inc.type}
                      onChange={(e) =>
                        handleUpdateIncome(
                          inc.id,
                          'type',
                          e.target.value as IncomeType
                        )
                      }
                      className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                    >
                      {INCOME_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <FormattedNumberInput
                      step={500}
                      min={0}
                      value={inc.annualAmount}
                      onChange={(val) =>
                        handleUpdateIncome(
                          inc.id,
                          'annualAmount',
                          Math.max(0, val)
                        )
                      }
                      title={`Use Up/Down arrow keys to adjust annual income by ${currencySymbol}500`}
                      className="w-32 text-right px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-white text-sm font-mono focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <FormattedNumberInput
                      step={50}
                      min={0}
                      value={Math.round(inc.annualAmount / 12)}
                      onChange={(val) =>
                        handleUpdateIncome(
                          inc.id,
                          'annualAmount',
                          Math.max(0, val * 12)
                        )
                      }
                      title={`Use Up/Down arrow keys to adjust monthly income by ${currencySymbol}50`}
                      className="w-28 text-right px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 text-sm font-mono focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="65"
                      value={inc.effectiveTaxRate}
                      onChange={(e) =>
                        handleUpdateIncome(
                          inc.id,
                          'effectiveTaxRate',
                          Math.max(0, Number(e.target.value))
                        )
                      }
                      className="w-20 text-right px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-white text-sm font-mono focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <input
                      type="number"
                      step="0.25"
                      min="-10"
                      max="25"
                      value={inc.annualGrowthRate}
                      onChange={(e) =>
                        handleUpdateIncome(
                          inc.id,
                          'annualGrowthRate',
                          Number(e.target.value)
                        )
                      }
                      className="w-20 text-right px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-white text-sm font-mono focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <input
                      type="number"
                      min="18"
                      max="100"
                      value={inc.startAge}
                      onChange={(e) =>
                        handleUpdateIncome(
                          inc.id,
                          'startAge',
                          Number(e.target.value)
                        )
                      }
                      className="w-20 text-center px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-white text-sm font-mono focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <input
                      type="number"
                      min="18"
                      max="110"
                      value={inc.endAge}
                      onChange={(e) =>
                        handleUpdateIncome(
                          inc.id,
                          'endAge',
                          Number(e.target.value)
                        )
                      }
                      className="w-20 text-center px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-white text-sm font-mono focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <button
                      onClick={() => handleDeleteIncome(inc.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                      title="Delete income source"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
