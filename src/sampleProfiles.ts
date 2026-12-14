import {
  ExpenseItem,
  ExpenseProfile,
  RetirementPlanData,
  SampleProfilePreset,
} from './types';

export const PROFILE_COLOR_PALETTE = [
  '#10b981', // Emerald (Frugal)
  '#6366f1', // Indigo (Moderate)
  '#f43f5e', // Rose (FatFIRE)
  '#f59e0b', // Amber
  '#06b6d4', // Cyan
  '#a855f7', // Purple
  '#ec4899', // Pink
  '#84cc16', // Lime
];

interface RawExpenseRow {
  baseCategory: string;
  fineCategory: string;
  frugal: number;
  mod: number;
  fatfire: number;
  isOneTime?: boolean;
  startAge?: number;
  endAge?: number;
}

function makeStandardSpendingProfiles(
  frugalDesc: string,
  modDesc: string,
  fatfireDesc: string
): ExpenseProfile[] {
  return [
    {
      id: 'frugal',
      name: 'Frugal',
      color: '#10b981',
      description: frugalDesc,
    },
    {
      id: 'mod',
      name: 'Moderate',
      color: '#6366f1',
      description: modDesc,
    },
    {
      id: 'fatfire',
      name: 'FatFIRE',
      color: '#f43f5e',
      description: fatfireDesc,
    },
  ];
}

function buildExpenses(prefix: string, rows: RawExpenseRow[]): ExpenseItem[] {
  return rows.map((row, idx) => ({
    id: `${prefix}-exp-${idx + 1}`,
    baseCategory: row.baseCategory,
    fineCategory: row.fineCategory,
    enabled: true,
    inflationAdjusted: true,
    isOneTime: Boolean(row.isOneTime),
    ...(row.startAge !== undefined ? { startAge: row.startAge } : {}),
    ...(row.endAge !== undefined ? { endAge: row.endAge } : {}),
    values: {
      frugal: row.frugal,
      mod: row.mod,
      fatfire: row.fatfire,
    },
  }));
}

// ---------------------------------------------------------------------------
// 1. Single Earner — Early Career ($200k salary, 2–5 years of savings)
// ---------------------------------------------------------------------------
const SINGLE_EARLY_CAREER_PLAN: RetirementPlanData = {
  assumptions: {
    currentAge: 26,
    retirementAge: 44,
    lifeExpectancy: 90,
    inflationRate: 2.5,
    safeWithdrawalRate: 3.75,
    reinvestSurplusIncome: true,
    surplusTargetAssetId: 'asset-brokerage',
    showRealDollars: true,
    useWithdrawalWeights: false,
    currency: 'USD',
    country: 'United States',
    city: '',
  },
  profiles: makeStandardSpendingProfiles(
    'Lean early-career lifestyle with roommates or compact 1BR',
    'Comfortable solo city apartment, dining & regular vacations',
    'Luxury high-rise living, frequent travel & full lifestyle flexibility'
  ),
  expenses: buildExpenses('se', [
    { baseCategory: 'Housing', fineCategory: 'Rent / Mortgage', frugal: 1800, mod: 2600, fatfire: 4200 },
    { baseCategory: 'Housing', fineCategory: 'Insurance & Upkeep', frugal: 50, mod: 120, fatfire: 350 },
    { baseCategory: 'Utilities', fineCategory: 'Internet & Mobile', frugal: 90, mod: 130, fatfire: 180 },
    { baseCategory: 'Utilities', fineCategory: 'Electricity, Gas & Water', frugal: 120, mod: 170, fatfire: 260 },
    { baseCategory: 'Subscriptions', fineCategory: 'Streaming, Software & Apps', frugal: 50, mod: 120, fatfire: 250 },
    { baseCategory: 'Electronics', fineCategory: 'Phone, Laptop & Gear', frugal: 80, mod: 140, fatfire: 250 },
    { baseCategory: 'Food', fineCategory: 'Groceries', frugal: 400, mod: 550, fatfire: 800 },
    { baseCategory: 'Food', fineCategory: 'Dining Out & Coffee', frugal: 200, mod: 500, fatfire: 1100 },
    { baseCategory: 'Transportation', fineCategory: 'Car Payment / Replacement Fund', frugal: 200, mod: 400, fatfire: 850 },
    { baseCategory: 'Transportation', fineCategory: 'Gas, Transit & Rideshare', frugal: 120, mod: 200, fatfire: 350 },
    { baseCategory: 'Transportation', fineCategory: 'Auto Insurance & Maintenance', frugal: 140, mod: 200, fatfire: 300 },
    { baseCategory: 'Health', fineCategory: 'Health Insurance (Post-FIRE / ACA)', frugal: 500, mod: 700, fatfire: 1000, endAge: 65 },
    { baseCategory: 'Health', fineCategory: 'Out-of-Pocket, Dental & Vision', frugal: 120, mod: 200, fatfire: 350 },
    { baseCategory: 'Health', fineCategory: 'Gym & Fitness', frugal: 50, mod: 140, fatfire: 300 },
    { baseCategory: 'Travel', fineCategory: 'Vacations & Weekend Trips', frugal: 250, mod: 600, fatfire: 1600 },
    { baseCategory: 'Lifestyle', fineCategory: 'Hobbies & Entertainment', frugal: 150, mod: 350, fatfire: 800 },
    { baseCategory: 'Shopping', fineCategory: 'Clothing & Personal Care', frugal: 150, mod: 350, fatfire: 750 },
    { baseCategory: 'Misc', fineCategory: 'Gifts, Giving & Buffer', frugal: 150, mod: 300, fatfire: 650 },
    {
      baseCategory: 'Milestones',
      fineCategory: 'Home Down Payment / Relocation',
      frugal: 50000,
      mod: 100000,
      fatfire: 200000,
      isOneTime: true,
      startAge: 32,
      endAge: 32,
    },
  ]),
  incomes: [
    {
      id: 'inc-w2-primary',
      name: 'Primary Salary + Equity (W2)',
      type: 'W2',
      annualAmount: 200000,
      effectiveTaxRate: 26,
      annualGrowthRate: 3.5,
      startAge: 26,
      endAge: 43,
      enabled: true,
      color: '#38bdf8',
    },
    {
      id: 'inc-ss',
      name: 'Social Security',
      type: 'Social Security / Pension',
      annualAmount: 30000,
      effectiveTaxRate: 12,
      annualGrowthRate: 2.5,
      startAge: 67,
      endAge: 90,
      enabled: true,
      color: '#fbbf24',
    },
  ],
  assets: [
    {
      id: 'asset-cash',
      name: 'Cash / HYSA Emergency Fund',
      type: 'Cash / HYSA',
      balance: 30000,
      expectedReturn: 4.0,
      annualContribution: 0,
      withdrawalPriority: 1,
      withdrawalWeight: 10,
      withdrawalTaxRate: 0,
      minWithdrawalAge: 0,
      enabled: true,
      color: '#2dd4bf',
    },
    {
      id: 'asset-brokerage',
      name: 'Taxable Brokerage',
      type: 'Taxable Brokerage',
      balance: 110000,
      expectedReturn: 7.5,
      annualContribution: 24000,
      withdrawalPriority: 2,
      withdrawalWeight: 45,
      withdrawalTaxRate: 15,
      minWithdrawalAge: 0,
      enabled: true,
      color: '#3b82f6',
    },
    {
      id: 'asset-401k',
      name: '401(k) / Traditional IRA',
      type: 'Tax-Deferred (401k/IRA)',
      balance: 70000,
      expectedReturn: 7.5,
      annualContribution: 23500,
      withdrawalPriority: 3,
      withdrawalWeight: 30,
      withdrawalTaxRate: 22,
      minWithdrawalAge: 60,
      enabled: true,
      color: '#f59e0b',
    },
    {
      id: 'asset-roth',
      name: 'Roth IRA',
      type: 'Tax-Free (Roth)',
      balance: 30000,
      expectedReturn: 8.0,
      annualContribution: 7000,
      withdrawalPriority: 4,
      withdrawalWeight: 15,
      withdrawalTaxRate: 0,
      minWithdrawalAge: 60,
      enabled: true,
      color: '#a855f7',
    },
  ],
};

