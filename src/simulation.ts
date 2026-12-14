import {
  RetirementPlanData,
  ProfileSimulationResult,
  YearlySimulationPoint,
  ExpenseProfile,
  AssetSource,
} from './types';
import { DEFAULT_PLAN_DATA, PROFILE_COLOR_PALETTE } from './defaultData';
import {
  CurrencyCode,
  DEFAULT_CURRENCY,
  formatCurrencyDecimalValue,
  formatCurrencyValue,
  normalizeCurrencyCode,
} from './currency';

/**
 * Computes balance-proportional withdrawal weights summing to 100 across enabled assets
 * (or equal weights if total enabled balance is 0). Disabled assets get 0.
 */
export function computeBalanceBasedWeights(
  assets: Array<Pick<AssetSource, 'id' | 'balance' | 'enabled'>>
): Record<string, number> {
  const result: Record<string, number> = {};
  const enabled = assets.filter((a) => a.enabled);
  for (const a of assets) {
    result[a.id] = 0;
  }
  if (enabled.length === 0) return result;

  const totalBalance = enabled.reduce(
    (sum, a) => sum + Math.max(0, Number(a.balance) || 0),
    0
  );

  let assigned = 0;
  enabled.forEach((asset, idx) => {
    if (idx === enabled.length - 1) {
      result[asset.id] = Number(Math.max(0, 100 - assigned).toFixed(1));
    } else {
      const share =
        totalBalance > 0
          ? (Math.max(0, Number(asset.balance) || 0) / totalBalance) * 100
          : 100 / enabled.length;
      const rounded = Number(share.toFixed(1));
      result[asset.id] = rounded;
      assigned += rounded;
    }
  });

  return result;
}

