import type { CurrencyCode } from './currency';

export type { CurrencyCode };

export interface ExpenseProfile {
  id: string;
  name: string;
  color: string;
  description?: string;
}

export interface ExpenseItem {
  id: string;
  baseCategory: string;
  fineCategory: string;
  enabled: boolean;
  inflationAdjusted: boolean;
  /** If true, values[profileId] is a one-time lump sum in today's dollars incurred at startAge */
  isOneTime?: boolean;
  startAge?: number;
  endAge?: number;
  /** Map of profileId -> monthly expense in today's dollars (or one-time lump sum in today's dollars if isOneTime is true) */
  values: Record<string, number>;
}

export type IncomeType =
  | 'W2'
  | 'Spouse W2'
  | 'RSU / Bonus'
  | 'Self-Employed / 1099'
  | 'Rental'
  | 'Social Security / Pension'
  | 'Passive / Other';

export interface IncomeSource {
  id: string;
  name: string;
  type: IncomeType;
  /** Gross annual amount in today's dollars */
  annualAmount: number;
  /** Effective tax rate (0-100) applied to this income */
  effectiveTaxRate: number;
  /** Annual growth rate (%) */
  annualGrowthRate: number;
  startAge: number;
  endAge: number;
  enabled: boolean;
  color: string;
}

export type AssetAccountType =
  | 'Taxable Brokerage'
  | 'Tax-Deferred (401k/IRA)'
  | 'Tax-Free (Roth)'
  | 'Cash / HYSA'
  | 'Real Estate / Other';

export interface AssetSource {
  id: string;
  name: string;
  type: AssetAccountType;
  /** Current balance ($) */
  balance: number;
  /** Nominal annual return (%) */
  expectedReturn: number;
  /** Scheduled annual contribution while working (before retirementAge) */
  annualContribution: number;
  /** Order in which assets are tapped for retirement withdrawals (1 = first) */
  withdrawalPriority: number;
  /** Relative weight for proportional withdrawals across assets when useWithdrawalWeights is enabled */
  withdrawalWeight: number;
  /** Effective tax drag (%) on withdrawals from this bucket */
  withdrawalTaxRate: number;
  /** Preferred minimum age before tapping this bucket (fallback allows earlier if others depleted) */
  minWithdrawalAge: number;
  enabled: boolean;
  color: string;
}

export interface PlanAssumptions {
  currentAge: number;
  retirementAge: number;
  lifeExpectancy: number;
  inflationRate: number;
  safeWithdrawalRate: number;
  reinvestSurplusIncome: boolean;
  surplusTargetAssetId: string;
  showRealDollars: boolean;
  /** When true, draw from eligible assets proportionally by withdrawalWeight instead of sequential priority order */
  useWithdrawalWeights: boolean;
  /** Display & planning currency code (e.g. USD, INR, EUR, GBP) */
  currency: CurrencyCode;
  /** Optional country context (e.g. United States, India) */
  country: string;
  /** Optional city context (e.g. Seattle, Bengaluru) */
  city: string;
}

export interface RetirementPlanData {
  assumptions: PlanAssumptions;
  profiles: ExpenseProfile[];
  expenses: ExpenseItem[];
  incomes: IncomeSource[];
  assets: AssetSource[];
}

export interface SampleProfilePreset {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  householdTag: string;
  savingsTag: string;
  image: string;
  imageAlt: string;
  highlights: string[];
  data: RetirementPlanData;
}

export interface YearlySimulationPoint {
  age: number;
  year: number;
  isRetired: boolean;
  annualExpense: number;
  grossIncome: number;
  netIncome: number;
  /** Income used directly toward covering expenses */
  incomeUsedForExpenses: number;
  /** Surplus net income reinvested into assets */
  surplusReinvested: number;
  /** Scheduled contributions added to assets */
  scheduledContributions: number;
  /** Total gross withdrawn across all asset buckets */
  totalAssetWithdrawalGross: number;
  /** Total net withdrawn across all asset buckets to cover expense shortfall */
  totalAssetWithdrawalNet: number;
  /** Taxes paid on asset withdrawals */
  withdrawalTaxes: number;
  /** Unfunded deficit if all assets are exhausted */
  unfundedDeficit: number;
  /** Starting total portfolio balance across all enabled assets */
  totalPortfolioStart: number;
  /** Investment returns earned during this year */
  investmentGrowth: number;
  /** Required FIRE target portfolio at this age */
  fireTargetForAge: number;
  /** Ending total portfolio balance across all enabled assets */
  totalPortfolioEnd: number;
  /** Map of assetId -> ending balance at this age */
  assetBalances: Record<string, number>;
  /** Map of assetId -> gross withdrawal from this asset at this age */
  assetWithdrawals: Record<string, number>;
  /** Map of incomeId -> net income contributed by this source at this age */
  incomeBySource: Record<string, number>;
  /** Map of incomeId -> portion of this income used to cover expenses at this age */
  incomeUsedBySource: Record<string, number>;
}

export interface ProfileSimulationResult {
  profile: ExpenseProfile;
  monthlyExpenseToday: number;
  annualExpenseToday: number;
  fireTargetNumber: number;
  /** Age at which portfolio reaches fireTargetNumber (or null if never) */
  fireAgeReached: number | null;
  /** Age at which portfolio depletes (or null if lasts through lifeExpectancy) */
  depletionAge: number | null;
  portfolioAtRetirement: number;
  portfolioAtEnd: number;
  peakPortfolio: number;
  peakPortfolioAge: number;
  totalLifetimeWithdrawals: number;
  timeline: YearlySimulationPoint[];
}