// ---------------------------------------------------------------------------
// 2. Single Earner — Mid Career ($300k salary, 5–10 years of savings)
// ---------------------------------------------------------------------------
const SINGLE_MID_CAREER_PLAN: RetirementPlanData = {
  assumptions: {
    currentAge: 33,
    retirementAge: 46,
    lifeExpectancy: 90,
    inflationRate: 2.5,
    safeWithdrawalRate: 3.75,
    reinvestSurplusIncome: true,
    surplusTargetAssetId: 'asset-brokerage',
    showRealDollars: true,
    useWithdrawalWeights: false,
    currency: 'USD',
    country: 'United States',
    city: '',
  },
  profiles: makeStandardSpendingProfiles(
    'Intentional modest home, low fixed overhead & lean travel',
    'Well-rounded solo lifestyle with owned home & global travel',
    'Upgraded residence, premium travel & generous discretionary budget'
  ),
  expenses: buildExpenses('sm', [
    { baseCategory: 'Housing', fineCategory: 'Mortgage / Rent', frugal: 2000, mod: 3000, fatfire: 5200, endAge: 58 },
    { baseCategory: 'Housing', fineCategory: 'Property Tax, HOA & Insurance', frugal: 450, mod: 700, fatfire: 1200 },
    { baseCategory: 'Housing', fineCategory: 'Maintenance & Furnishings', frugal: 150, mod: 300, fatfire: 600 },
    { baseCategory: 'Utilities', fineCategory: 'Internet & Mobile', frugal: 100, mod: 140, fatfire: 200 },
    { baseCategory: 'Utilities', fineCategory: 'Electricity, Gas & Water', frugal: 150, mod: 220, fatfire: 320 },
    { baseCategory: 'Subscriptions', fineCategory: 'Streaming, Software & Clubs', frugal: 60, mod: 150, fatfire: 300 },
    { baseCategory: 'Electronics', fineCategory: 'Devices & Home Tech', frugal: 90, mod: 160, fatfire: 300 },
    { baseCategory: 'Food', fineCategory: 'Groceries', frugal: 450, mod: 650, fatfire: 950 },
    { baseCategory: 'Food', fineCategory: 'Dining Out & Social', frugal: 250, mod: 650, fatfire: 1400 },
    { baseCategory: 'Transportation', fineCategory: 'Vehicle Replacement Fund', frugal: 250, mod: 450, fatfire: 950 },
    { baseCategory: 'Transportation', fineCategory: 'Fuel, Charging & Rideshare', frugal: 140, mod: 220, fatfire: 380 },
    { baseCategory: 'Transportation', fineCategory: 'Auto Insurance & Maintenance', frugal: 160, mod: 230, fatfire: 350 },
    { baseCategory: 'Health', fineCategory: 'Health Insurance (Post-FIRE / ACA)', frugal: 550, mod: 800, fatfire: 1150, endAge: 65 },
    { baseCategory: 'Health', fineCategory: 'Deductible, Dental & Vision', frugal: 150, mod: 250, fatfire: 400 },
    { baseCategory: 'Health', fineCategory: 'Gym, Fitness & Wellness', frugal: 60, mod: 180, fatfire: 400 },
    { baseCategory: 'Travel', fineCategory: 'Domestic & International Travel', frugal: 350, mod: 850, fatfire: 2200 },
    { baseCategory: 'Lifestyle', fineCategory: 'Hobbies & Entertainment', frugal: 150, mod: 400, fatfire: 950 },
    { baseCategory: 'Shopping', fineCategory: 'Clothing & Personal Care', frugal: 200, mod: 400, fatfire: 900 },
    { baseCategory: 'Misc', fineCategory: 'Gifts, Charity & Buffer', frugal: 200, mod: 400, fatfire: 850 },
    {
      baseCategory: 'Milestones',
      fineCategory: 'Home Remodel / Extended Sabbatical',
      frugal: 25000,
      mod: 60000,
      fatfire: 150000,
      isOneTime: true,
      startAge: 45,
      endAge: 45,
    },
  ]),
  incomes: [
    {
      id: 'inc-w2-primary',
      name: 'Senior Salary + RSU (W2)',
      type: 'W2',
      annualAmount: 300000,
      effectiveTaxRate: 30,
      annualGrowthRate: 2.5,
      startAge: 33,
      endAge: 45,
      enabled: true,
      color: '#38bdf8',
    },
    {
      id: 'inc-ss',
      name: 'Social Security',
      type: 'Social Security / Pension',
      annualAmount: 36000,
      effectiveTaxRate: 15,
      annualGrowthRate: 2.5,
      startAge: 67,
      endAge: 90,
      enabled: true,
      color: '#fbbf24',
    },
  ],
  assets: [
    {
      id: 'asset-cash',
      name: 'Cash / HYSA / T-Bills',
      type: 'Cash / HYSA',
      balance: 75000,
      expectedReturn: 4.0,
      annualContribution: 0,
      withdrawalPriority: 1,
      withdrawalWeight: 10,
      withdrawalTaxRate: 0,
      minWithdrawalAge: 0,
      enabled: true,
      color: '#2dd4bf',
    },
    {
      id: 'asset-brokerage',
      name: 'Taxable Brokerage',
      type: 'Taxable Brokerage',
      balance: 475000,
      expectedReturn: 7.5,
      annualContribution: 45000,
      withdrawalPriority: 2,
      withdrawalWeight: 50,
      withdrawalTaxRate: 15,
      minWithdrawalAge: 0,
      enabled: true,
      color: '#3b82f6',
    },
    {
      id: 'asset-401k',
      name: '401(k) / Traditional IRA',
      type: 'Tax-Deferred (401k/IRA)',
      balance: 280000,
      expectedReturn: 7.5,
      annualContribution: 23500,
      withdrawalPriority: 3,
      withdrawalWeight: 28,
      withdrawalTaxRate: 22,
      minWithdrawalAge: 60,
      enabled: true,
      color: '#f59e0b',
    },
    {
      id: 'asset-roth',
      name: 'Roth IRA / Mega Backdoor Roth',
      type: 'Tax-Free (Roth)',
      balance: 120000,
      expectedReturn: 8.0,
      annualContribution: 15000,
      withdrawalPriority: 4,
      withdrawalWeight: 12,
      withdrawalTaxRate: 0,
      minWithdrawalAge: 60,
      enabled: true,
      color: '#a855f7',
    },
  ],
};