export function simulateRetirementPlan(data: RetirementPlanData): ProfileSimulationResult[] {
  const { assumptions, profiles, expenses, incomes, assets } = data;
  const startAge = Math.max(18, Math.min(100, assumptions.currentAge));
  const endAge = Math.max(startAge + 1, Math.min(115, assumptions.lifeExpectancy));
  const currentYear = new Date().getFullYear();
  const inflationRate = assumptions.inflationRate / 100;
  const swr = Math.max(0.5, assumptions.safeWithdrawalRate) / 100;

  return profiles.map((profile) => {
    // 1. Today's baseline monthly and annual recurring expenses active at currentAge
    const monthlyExpenseToday = expenses
      .filter((e) => {
        if (!e.enabled || e.isOneTime) return false;
        if (e.startAge !== undefined && startAge < e.startAge) return false;
        if (e.endAge !== undefined && startAge > e.endAge) return false;
        return true;
      })
      .reduce((sum, item) => sum + (Number(item.values[profile.id]) || 0), 0);
    const annualExpenseToday = monthlyExpenseToday * 12;
    const fireTargetNumber = annualExpenseToday / swr;

    // 2. Clone initial asset balances for simulation
    const enabledAssets = assets
      .filter((a) => a.enabled)
      .sort((a, b) => a.withdrawalPriority - b.withdrawalPriority);

    const runningBalances: Record<string, number> = {};
    for (const asset of assets) {
      runningBalances[asset.id] = asset.enabled ? Math.max(0, asset.balance) : 0;
    }

    const timeline: YearlySimulationPoint[] = [];
    let fireAgeReached: number | null = null;
    let depletionAge: number | null = null;
    let portfolioAtRetirement = 0;
    let peakPortfolio = 0;
    let peakPortfolioAge = startAge;
    let totalLifetimeWithdrawals = 0;

    for (let age = startAge; age <= endAge; age++) {
      const yearsElapsed = age - startAge;
      const year = currentYear + yearsElapsed;
      const inflationFactor = Math.pow(1 + inflationRate, yearsElapsed);
      const endInflationFactor = Math.pow(1 + inflationRate, yearsElapsed + 1);
      const isRetired = age >= assumptions.retirementAge;
      const deflator = assumptions.showRealDollars ? inflationFactor : 1;
      const endDeflator = assumptions.showRealDollars ? endInflationFactor : 1;

      // Calculate nominal annual expense for active items at this age
      let nominalAnnualExpense = 0;
      for (const item of expenses) {
        if (!item.enabled) continue;
        if (item.isOneTime) {
          const targetAge = item.startAge ?? item.endAge ?? startAge;
          if (age !== targetAge) continue;
          const oneTimeToday = Number(item.values[profile.id]) || 0;
          nominalAnnualExpense += item.inflationAdjusted
            ? oneTimeToday * inflationFactor
            : oneTimeToday;
        } else {
          if (item.startAge !== undefined && age < item.startAge) continue;
          if (item.endAge !== undefined && age > item.endAge) continue;
          const baseMonthly = Number(item.values[profile.id]) || 0;
          const itemAnnual = baseMonthly * 12;
          nominalAnnualExpense += item.inflationAdjusted
            ? itemAnnual * inflationFactor
            : itemAnnual;
        }
      }

      // Calculate active income sources at this age
      let nominalGrossIncome = 0;
      let nominalNetIncome = 0;
      const nominalIncomeBySource: Record<string, number> = {};

      for (const inc of incomes) {
        if (!inc.enabled || age < inc.startAge || age > inc.endAge) {
          nominalIncomeBySource[inc.id] = 0;
          continue;
        }
        const yearsActive = Math.max(0, age - inc.startAge);
        const realGrowthFactor = Math.pow(1 + inc.annualGrowthRate / 100, yearsActive);
        const gross = inc.annualAmount * realGrowthFactor * inflationFactor;
        const net = gross * (1 - Math.min(99, Math.max(0, inc.effectiveTaxRate)) / 100);
        nominalGrossIncome += gross;
        nominalNetIncome += net;
        nominalIncomeBySource[inc.id] = net;
      }

      // Check start-of-year portfolio before this year's cashflow for FIRE milestone (Start-of-Year convention)
      const currentTotalNominal = enabledAssets.reduce(
        (sum, a) => sum + (runningBalances[a.id] || 0),
        0
      );
      const currentTotalReal = currentTotalNominal / inflationFactor;
      const totalPortfolioStart = currentTotalNominal / deflator;
      if (fireAgeReached === null && currentTotalReal >= fireTargetNumber) {
        fireAgeReached = age;
      }
      if (age === assumptions.retirementAge) {
        portfolioAtRetirement = totalPortfolioStart;
      }
      if (totalPortfolioStart > peakPortfolio) {
        peakPortfolio = totalPortfolioStart;
        peakPortfolioAge = age;
      }

      // Determine how much expense is covered by income vs asset withdrawals
      const nominalIncomeUsedForExpenses = Math.min(nominalNetIncome, nominalAnnualExpense);
      const nominalIncomeUsedBySource: Record<string, number> = {};
      for (const inc of incomes) {
        const srcNet = nominalIncomeBySource[inc.id] || 0;
        nominalIncomeUsedBySource[inc.id] =
          nominalNetIncome > 0
            ? (srcNet / nominalNetIncome) * nominalIncomeUsedForExpenses
            : 0;
      }

      let nominalShortfall = Math.max(0, nominalAnnualExpense - nominalNetIncome);
      const nominalExcessIncome = Math.max(0, nominalNetIncome - nominalAnnualExpense);

      // Scheduled contributions (during working years prior to retirementAge)
      let nominalScheduledContributions = 0;
      if (!isRetired) {
        for (const asset of enabledAssets) {
          if (asset.annualContribution > 0) {
            const contrib = asset.annualContribution * inflationFactor;
            runningBalances[asset.id] = (runningBalances[asset.id] || 0) + contrib;
            nominalScheduledContributions += contrib;
          }
        }
      }

      // Reinvest surplus net income (after expenses and scheduled contributions)
      let nominalSurplusReinvested = 0;
      if (assumptions.reinvestSurplusIncome && nominalExcessIncome > 0) {
        const netSurplusAfterScheduled = Math.max(
          0,
          nominalExcessIncome - nominalScheduledContributions
        );
        if (netSurplusAfterScheduled > 0) {
          const targetAsset =
            enabledAssets.find((a) => a.id === assumptions.surplusTargetAssetId) ||
            enabledAssets[0];
          if (targetAsset) {
            runningBalances[targetAsset.id] =
              (runningBalances[targetAsset.id] || 0) + netSurplusAfterScheduled;
            nominalSurplusReinvested = netSurplusAfterScheduled;
          }
        }
      }

      // Withdraw from assets (either weighted across buckets together, or sequential priority order)
      const nominalAssetWithdrawals: Record<string, number> = {};
      for (const asset of assets) {
        nominalAssetWithdrawals[asset.id] = 0;
      }

      let totalNominalWithdrawalGross = 0;
      let totalNominalWithdrawalNet = 0;
      let totalNominalWithdrawalTaxes = 0;

      const withdrawSequential = (pool: AssetSource[]) => {
        for (const asset of pool) {
          if (nominalShortfall <= 0.01) break;
          const availBalance = runningBalances[asset.id] || 0;
          if (availBalance <= 0) continue;

          const taxRate = Math.min(95, Math.max(0, asset.withdrawalTaxRate)) / 100;
          const netFraction = 1 - taxRate;
          const requiredGross = nominalShortfall / netFraction;

          if (availBalance >= requiredGross) {
            runningBalances[asset.id] = availBalance - requiredGross;
            nominalAssetWithdrawals[asset.id] += requiredGross;
            totalNominalWithdrawalGross += requiredGross;
            totalNominalWithdrawalNet += nominalShortfall;
            totalNominalWithdrawalTaxes += requiredGross - nominalShortfall;
            nominalShortfall = 0;
          } else {
            const netCovered = availBalance * netFraction;
            runningBalances[asset.id] = 0;
            nominalAssetWithdrawals[asset.id] += availBalance;
            totalNominalWithdrawalGross += availBalance;
            totalNominalWithdrawalNet += netCovered;
            totalNominalWithdrawalTaxes += availBalance - netCovered;
            nominalShortfall -= netCovered;
          }
        }
      };

      const withdrawWeighted = (pool: AssetSource[]) => {
        let activePool = pool.filter(
          (a) =>
            (runningBalances[a.id] || 0) > 0.01 &&
            Math.max(0, Number(a.withdrawalWeight) || 0) > 0
        );

        while (nominalShortfall > 0.01 && activePool.length > 0) {
          const totalWeight = activePool.reduce(
            (sum, a) => sum + Math.max(0, Number(a.withdrawalWeight) || 0),
            0
          );
          if (totalWeight <= 0) break;

          const weightedNetFactor = activePool.reduce((sum, a) => {
            const w = Math.max(0, Number(a.withdrawalWeight) || 0);
            const taxRate = Math.min(95, Math.max(0, a.withdrawalTaxRate)) / 100;
            return sum + (w / totalWeight) * (1 - taxRate);
          }, 0);
          if (weightedNetFactor <= 0) break;

          const totalRequiredGross = nominalShortfall / weightedNetFactor;
          const cappedAssets = activePool.filter((a) => {
            const w = Math.max(0, Number(a.withdrawalWeight) || 0);
            const targetGross = totalRequiredGross * (w / totalWeight);
            return targetGross >= (runningBalances[a.id] || 0) - 1e-6;
          });

          if (cappedAssets.length > 0) {
            for (const asset of cappedAssets) {
              const availBalance = runningBalances[asset.id] || 0;
              if (availBalance <= 0) continue;
              const taxRate = Math.min(95, Math.max(0, asset.withdrawalTaxRate)) / 100;
              const netCovered = availBalance * (1 - taxRate);
              runningBalances[asset.id] = 0;
              nominalAssetWithdrawals[asset.id] += availBalance;
              totalNominalWithdrawalGross += availBalance;
              totalNominalWithdrawalNet += netCovered;
              totalNominalWithdrawalTaxes += availBalance - netCovered;
              nominalShortfall = Math.max(0, nominalShortfall - netCovered);
            }
            const cappedIds = new Set(cappedAssets.map((a) => a.id));
            activePool = activePool.filter(
              (a) => !cappedIds.has(a.id) && (runningBalances[a.id] || 0) > 0.01
            );
          } else {
            for (const asset of activePool) {
              const w = Math.max(0, Number(asset.withdrawalWeight) || 0);
              const taxRate = Math.min(95, Math.max(0, asset.withdrawalTaxRate)) / 100;
              const grossDraw = Math.min(
                runningBalances[asset.id] || 0,
                totalRequiredGross * (w / totalWeight)
              );
              const netCovered = grossDraw * (1 - taxRate);
              runningBalances[asset.id] = Math.max(
                0,
                (runningBalances[asset.id] || 0) - grossDraw
              );
              nominalAssetWithdrawals[asset.id] += grossDraw;
              totalNominalWithdrawalGross += grossDraw;
              totalNominalWithdrawalNet += netCovered;
              totalNominalWithdrawalTaxes += grossDraw - netCovered;
            }
            nominalShortfall = 0;
          }
        }

        // If weighted buckets in this pass ran out (or all weights are 0), fall back to remaining buckets in this pass
        if (nominalShortfall > 0.01) {
          withdrawSequential(pool);
        }
      };

      // Pass 1: Assets where age >= minWithdrawalAge
      // Pass 2: Fallback to any remaining enabled assets if shortfall remains
      const pass1Assets = enabledAssets.filter((a) => age >= (a.minWithdrawalAge || 0));
      const pass2Assets = enabledAssets.filter((a) => age < (a.minWithdrawalAge || 0));

      if (assumptions.useWithdrawalWeights) {
        withdrawWeighted(pass1Assets);
        if (nominalShortfall > 0.01) {
          withdrawWeighted(pass2Assets);
        }
      } else {
        withdrawSequential(pass1Assets);
        if (nominalShortfall > 0.01) {
          withdrawSequential(pass2Assets);
        }
      }

      const nominalUnfundedDeficit = Math.max(0, nominalShortfall);

      // Apply annual investment return on remaining balances
      let nominalInvestmentGrowth = 0;
      for (const asset of enabledAssets) {
        const currentBal = runningBalances[asset.id] || 0;
        if (currentBal > 0) {
          const growth = currentBal * (asset.expectedReturn / 100);
          runningBalances[asset.id] = currentBal + growth;
          nominalInvestmentGrowth += growth;
        }
      }

      // Compute ending balances (end of year = t + 1, so deflate by endDeflator in real-dollar mode)
      const adjustedAssetBalances: Record<string, number> = {};
      const adjustedAssetWithdrawals: Record<string, number> = {};
      let nominalTotalEnd = 0;

      for (const asset of assets) {
        const bal = runningBalances[asset.id] || 0;
        nominalTotalEnd += bal;
        adjustedAssetBalances[asset.id] = bal / endDeflator;
        adjustedAssetWithdrawals[asset.id] = (nominalAssetWithdrawals[asset.id] || 0) / deflator;
      }

      const adjustedIncomeBySource: Record<string, number> = {};
      const adjustedIncomeUsedBySource: Record<string, number> = {};
      for (const inc of incomes) {
        adjustedIncomeBySource[inc.id] = (nominalIncomeBySource[inc.id] || 0) / deflator;
        adjustedIncomeUsedBySource[inc.id] = (nominalIncomeUsedBySource[inc.id] || 0) / deflator;
      }

      const totalPortfolioEnd = nominalTotalEnd / endDeflator;
      const nominalPostCashflowBalance = nominalTotalEnd - nominalInvestmentGrowth;
      const adjustedInvestmentGrowth =
        totalPortfolioEnd - nominalPostCashflowBalance / deflator;
      totalLifetimeWithdrawals += totalNominalWithdrawalGross / deflator;

      if (totalPortfolioEnd > peakPortfolio) {
        peakPortfolio = totalPortfolioEnd;
        peakPortfolioAge = age;
      }
      if (
        depletionAge === null &&
        nominalUnfundedDeficit > 1 &&
        nominalTotalEnd <= 1
      ) {
        depletionAge = age;
      }

      timeline.push({
        age,
        year,
        isRetired,
        annualExpense: nominalAnnualExpense / deflator,
        grossIncome: nominalGrossIncome / deflator,
        netIncome: nominalNetIncome / deflator,
        incomeUsedForExpenses: nominalIncomeUsedForExpenses / deflator,
        surplusReinvested: nominalSurplusReinvested / deflator,
        scheduledContributions: nominalScheduledContributions / deflator,
        totalAssetWithdrawalGross: totalNominalWithdrawalGross / deflator,
        totalAssetWithdrawalNet: totalNominalWithdrawalNet / deflator,
        withdrawalTaxes: totalNominalWithdrawalTaxes / deflator,
        unfundedDeficit: nominalUnfundedDeficit / deflator,
        totalPortfolioStart,
        investmentGrowth: adjustedInvestmentGrowth,
        fireTargetForAge: (fireTargetNumber * inflationFactor) / deflator,
        totalPortfolioEnd,
        assetBalances: adjustedAssetBalances,
        assetWithdrawals: adjustedAssetWithdrawals,
        incomeBySource: adjustedIncomeBySource,
        incomeUsedBySource: adjustedIncomeUsedBySource,
      });
    }

    const portfolioAtEnd =
      timeline.length > 0 ? timeline[timeline.length - 1].totalPortfolioEnd : 0;

    return {
      profile,
      monthlyExpenseToday,
      annualExpenseToday,
      fireTargetNumber,
      fireAgeReached,
      depletionAge,
      portfolioAtRetirement,
      portfolioAtEnd,
      peakPortfolio,
      peakPortfolioAge,
      totalLifetimeWithdrawals,
      timeline,
    };
  });
}

