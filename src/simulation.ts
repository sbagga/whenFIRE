import {
  RetirementPlanData,
  ProfileSimulationResult,
  YearlySimulationPoint,
  ExpenseProfile,
} from './types';
import { DEFAULT_PLAN_DATA, PROFILE_COLOR_PALETTE } from './defaultData';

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

      // Withdraw from assets in priority order to cover any nominalShortfall
      const nominalAssetWithdrawals: Record<string, number> = {};
      for (const asset of assets) {
        nominalAssetWithdrawals[asset.id] = 0;
      }

      let totalNominalWithdrawalGross = 0;
      let totalNominalWithdrawalNet = 0;
      let totalNominalWithdrawalTaxes = 0;

      // Pass 1: Assets where age >= minWithdrawalAge
      // Pass 2: Fallback to any remaining enabled assets if shortfall remains
      const pass1Assets = enabledAssets.filter((a) => age >= (a.minWithdrawalAge || 0));
      const pass2Assets = enabledAssets.filter((a) => age < (a.minWithdrawalAge || 0));
      const orderedWithdrawalAssets = [...pass1Assets, ...pass2Assets];

      for (const asset of orderedWithdrawalAssets) {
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
    return {
      assumptions: { ...DEFAULT_PLAN_DATA.assumptions, ...(obj.assumptions as object) },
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
      assets: Array.isArray(obj.assets)
        ? (obj.assets as RetirementPlanData['assets'])
        : currentData.assets,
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

export function formatCurrency(value: number, _compact = false): string {
  if (!Number.isFinite(value)) return '$0';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function formatCurrencyDecimal(value: number): string {
  if (!Number.isFinite(value)) return '$0.00';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }).format(value);
}