// ---------------------------------------------------------------------------
// 3. Married Double Income, No Kids — Both in FAANG (12 years of savings)
// ---------------------------------------------------------------------------
const MARRIED_DINK_FAANG_PLAN: RetirementPlanData = {
  assumptions: {
    currentAge: 36,
    retirementAge: 44,
    lifeExpectancy: 90,
    inflationRate: 2.5,
    safeWithdrawalRate: 3.5,
    reinvestSurplusIncome: true,
    surplusTargetAssetId: 'asset-brokerage',
    showRealDollars: true,
    useWithdrawalWeights: false,
    currency: 'USD',
    country: 'United States',
    city: '',
  },
  profiles: makeStandardSpendingProfiles(
    'Streamlined HCOL living with strong margin of safety',
    'Elevated lifestyle with frequent travel & fine dining',
    'Full FatFIRE luxury home, business-class travel & bespoke experiences'
  ),
  expenses: buildExpenses('dink', [
    { baseCategory: 'Housing', fineCategory: 'Mortgage (Primary Residence)', frugal: 3200, mod: 4500, fatfire: 6500, endAge: 60 },
    { baseCategory: 'Housing', fineCategory: 'Property Tax & HOA', frugal: 900, mod: 1200, fatfire: 1800 },
    { baseCategory: 'Housing', fineCategory: 'Home Insurance & Maintenance', frugal: 400, mod: 600, fatfire: 1000 },
    { baseCategory: 'Utilities', fineCategory: 'Internet & Mobile Plans', frugal: 140, mod: 180, fatfire: 240 },
    { baseCategory: 'Utilities', fineCategory: 'Electricity, Gas & Water', frugal: 260, mod: 350, fatfire: 450 },
    { baseCategory: 'Subscriptions', fineCategory: 'Streaming, Software & Services', frugal: 100, mod: 220, fatfire: 400 },
    { baseCategory: 'Electronics', fineCategory: 'Devices & Home Tech', frugal: 150, mod: 250, fatfire: 450 },
    { baseCategory: 'Food', fineCategory: 'Groceries (2 Adults)', frugal: 700, mod: 1000, fatfire: 1400 },
    { baseCategory: 'Food', fineCategory: 'Fine Dining, Coffee & Social', frugal: 400, mod: 1100, fatfire: 2200 },
    { baseCategory: 'Transportation', fineCategory: 'Vehicles Replacement Fund (2 Cars)', frugal: 350, mod: 700, fatfire: 1400 },
    { baseCategory: 'Transportation', fineCategory: 'Fuel, EV Charging & Rideshare', frugal: 200, mod: 320, fatfire: 500 },
    { baseCategory: 'Transportation', fineCategory: 'Auto Insurance & Maintenance', frugal: 260, mod: 380, fatfire: 550 },
    { baseCategory: 'Health', fineCategory: 'Health Insurance (Couple, ACA/Private)', frugal: 1100, mod: 1500, fatfire: 2000, endAge: 65 },
    { baseCategory: 'Health', fineCategory: 'Deductible, Dental & Vision', frugal: 250, mod: 400, fatfire: 650 },
    { baseCategory: 'Health', fineCategory: 'Fitness, Club & Wellness', frugal: 120, mod: 350, fatfire: 750 },
    { baseCategory: 'Travel', fineCategory: 'Domestic & International Travel', frugal: 700, mod: 1800, fatfire: 3800 },
    { baseCategory: 'Lifestyle', fineCategory: 'Hobbies, Events & Experiences', frugal: 250, mod: 600, fatfire: 1200 },
    { baseCategory: 'Shopping', fineCategory: 'Shopping, Home Goods & Personal', frugal: 300, mod: 650, fatfire: 1200 },
    { baseCategory: 'Misc', fineCategory: 'Giving, Family Support & Buffer', frugal: 300, mod: 600, fatfire: 1200 },
    {
      baseCategory: 'Milestones',
      fineCategory: 'Bucket-List World Travel Year',
      frugal: 15000,
      mod: 40000,
      fatfire: 90000,
      isOneTime: true,
      startAge: 45,
      endAge: 45,
    },
    {
      baseCategory: 'Milestones',
      fineCategory: 'Vacation Property / Home Upgrade',
      frugal: 0,
      mod: 150000,
      fatfire: 350000,
      isOneTime: true,
      startAge: 47,
      endAge: 47,
    },
  ]),
  incomes: [
    {
      id: 'inc-w2-primary',
      name: 'Partner 1 Total Comp (Base + RSU)',
      type: 'W2',
      annualAmount: 400000,
      effectiveTaxRate: 33,
      annualGrowthRate: 2.5,
      startAge: 36,
      endAge: 43,
      enabled: true,
      color: '#38bdf8',
    },
    {
      id: 'inc-w2-spouse',
      name: 'Partner 2 Total Comp (Base + RSU)',
      type: 'Spouse W2',
      annualAmount: 350000,
      effectiveTaxRate: 32,
      annualGrowthRate: 2.5,
      startAge: 36,
      endAge: 43,
      enabled: true,
      color: '#818cf8',
    },
    {
      id: 'inc-ss',
      name: 'Social Security (Combined)',
      type: 'Social Security / Pension',
      annualAmount: 64000,
      effectiveTaxRate: 18,
      annualGrowthRate: 2.5,
      startAge: 67,
      endAge: 90,
      enabled: true,
      color: '#fbbf24',
    },
  ],
  assets: [
    {
      id: 'asset-cash',
      name: 'Cash / HYSA / T-Bills',
      type: 'Cash / HYSA',
      balance: 250000,
      expectedReturn: 4.0,
      annualContribution: 0,
      withdrawalPriority: 1,
      withdrawalWeight: 6,
      withdrawalTaxRate: 0,
      minWithdrawalAge: 0,
      enabled: true,
      color: '#2dd4bf',
    },
    {
      id: 'asset-brokerage',
      name: 'Taxable Brokerage (RSU & Index Funds)',
      type: 'Taxable Brokerage',
      balance: 2450000,
      expectedReturn: 7.5,
      annualContribution: 120000,
      withdrawalPriority: 2,
      withdrawalWeight: 58,
      withdrawalTaxRate: 15,
      minWithdrawalAge: 0,
      enabled: true,
      color: '#3b82f6',
    },
    {
      id: 'asset-401k',
      name: '401(k) / Traditional IRA (Combined)',
      type: 'Tax-Deferred (401k/IRA)',
      balance: 950000,
      expectedReturn: 7.5,
      annualContribution: 47000,
      withdrawalPriority: 3,
      withdrawalWeight: 23,
      withdrawalTaxRate: 24,
      minWithdrawalAge: 60,
      enabled: true,
      color: '#f59e0b',
    },
    {
      id: 'asset-roth',
      name: 'Roth IRA / Mega Backdoor Roth (Combined)',
      type: 'Tax-Free (Roth)',
      balance: 550000,
      expectedReturn: 8.0,
      annualContribution: 40000,
      withdrawalPriority: 4,
      withdrawalWeight: 13,
      withdrawalTaxRate: 0,
      minWithdrawalAge: 60,
      enabled: true,
      color: '#a855f7',
    },
  ],
};