/**
 * Normalizes imported JSON (supports either full RetirementPlanData or standalone expenses.json format)
 */
export function normalizeImportedJson(
  raw: unknown,
  currentData: RetirementPlanData
): RetirementPlanData {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid JSON structure');
  }
  const obj = raw as Record<string, unknown>;

  // Full plan format
  if (obj.assumptions && Array.isArray(obj.profiles) && Array.isArray(obj.expenses)) {
    const rawAssumptions = obj.assumptions as Record<string, unknown>;
    const mergedAssumptions = {
      ...DEFAULT_PLAN_DATA.assumptions,
      ...rawAssumptions,
      useWithdrawalWeights: Boolean(rawAssumptions.useWithdrawalWeights),
      currency: normalizeCurrencyCode(rawAssumptions.currency),
      country:
        typeof rawAssumptions.country === 'string'
          ? rawAssumptions.country.trim().slice(0, 80)
          : '',
      city:
        typeof rawAssumptions.city === 'string'
          ? rawAssumptions.city.trim().slice(0, 80)
          : '',
    };

    const rawAssets = Array.isArray(obj.assets)
      ? (obj.assets as Array<Record<string, unknown>>)
      : currentData.assets.map((a) => ({ ...a } as Record<string, unknown>));

    const prelimAssets = rawAssets.map((a, idx) => ({
      id: String(a.id || `asset-${idx + 1}`),
      balance: Number(a.balance) || 0,
      enabled: a.enabled !== false,
    }));
    const fallbackWeights = computeBalanceBasedWeights(prelimAssets);

    const normalizedAssets: AssetSource[] = rawAssets.map((a, idx) => {
      const id = String(a.id || `asset-${idx + 1}`);
      const rawWeight = a.withdrawalWeight;
      const withdrawalWeight =
        typeof rawWeight === 'number' && Number.isFinite(rawWeight) && rawWeight >= 0
          ? rawWeight
          : fallbackWeights[id] ?? 0;
      return {
        id,
        name: String(a.name || `Asset Bucket ${idx + 1}`),
        type: (a.type as AssetSource['type']) || 'Taxable Brokerage',
        balance: Math.max(0, Number(a.balance) || 0),
        expectedReturn: Number.isFinite(Number(a.expectedReturn))
          ? Number(a.expectedReturn)
          : 7.0,
        annualContribution: Math.max(0, Number(a.annualContribution) || 0),
        withdrawalPriority:
          typeof a.withdrawalPriority === 'number' && Number.isFinite(a.withdrawalPriority)
            ? a.withdrawalPriority
            : idx + 1,
        withdrawalWeight,
        withdrawalTaxRate: Math.max(0, Number(a.withdrawalTaxRate) || 0),
        minWithdrawalAge: Math.max(0, Number(a.minWithdrawalAge) || 0),
        enabled: a.enabled !== false,
        color:
          typeof a.color === 'string' && a.color
            ? a.color
            : PROFILE_COLOR_PALETTE[(idx + 2) % PROFILE_COLOR_PALETTE.length],
      };
    });

    return {
      assumptions: mergedAssumptions,
      profiles: obj.profiles as ExpenseProfile[],
      expenses: (obj.expenses as Record<string, unknown>[]).map((e, i) => {
        const sAge = typeof e.startAge === 'number' ? e.startAge : undefined;
        const eAge = typeof e.endAge === 'number' ? e.endAge : undefined;
        const inferredOneTime =
          Boolean(e.isOneTime) || (sAge !== undefined && eAge !== undefined && sAge === eAge);
        return {
          id: String(e.id || `exp-${i + 1}`),
          baseCategory: String(e.baseCategory || 'Misc'),
          fineCategory: String(e.fineCategory ?? ''),
          enabled: e.enabled !== false,
          inflationAdjusted: e.inflationAdjusted !== false,
          isOneTime: inferredOneTime,
          startAge: sAge,
          endAge: eAge,
          values: (e.values as Record<string, number>) || {},
        };
      }),
      incomes: Array.isArray(obj.incomes)
        ? (obj.incomes as RetirementPlanData['incomes'])
        : currentData.incomes,
      assets: normalizedAssets,
    };
  }

  // Standalone expenses.json format
  if (Array.isArray(obj.expenses)) {
    const rawProfiles = Array.isArray(obj.profiles)
      ? (obj.profiles as Array<{ id: string; name?: string; color?: string }>)
      : currentData.profiles;

    const normalizedProfiles: ExpenseProfile[] = rawProfiles.map((p, idx) => ({
      id: p.id,
      name: p.name || p.id,
      color: p.color || PROFILE_COLOR_PALETTE[idx % PROFILE_COLOR_PALETTE.length],
    }));

    const normalizedExpenses = (obj.expenses as Array<Record<string, unknown>>).map(
      (row, idx) => {
        const values: Record<string, number> =
          row.values && typeof row.values === 'object'
            ? { ...(row.values as Record<string, number>) }
            : {};

        for (const prof of normalizedProfiles) {
          if (typeof row[prof.id] === 'number') {
            values[prof.id] = row[prof.id] as number;
          }
        }

        return {
          id: String(row.id || `exp-${idx + 1}`),
          baseCategory: String(row.baseCategory || 'Uncategorized'),
          fineCategory: String(row.fineCategory ?? ''),
          enabled: row.enabled !== false,
          inflationAdjusted: row.inflationAdjusted !== false,
          isOneTime: Boolean(row.isOneTime),
          startAge: typeof row.startAge === 'number' ? row.startAge : undefined,
          endAge: typeof row.endAge === 'number' ? row.endAge : undefined,
          values,
        };
      }
    );

    return {
      ...currentData,
      profiles: normalizedProfiles,
      expenses: normalizedExpenses,
    };
  }

  throw new Error('Unrecognized JSON schema. Expected retirement plan or expenses JSON.');
}

export function formatCurrency(
  value: number,
  compact = false,
  currencyCode: CurrencyCode | string = DEFAULT_CURRENCY
): string {
  return formatCurrencyValue(value, compact, currencyCode);
}

export function formatCurrencyDecimal(
  value: number,
  currencyCode: CurrencyCode | string = DEFAULT_CURRENCY
): string {
  return formatCurrencyDecimalValue(value, currencyCode);
}