// ---------------------------------------------------------------------------
// 4. Married Double Income with 2 Kids — 15 years of savings ($400k income)
// ---------------------------------------------------------------------------
const MARRIED_DUAL_2KIDS_PLAN: RetirementPlanData = {
  assumptions: {
    currentAge: 40,
    retirementAge: 50,
    lifeExpectancy: 90,
    inflationRate: 2.5,
    safeWithdrawalRate: 3.75,
    reinvestSurplusIncome: true,
    surplusTargetAssetId: 'asset-brokerage',
    showRealDollars: true,
    useWithdrawalWeights: false,
    currency: 'USD',
    country: 'United States',
    city: '',
  },
  profiles: makeStandardSpendingProfiles(
    'Disciplined family budget prioritizing early financial independence',
    'Comfortable suburban family lifestyle, activities & annual trips',
    'Upgraded family home, private enrichment & luxury family travel'
  ),
  expenses: buildExpenses('md2k', [
    { baseCategory: 'Housing', fineCategory: 'Mortgage', frugal: 2600, mod: 3400, fatfire: 5800, endAge: 60 },
    { baseCategory: 'Housing', fineCategory: 'Property Tax', frugal: 650, mod: 850, fatfire: 1500 },
    { baseCategory: 'Housing', fineCategory: 'Home Insurance & Repairs', frugal: 380, mod: 550, fatfire: 1000 },
    { baseCategory: 'Utilities', fineCategory: 'Internet & Family Mobile', frugal: 150, mod: 200, fatfire: 280 },
    { baseCategory: 'Utilities', fineCategory: 'Electricity, Gas & Water', frugal: 340, mod: 420, fatfire: 600 },
    { baseCategory: 'Subscriptions', fineCategory: 'Streaming, Software & Memberships', frugal: 80, mod: 180, fatfire: 350 },
    { baseCategory: 'Electronics', fineCategory: 'Family Devices & Tech', frugal: 120, mod: 200, fatfire: 380 },
    { baseCategory: 'Food', fineCategory: 'Groceries (Family of 4)', frugal: 900, mod: 1250, fatfire: 1750 },
    { baseCategory: 'Food', fineCategory: 'Dining Out & Family Treats', frugal: 250, mod: 600, fatfire: 1400 },
    { baseCategory: 'Transportation', fineCategory: 'Car 1 & Car 2 Replacement Fund', frugal: 350, mod: 650, fatfire: 1350 },
    { baseCategory: 'Transportation', fineCategory: 'Gas & EV Charging', frugal: 240, mod: 320, fatfire: 450 },
    { baseCategory: 'Transportation', fineCategory: 'Auto Insurance & Maintenance', frugal: 280, mod: 380, fatfire: 550 },
    { baseCategory: 'Health', fineCategory: 'Health Insurance (Family of 4)', frugal: 1500, mod: 1950, fatfire: 2500, endAge: 65 },
    { baseCategory: 'Health', fineCategory: 'Deductible, Dental & Vision', frugal: 350, mod: 500, fatfire: 750 },
    { baseCategory: 'Health', fineCategory: 'Gym & Family Wellness', frugal: 80, mod: 220, fatfire: 500 },
    { baseCategory: 'Kids', fineCategory: 'Childcare / After-School Care', frugal: 600, mod: 1100, fatfire: 1800, endAge: 46 },
    { baseCategory: 'Kids', fineCategory: 'Sports, Music, Tutoring & Camps', frugal: 350, mod: 700, fatfire: 1400, endAge: 51 },
    { baseCategory: 'Kids', fineCategory: 'Kids Clothing, Books & Activities', frugal: 200, mod: 350, fatfire: 650, endAge: 51 },
    { baseCategory: 'Travel', fineCategory: 'Family Vacations & Travel', frugal: 500, mod: 1200, fatfire: 3000 },
    { baseCategory: 'Shopping', fineCategory: 'Home Goods, Clothing & Personal', frugal: 250, mod: 500, fatfire: 1100 },
    { baseCategory: 'Misc', fineCategory: 'Gifts, Charity & Buffer', frugal: 250, mod: 450, fatfire: 950 },
    {
      baseCategory: 'Kids',
      fineCategory: 'Child 1 College / Higher Education',
      frugal: 100000,
      mod: 180000,
      fatfire: 320000,
      isOneTime: true,
      startAge: 48,
      endAge: 48,
    },
    {
      baseCategory: 'Kids',
      fineCategory: 'Child 2 College / Higher Education',
      frugal: 100000,
      mod: 180000,
      fatfire: 320000,
      isOneTime: true,
      startAge: 51,
      endAge: 51,
    },
  ]),
  incomes: [
    {
      id: 'inc-w2-primary',
      name: 'Primary Earner Salary (W2)',
      type: 'W2',
      annualAmount: 230000,
      effectiveTaxRate: 26,
      annualGrowthRate: 2.5,
      startAge: 40,
      endAge: 49,
      enabled: true,
      color: '#38bdf8',
    },
    {
      id: 'inc-w2-spouse',
      name: 'Spouse Salary (W2)',
      type: 'Spouse W2',
      annualAmount: 170000,
      effectiveTaxRate: 24,
      annualGrowthRate: 2.5,
      startAge: 40,
      endAge: 49,
      enabled: true,
      color: '#818cf8',
    },
    {
      id: 'inc-ss',
      name: 'Social Security (Combined)',
      type: 'Social Security / Pension',
      annualAmount: 58000,
      effectiveTaxRate: 15,
      annualGrowthRate: 2.5,
      startAge: 67,
      endAge: 90,
      enabled: true,
      color: '#fbbf24',
    },
  ],
  assets: [
    {
      id: 'asset-cash',
      name: 'Cash / HYSA / T-Bills',
      type: 'Cash / HYSA',
      balance: 140000,
      expectedReturn: 4.0,
      annualContribution: 0,
      withdrawalPriority: 1,
      withdrawalWeight: 6,
      withdrawalTaxRate: 0,
      minWithdrawalAge: 0,
      enabled: true,
      color: '#2dd4bf',
    },
    {
      id: 'asset-brokerage',
      name: 'Taxable Brokerage',
      type: 'Taxable Brokerage',
      balance: 1050000,
      expectedReturn: 7.5,
      annualContribution: 45000,
      withdrawalPriority: 2,
      withdrawalWeight: 44,
      withdrawalTaxRate: 15,
      minWithdrawalAge: 0,
      enabled: true,
      color: '#3b82f6',
    },
    {
      id: 'asset-401k',
      name: '401(k) / Traditional IRA (Combined)',
      type: 'Tax-Deferred (401k/IRA)',
      balance: 880000,
      expectedReturn: 7.5,
      annualContribution: 47000,
      withdrawalPriority: 3,
      withdrawalWeight: 36,
      withdrawalTaxRate: 22,
      minWithdrawalAge: 60,
      enabled: true,
      color: '#f59e0b',
    },
    {
      id: 'asset-roth',
      name: 'Roth IRA (Combined)',
      type: 'Tax-Free (Roth)',
      balance: 330000,
      expectedReturn: 8.0,
      annualContribution: 14000,
      withdrawalPriority: 4,
      withdrawalWeight: 14,
      withdrawalTaxRate: 0,
      minWithdrawalAge: 60,
      enabled: true,
      color: '#a855f7',
    },
  ],
};

// ---------------------------------------------------------------------------
// 5. Married Single Income with 2 Kids (Frugal Lifestyle)
// ---------------------------------------------------------------------------
const MARRIED_SINGLE_2KIDS_FRUGAL_PLAN: RetirementPlanData = {
  assumptions: {
    currentAge: 35,
    retirementAge: 50,
    lifeExpectancy: 90,
    inflationRate: 2.5,
    safeWithdrawalRate: 4.0,
    reinvestSurplusIncome: true,
    surplusTargetAssetId: 'asset-brokerage',
    showRealDollars: true,
    useWithdrawalWeights: false,
    currency: 'USD',
    country: 'United States',
    city: '',
  },
  profiles: makeStandardSpendingProfiles(
    'Frugal MCOL family living — home cooking, DIY & high savings rate',
    'Relaxed middle-class family budget with added dining & travel',
    'Upgraded family home, expanded travel & generous lifestyle buffer'
  ),
  expenses: buildExpenses('ms2k', [
    { baseCategory: 'Housing', fineCategory: 'Mortgage (MCOL Home)', frugal: 1550, mod: 2300, fatfire: 4200, endAge: 58 },
    { baseCategory: 'Housing', fineCategory: 'Property Tax', frugal: 350, mod: 550, fatfire: 1050 },
    { baseCategory: 'Housing', fineCategory: 'Home Insurance & DIY Maintenance', frugal: 220, mod: 380, fatfire: 750 },
    { baseCategory: 'Utilities', fineCategory: 'Internet & Budget Mobile Plans', frugal: 90, mod: 140, fatfire: 220 },
    { baseCategory: 'Utilities', fineCategory: 'Electricity, Gas & Water', frugal: 230, mod: 310, fatfire: 450 },
    { baseCategory: 'Subscriptions', fineCategory: 'Streaming & Digital Services', frugal: 35, mod: 110, fatfire: 250 },
    { baseCategory: 'Electronics', fineCategory: 'Phones & Family Devices', frugal: 60, mod: 120, fatfire: 250 },
    { baseCategory: 'Food', fineCategory: 'Groceries (Home Cooking, Family of 4)', frugal: 650, mod: 950, fatfire: 1400 },
    { baseCategory: 'Food', fineCategory: 'Dining Out & Family Treats', frugal: 120, mod: 350, fatfire: 950 },
    { baseCategory: 'Transportation', fineCategory: 'Car Replacement Fund', frugal: 200, mod: 420, fatfire: 950 },
    { baseCategory: 'Transportation', fineCategory: 'Gas & Routine Maintenance', frugal: 180, mod: 260, fatfire: 380 },
    { baseCategory: 'Transportation', fineCategory: 'Auto Insurance & Registration', frugal: 140, mod: 220, fatfire: 350 },
    { baseCategory: 'Health', fineCategory: 'Health Insurance (Family ACA / Marketplace)', frugal: 650, mod: 1250, fatfire: 1900, endAge: 65 },
    { baseCategory: 'Health', fineCategory: 'Out-of-Pocket, Dental & Vision', frugal: 180, mod: 320, fatfire: 550 },
    { baseCategory: 'Health', fineCategory: 'Fitness & Recreation', frugal: 30, mod: 120, fatfire: 350 },
    { baseCategory: 'Kids', fineCategory: 'Sports, Activities & Summer Camps', frugal: 180, mod: 450, fatfire: 1000, endAge: 50 },
    { baseCategory: 'Kids', fineCategory: 'Kids Clothing, Books & School Supplies', frugal: 120, mod: 250, fatfire: 500, endAge: 50 },
    { baseCategory: 'Travel', fineCategory: 'Family Road Trips & Vacations', frugal: 200, mod: 600, fatfire: 1800 },
    { baseCategory: 'Shopping', fineCategory: 'Household Goods & Clothing', frugal: 150, mod: 350, fatfire: 800 },
    { baseCategory: 'Misc', fineCategory: 'Gifts, Giving & Emergency Buffer', frugal: 150, mod: 300, fatfire: 750 },
    {
      baseCategory: 'Kids',
      fineCategory: 'Child 1 College / Trade Education',
      frugal: 45000,
      mod: 100000,
      fatfire: 220000,
      isOneTime: true,
      startAge: 49,
      endAge: 49,
    },
    {
      baseCategory: 'Kids',
      fineCategory: 'Child 2 College / Trade Education',
      frugal: 45000,
      mod: 100000,
      fatfire: 220000,
      isOneTime: true,
      startAge: 52,
      endAge: 52,
    },
  ]),
  incomes: [
    {
      id: 'inc-w2-primary',
      name: 'Primary Earner Salary (W2)',
      type: 'W2',
      annualAmount: 165000,
      effectiveTaxRate: 18,
      annualGrowthRate: 2.5,
      startAge: 35,
      endAge: 49,
      enabled: true,
      color: '#38bdf8',
    },
    {
      id: 'inc-ss',
      name: 'Social Security (Worker + Spousal)',
      type: 'Social Security / Pension',
      annualAmount: 46000,
      effectiveTaxRate: 10,
      annualGrowthRate: 2.5,
      startAge: 67,
      endAge: 90,
      enabled: true,
      color: '#fbbf24',
    },
  ],
  assets: [
    {
      id: 'asset-cash',
      name: 'Cash / HYSA Emergency Fund',
      type: 'Cash / HYSA',
      balance: 50000,
      expectedReturn: 4.0,
      annualContribution: 0,
      withdrawalPriority: 1,
      withdrawalWeight: 8,
      withdrawalTaxRate: 0,
      minWithdrawalAge: 0,
      enabled: true,
      color: '#2dd4bf',
    },
    {
      id: 'asset-brokerage',
      name: 'Taxable Brokerage',
      type: 'Taxable Brokerage',
      balance: 210000,
      expectedReturn: 7.5,
      annualContribution: 22000,
      withdrawalPriority: 2,
      withdrawalWeight: 34,
      withdrawalTaxRate: 12,
      minWithdrawalAge: 0,
      enabled: true,
      color: '#3b82f6',
    },
    {
      id: 'asset-401k',
      name: '401(k) / Traditional IRA',
      type: 'Tax-Deferred (401k/IRA)',
      balance: 250000,
      expectedReturn: 7.5,
      annualContribution: 23500,
      withdrawalPriority: 3,
      withdrawalWeight: 40,
      withdrawalTaxRate: 18,
      minWithdrawalAge: 60,
      enabled: true,
      color: '#f59e0b',
    },
    {
      id: 'asset-roth',
      name: 'Roth IRA (Spousal Combined)',
      type: 'Tax-Free (Roth)',
      balance: 110000,
      expectedReturn: 8.0,
      annualContribution: 14000,
      withdrawalPriority: 4,
      withdrawalWeight: 18,
      withdrawalTaxRate: 0,
      minWithdrawalAge: 60,
      enabled: true,
      color: '#a855f7',
    },
  ],
};

export const SAMPLE_PROFILES: SampleProfilePreset[] = [
  {
    id: 'single-early-career',
    title: 'Single Earner — Early Career',
    subtitle: '$200k salary • 2–5 years of savings',
    badge: 'Early Career',
    householdTag: 'Single • Age 26',
    savingsTag: '2–5 yrs savings',
    image: 'profiles/single-early-career.svg',
    imageAlt: 'Sunlit city apartment desk with a laptop showing rising savings and a growing potted plant',
    highlights: [
      '$200k W2 salary with strong early-career growth',
      '$240k starting portfolio across 401(k), Roth & Brokerage',
      'Includes future home down-payment milestone at Age 32',
    ],
    data: SINGLE_EARLY_CAREER_PLAN,
  },
  {
    id: 'single-mid-career',
    title: 'Single Earner — Mid Career',
    subtitle: '$300k salary • 5–10 years of savings',
    badge: 'Mid Career',
    householdTag: 'Single • Age 33',
    savingsTag: '5–10 yrs savings',
    image: 'profiles/single-mid-career.svg',
    imageAlt: 'Modern coastal condo terrace at twilight overlooking mountains with a travel carry-on nearby',
    highlights: [
      '$300k senior salary + RSU compensation',
      '$950k starting portfolio with Mega Backdoor Roth',
      'Models mortgage payoff & Age 45 sabbatical/remodel',
    ],
    data: SINGLE_MID_CAREER_PLAN,
  },
  {
    id: 'married-dink-faang',
    title: 'Married Double Income, No Kids (FAANG)',
    subtitle: 'Both in FAANG • 12 years of savings',
    badge: 'DINK • FatFIRE',
    householdTag: 'Married, No Kids • Age 36',
    savingsTag: '12 yrs savings',
    image: 'profiles/married-dink-faang.svg',
    imageAlt: 'Couple toasting on a glass villa infinity terrace overlooking a golden sunset bay',
    highlights: [
      '$750k dual Big Tech comp ($400k + $350k base & RSUs)',
      '$4.2M starting portfolio built over 12 years of saving',
      'Conservative 3.5% SWR targeting retirement at Age 44',
    ],
    data: MARRIED_DINK_FAANG_PLAN,
  },
  {
    id: 'married-dual-2kids',
    title: 'Married Double Income + 2 Kids',
    subtitle: '$400k combined income • 15 years of savings',
    badge: 'Dual-Income Family',
    householdTag: 'Married, 2 Kids • Age 40',
    savingsTag: '15 yrs savings',
    image: 'profiles/married-dual-2kids.svg',
    imageAlt: 'Warm two-story suburban family home at golden hour with two parents and two kids in the front yard',
    highlights: [
      '$400k dual-earner household income ($230k + $170k)',
      '$2.4M portfolio across Cash, Brokerage, 401(k) & Roth',
      'Age-bounded childcare/activities & college lump sums',
    ],
    data: MARRIED_DUAL_2KIDS_PLAN,
  },
  {
    id: 'married-single-2kids-frugal',
    title: 'Married Single Income + 2 Kids (Frugal)',
    subtitle: 'Single earner • Frugal lifestyle',
    badge: 'Frugal Family',
    householdTag: 'Married, 2 Kids • Age 35',
    savingsTag: 'Frugal saver',
    image: 'profiles/married-single-2kids-frugal.svg',
    imageAlt: 'Cozy solar-roofed cottage with orchard tree, raised vegetable garden, and family of four outside',
    highlights: [
      '$165k single income with stay-at-home caregiving spouse',
      '$620k starting portfolio built through high savings rate',
      'MCOL housing, home cooking & in-state education targets',
    ],
    data: MARRIED_SINGLE_2KIDS_FRUGAL_PLAN,
  },
];

export function clonePlanData(plan: RetirementPlanData): RetirementPlanData {
  return JSON.parse(JSON.stringify(plan)) as RetirementPlanData;
}

function canonicalizeForCompare(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeForCompare);
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const entry = record[key];
      if (entry !== undefined) {
        sorted[key] = canonicalizeForCompare(entry);
      }
    }
    return sorted;
  }
  return value;
}

function serializePlanComparable(plan: RetirementPlanData): string {
  const { showRealDollars: _displayOnly, ...comparableAssumptions } =
    plan.assumptions;
  return JSON.stringify(
    canonicalizeForCompare({
      ...plan,
      assumptions: comparableAssumptions,
    })
  );
}

const PRISTINE_PRESET_SIGNATURES = new Map<string, string>(
  SAMPLE_PROFILES.map((preset) => [
    preset.id,
    serializePlanComparable(preset.data),
  ])
);

/**
 * Returns true if the user's current plan differs from unmodified sample presets
 * (ignoring view-only display toggles like showRealDollars).
 */
export function isPlanModifiedFromPresets(
  planData: RetirementPlanData,
  activePresetId: string | null
): boolean {
  const currentSignature = serializePlanComparable(planData);
  if (activePresetId) {
    const activeSignature = PRISTINE_PRESET_SIGNATURES.get(activePresetId);
    if (activeSignature !== undefined) {
      return currentSignature !== activeSignature;
    }
  }
  for (const sig of PRISTINE_PRESET_SIGNATURES.values()) {
    if (currentSignature === sig) {
      return false;
    }
  }
  return true;
}

export interface SampleProfileSummary {
  totalAssets: number;
  annualGrossIncome: number;
  spendingTiers: Array<{
    id: string;
    name: string;
    color: string;
    monthly: number;
  }>;
}

export function getPlanSummary(plan: RetirementPlanData): SampleProfileSummary {
  const { assumptions, assets, incomes, profiles, expenses } = plan;
  const totalAssets = assets
    .filter((a) => a.enabled)
    .reduce((sum, a) => sum + a.balance, 0);

  const annualGrossIncome = incomes
    .filter(
      (i) =>
        i.enabled &&
        assumptions.currentAge >= i.startAge &&
        assumptions.currentAge <= i.endAge
    )
    .reduce((sum, i) => sum + i.annualAmount, 0);

  const spendingTiers = profiles.map((p) => {
    const monthly = expenses
      .filter((e) => {
        if (!e.enabled || e.isOneTime) return false;
        if (e.startAge !== undefined && assumptions.currentAge < e.startAge) return false;
        if (e.endAge !== undefined && assumptions.currentAge > e.endAge) return false;
        return true;
      })
      .reduce((sum, e) => sum + (Number(e.values[p.id]) || 0), 0);

    return {
      id: p.id,
      name: p.name,
      color: p.color,
      monthly,
    };
  });

  return {
    totalAssets,
    annualGrossIncome,
    spendingTiers,
  };
}

export function getSampleProfileSummary(
  preset: SampleProfilePreset
): SampleProfileSummary {
  return getPlanSummary(preset.data);
}
