import React, { useState, useMemo } from 'react';
import {
  Plus,
  Trash2,
  Search,
  Filter,
  CheckCircle2,
  Circle,
  Sparkles,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Edit3,
  CalendarClock,
  Receipt,
} from 'lucide-react';
import { CurrencyCode, ExpenseItem, ExpenseProfile } from '../types';
import { PROFILE_COLOR_PALETTE } from '../defaultData';
import { formatCurrency, formatCurrencyDecimal } from '../simulation';
import { getCurrencySymbol } from '../currency';
import { FormattedNumberInput } from './FormattedNumberInput';
import {
  trackEvent,
  trackDebouncedEvent,
  sanitizeCategory,
  sanitizeProfileLabel,
  bucketMonthlyExpense,
  bucketCurrency,
} from '../analytics';

interface ExpensesSectionProps {
  profiles: ExpenseProfile[];
  expenses: ExpenseItem[];
  safeWithdrawalRate: number;
  currentAge?: number;
  currency?: CurrencyCode;
  onUpdateProfiles: (profiles: ExpenseProfile[]) => void;
  onUpdateExpenses: (expenses: ExpenseItem[]) => void;
}

export const ExpensesSection: React.FC<ExpensesSectionProps> = ({
  profiles,
  expenses,
  safeWithdrawalRate,
  currentAge = 40,
  currency = 'USD',
  onUpdateProfiles,
  onUpdateExpenses,
}) => {
  const currencySymbol = getCurrencySymbol(currency);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [viewPeriod, setViewPeriod] = useState<'monthly' | 'annual'>('monthly');
  const [groupByCategory, setGroupByCategory] = useState<boolean>(true);
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});

  // New Profile Modal / Bar state
  const [showAddProfile, setShowAddProfile] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [cloneFromProfileId, setCloneFromProfileId] = useState<string>(profiles[1]?.id || profiles[0]?.id || '');
  const [scalePercent, setScalePercent] = useState<number>(100);

  const categories = useMemo(() => {
    const set = new Set<string>();
    expenses
      .filter((e) => !e.isOneTime)
      .forEach((e) => set.add(e.baseCategory || 'Uncategorized'));
    return Array.from(set);
  }, [expenses]);

  const allCategories = useMemo(() => {
    const set = new Set<string>();
    expenses.forEach((e) => set.add(e.baseCategory || 'Uncategorized'));
    return Array.from(set);
  }, [expenses]);

  const recurringExpenseCount = useMemo(
    () => expenses.filter((e) => !e.isOneTime).length,
    [expenses]
  );

  const oneTimeExpenses = useMemo(
    () => expenses.filter((e) => e.isOneTime),
    [expenses]
  );

  const profileTotals = useMemo(() => {
    const totals: Record<
      string,
      { monthly: number; annual: number; fireTarget: number; oneTimeTotal: number }
    > = {};
    const swr = Math.max(0.5, safeWithdrawalRate) / 100;
    for (const p of profiles) {
      const monthly = expenses
        .filter((e) => {
          if (!e.enabled || e.isOneTime) return false;
          if (e.startAge !== undefined && currentAge < e.startAge) return false;
          if (e.endAge !== undefined && currentAge > e.endAge) return false;
          return true;
        })
        .reduce((sum, item) => sum + (Number(item.values[p.id]) || 0), 0);
      const oneTimeTotal = expenses
        .filter((e) => e.enabled && e.isOneTime)
        .reduce((sum, item) => sum + (Number(item.values[p.id]) || 0), 0);
      const annual = monthly * 12;
      totals[p.id] = {
        monthly,
        annual,
        fireTarget: annual / swr,
        oneTimeTotal,
      };
    }
    return totals;
  }, [profiles, expenses, safeWithdrawalRate, currentAge]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((item) => {
      if (item.isOneTime) return false;
      if (selectedCategory !== 'ALL' && item.baseCategory !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.baseCategory.toLowerCase().includes(q) ||
          item.fineCategory.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [expenses, selectedCategory, searchQuery]);

  const groupedExpenses = useMemo(() => {
    const groups: Record<string, ExpenseItem[]> = {};
    for (const item of filteredExpenses) {
      const cat = item.baseCategory || 'Uncategorized';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(item);
    }
    return groups;
  }, [filteredExpenses]);

  const handleValueChange = (expenseId: string, profileId: string, parsedVal: number) => {
    const targetExpense = expenses.find((item) => item.id === expenseId);
    const targetProfile = profiles.find((p) => p.id === profileId);
    onUpdateExpenses(
      expenses.map((item) => {
        if (item.id !== expenseId) return item;
        const storedValue = item.isOneTime
          ? parsedVal
          : viewPeriod === 'annual'
          ? parsedVal / 12
          : parsedVal;
        return {
          ...item,
          values: {
            ...item.values,
            [profileId]: Math.max(0, Number(storedValue.toFixed(2))),
          },
        };
      })
    );
    if (targetExpense) {
      const storedValue = targetExpense.isOneTime
        ? parsedVal
        : viewPeriod === 'annual'
        ? parsedVal / 12
        : parsedVal;
      trackDebouncedEvent(`expense_val_${expenseId}_${profileId}`, 'expense_edit', {
        field: 'amount',
        is_one_time: Boolean(targetExpense.isOneTime),
        category: sanitizeCategory(targetExpense.baseCategory),
        profile_tier: sanitizeProfileLabel(targetProfile?.name),
        amount_bucket: targetExpense.isOneTime
          ? bucketCurrency(storedValue)
          : bucketMonthlyExpense(storedValue),
      });
    }
  };

  const handleToggleItemOneTime = (item: ExpenseItem) => {
    const nextIsOneTime = !item.isOneTime;
    onUpdateExpenses(
      expenses.map((e) =>
        e.id === item.id
          ? {
              ...e,
              isOneTime: nextIsOneTime,
              startAge: e.startAge ?? currentAge + 5,
              endAge: nextIsOneTime ? e.startAge ?? currentAge + 5 : e.endAge,
            }
          : e
      )
    );
    trackEvent('expense_edit', {
      field: 'toggle_one_time',
      is_one_time: nextIsOneTime,
      category: sanitizeCategory(item.baseCategory),
    });
  };

  const handleItemFieldChange = (
    expenseId: string,
    field: keyof ExpenseItem,
    value: unknown
  ) => {
    const target = expenses.find((item) => item.id === expenseId);
    onUpdateExpenses(
      expenses.map((item) =>
        item.id === expenseId ? { ...item, [field]: value } : item
      )
    );
    if (field === 'enabled') {
      trackEvent('expense_toggle', {
        enabled: Boolean(value),
        is_one_time: Boolean(target?.isOneTime),
        category: sanitizeCategory(target?.baseCategory),
      });
    } else if (field === 'startAge' || field === 'endAge') {
      trackDebouncedEvent(`expense_${field}_${expenseId}`, 'expense_edit', {
        field,
        has_value: value !== undefined,
        category: sanitizeCategory(target?.baseCategory),
      });
    }
  };

  const handleToggleCategory = (cat: string) => {
    const catItems = expenses.filter((e) => e.baseCategory === cat);
    const allEnabled = catItems.every((e) => e.enabled);
    onUpdateExpenses(
      expenses.map((item) =>
        item.baseCategory === cat ? { ...item, enabled: !allEnabled } : item
      )
    );
    trackEvent('expense_category_toggle', {
      category: sanitizeCategory(cat),
      enabled: !allEnabled,
      item_count: catItems.length,
    });
  };

  const handleAddProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newProfileName.trim() || `Profile ${profiles.length + 1}`;
    const newId = `prof-${Date.now()}`;
    const nextColor =
      PROFILE_COLOR_PALETTE[profiles.length % PROFILE_COLOR_PALETTE.length];
    const factor = Math.max(0, scalePercent) / 100;

    const newProfile: ExpenseProfile = {
      id: newId,
      name: trimmed,
      color: nextColor,
      description: cloneFromProfileId
        ? `Scaled ${scalePercent}% from ${
            profiles.find((p) => p.id === cloneFromProfileId)?.name || cloneFromProfileId
          }`
        : 'Custom expenditure profile',
    };

    const updatedExpenses = expenses.map((item) => {
      const baseVal = cloneFromProfileId ? item.values[cloneFromProfileId] ?? 0 : 0;
      return {
        ...item,
        values: {
          ...item.values,
          [newId]: Number((baseVal * factor).toFixed(1)),
        },
      };
    });

    onUpdateProfiles([...profiles, newProfile]);
    onUpdateExpenses(updatedExpenses);
    trackEvent('spending_profile_add', {
      total_profiles: profiles.length + 1,
      cloned: Boolean(cloneFromProfileId),
      scale_percent: scalePercent,
    });
    setNewProfileName('');
    setShowAddProfile(false);
  };

  const handleRemoveProfile = (profileId: string) => {
    if (profiles.length <= 1) return;
    const removed = profiles.find((p) => p.id === profileId);
    onUpdateProfiles(profiles.filter((p) => p.id !== profileId));
    onUpdateExpenses(
      expenses.map((item) => {
        const nextValues = { ...item.values };
        delete nextValues[profileId];
        return { ...item, values: nextValues };
      })
    );
    trackEvent('spending_profile_remove', {
      profile_tier: sanitizeProfileLabel(removed?.name),
      remaining_profiles: profiles.length - 1,
    });
  };

  const handleRenameProfile = (profileId: string, newName: string) => {
    onUpdateProfiles(
      profiles.map((p) => (p.id === profileId ? { ...p, name: newName } : p))
    );
    trackDebouncedEvent(`rename_profile_${profileId}`, 'spending_profile_rename', {
      profile_count: profiles.length,
    });
  };

  const handleAddExpenseItem = () => {
    const values: Record<string, number> = {};
    for (const p of profiles) {
      values[p.id] = 0;
    }

    const baseCategory =
      selectedCategory !== 'ALL' ? selectedCategory : 'Misc';

    const newItem: ExpenseItem = {
      id: `exp-${Date.now()}`,
      baseCategory,
      fineCategory: 'New Expense',
      enabled: true,
      inflationAdjusted: true,
      isOneTime: false,
      values,
    };

    if (searchQuery) {
      setSearchQuery('');
    }
    setCollapsedCategories((prev) => ({
      ...prev,
      [baseCategory]: false,
    }));
    onUpdateExpenses([newItem, ...expenses]);
    trackEvent('expense_add', {
      is_one_time: false,
      category: sanitizeCategory(baseCategory),
      total_expenses: expenses.length + 1,
    });
  };

  const visibleCategoryNames = Object.keys(groupedExpenses);
  const allCategoriesCollapsed =
    visibleCategoryNames.length > 0 &&
    visibleCategoryNames.every((cat) => !!collapsedCategories[cat]);

  const handleToggleCollapseAll = () => {
    const nextCollapsed = !allCategoriesCollapsed;
    if (allCategoriesCollapsed) {
      setCollapsedCategories({});
    } else {
      const next: Record<string, boolean> = {};
      for (const cat of categories) {
        next[cat] = true;
      }
      for (const cat of visibleCategoryNames) {
        next[cat] = true;
      }
      setCollapsedCategories(next);
    }
    trackEvent('expense_view_option', {
      option: 'collapse_all',
      collapsed: nextCollapsed,
    });
  };

  const handleAddOneTimeExpense = () => {
    const values: Record<string, number> = {};
    for (const p of profiles) {
      values[p.id] = 0;
    }
    const targetAge = Math.min(110, Math.max(18, currentAge + 8));

    const newItem: ExpenseItem = {
      id: `exp-onetime-${Date.now()}`,
      baseCategory: 'Kids',
      fineCategory: 'New One-Time Expense',
      enabled: true,
      inflationAdjusted: true,
      isOneTime: true,
      startAge: targetAge,
      endAge: targetAge,
      values,
    };

    onUpdateExpenses([...expenses, newItem]);
    trackEvent('expense_add', {
      is_one_time: true,
      category: 'Kids',
      total_expenses: expenses.length + 1,
    });
  };

  const handleDeleteExpense = (id: string) => {
    const target = expenses.find((e) => e.id === id);
    onUpdateExpenses(expenses.filter((e) => e.id !== id));
    trackEvent('expense_delete', {
      is_one_time: Boolean(target?.isOneTime),
      category: sanitizeCategory(target?.baseCategory),
    });
  };

  return (
    <div className="space-y-12">
      {/* N Profiles Management Header Cards */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-400" />
              Expenses
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Add, remove, or rename expenditure profiles. All profiles are compared across retirement trajectories and drawdown graphs.
            </p>
          </div>
          <button
            onClick={() => setShowAddProfile(!showAddProfile)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition shadow-md shadow-indigo-950/50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Expenditure Profile
          </button>
        </div>

        {/* Add Profile Drawer */}
        {showAddProfile && (
          <form
            onSubmit={handleAddProfile}
            className="mb-5 p-4 rounded-xl bg-slate-950/90 border border-indigo-500/40 grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                New Profile Name
              </label>
              <input
                type="text"
                placeholder="e.g. ChubbyFIRE / Kids Grown"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:border-indigo-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Base Values On
              </label>
              <select
                value={cloneFromProfileId}
                onChange={(e) => setCloneFromProfileId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Start All at {currencySymbol}0.0</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    Clone from: {p.name} ({formatCurrency(profileTotals[p.id]?.monthly || 0, false, currency)}/mo)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Scale Multiplier (%)
              </label>
              <input
                type="number"
                min={0}
                max={500}
                step={5}
                value={scalePercent}
                onChange={(e) => setScalePercent(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition cursor-pointer"
              >
                Create Profile
              </button>
              <button
                type="button"
                onClick={() => setShowAddProfile(false)}
                className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Profile Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {profiles.map((prof) => {
            const tot = profileTotals[prof.id] || {
              monthly: 0,
              annual: 0,
              fireTarget: 0,
              oneTimeTotal: 0,
            };
            return (
              <div
                key={prof.id}
                className="relative rounded-xl bg-slate-950/80 border border-slate-800 p-4 flex flex-col justify-between hover:border-slate-700 transition"
                style={{ borderTopWidth: '3px', borderTopColor: prof.color }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: prof.color }}
                      />
                      <input
                        type="text"
                        value={prof.name}
                        onChange={(e) => handleRenameProfile(prof.id, e.target.value)}
                        className="bg-transparent text-sm font-semibold text-white border-b border-transparent hover:border-slate-700 focus:border-indigo-500 focus:outline-none truncate w-full"
                        title="Click to rename profile"
                      />
                      <Edit3 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    </div>
                    {profiles.length > 1 && (
                      <button
                        onClick={() => handleRemoveProfile(prof.id)}
                        title={`Remove ${prof.name} profile`}
                        className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="mt-3 flex items-baseline justify-between">
                    <div>
                      <div className="text-2xl font-bold text-white">
                        {formatCurrencyDecimal(tot.monthly, currency)}
                        <span className="text-xs font-normal text-slate-400">/mo</span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {formatCurrency(tot.annual, false, currency)} / year
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] uppercase tracking-wider text-slate-400">
                        FIRE Target ({safeWithdrawalRate}%)
                      </div>
                      <div
                        className="text-sm font-semibold"
                        style={{ color: prof.color }}
                      >
                        {formatCurrency(tot.fireTarget, true, currency)}
                      </div>
                    </div>
                  </div>
                  {tot.oneTimeTotal > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
                      <span className="text-amber-300/90 flex items-center gap-1">
                        <CalendarClock className="w-3.5 h-3.5" />
                        One-Time Lump Sums:
                      </span>
                      <span className="font-mono font-semibold text-amber-300">
                        {formatCurrency(tot.oneTimeTotal, false, currency)} (today&apos;s {currencySymbol})
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ONE-TIME EXPENSES SECTION (KIDS EDUCATION, WEDDING, MAJOR PURCHASES IN TODAY'S TERMS) */}
      <div className="bg-slate-900/90 border border-amber-500/30 rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-amber-400" />
              One-Time Expenses (Supplied in Today's Terms — e.g. Kids Education, College, Wedding)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Enter lump-sum expenses in today's dollars at the specific age they occur. The simulator automatically adjusts them for inflation at that future age without inflating your recurring monthly spend.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddOneTimeExpense}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-medium transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add One-Time Expense
          </button>
        </div>

        {oneTimeExpenses.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-900/90 border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-3 w-10 text-center">On</th>
                  <th className="py-2.5 px-3 min-w-[130px]">Base Category</th>
                  <th className="py-2.5 px-3 min-w-[200px]">One-Time Expense Name</th>
                  {profiles.map((prof) => (
                    <th
                      key={prof.id}
                      className="py-2.5 px-3 text-right min-w-[140px]"
                      style={{ color: prof.color }}
                    >
                      <div>{prof.name}</div>
                      <div className="text-[10px] font-normal text-slate-400">
                        Today&apos;s {currencySymbol} (↑/↓ ±500)
                      </div>
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-center min-w-[120px]">
                    Incurred At Age
                  </th>
                  <th className="py-2.5 px-3 w-10 text-center">Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {oneTimeExpenses.map((item) => (
                  <tr
                    key={item.id}
                    className={`transition ${
                      item.enabled ? 'hover:bg-slate-900/40' : 'opacity-45 bg-slate-950'
                    }`}
                  >
                    <td className="py-2 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) =>
                          handleItemFieldChange(item.id, 'enabled', e.target.checked)
                        }
                        className="rounded border-slate-700 bg-slate-900 text-amber-500 cursor-pointer"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        list="base-categories-list"
                        value={item.baseCategory}
                        onChange={(e) =>
                          handleItemFieldChange(item.id, 'baseCategory', e.target.value)
                        }
                        className="w-full bg-transparent text-slate-300 text-xs border-b border-transparent hover:border-slate-700 focus:border-indigo-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item.fineCategory}
                          onChange={(e) =>
                            handleItemFieldChange(item.id, 'fineCategory', e.target.value)
                          }
                          className="w-full bg-transparent text-white font-medium text-sm border-b border-transparent hover:border-slate-700 focus:border-indigo-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleToggleItemOneTime(item)}
                          title="Click to switch back to recurring monthly expense"
                          className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-semibold shrink-0 cursor-pointer hover:bg-amber-500/30"
                        >
                          One-Time
                        </button>
                      </div>
                    </td>
                    {profiles.map((prof) => (
                      <td key={prof.id} className="py-1.5 px-3 text-right">
                        <FormattedNumberInput
                          step={500}
                          min={0}
                          value={item.values[prof.id] ?? 0}
                          onChange={(val) =>
                            handleValueChange(item.id, prof.id, val)
                          }
                          title="One-time lump sum in today's dollars (Up/Down ±500)"
                          className="w-28 text-right px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-amber-200 text-sm font-mono focus:border-amber-500 focus:outline-none"
                        />
                      </td>
                    ))}
                    <td className="py-1.5 px-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <span className="text-xs text-slate-400">Age</span>
                        <input
                          type="number"
                          min={18}
                          max={110}
                          value={item.startAge ?? currentAge}
                          onChange={(e) => {
                            const ageVal =
                              e.target.value === ''
                                ? currentAge
                                : Number(e.target.value);
                            onUpdateExpenses(
                              expenses.map((ex) =>
                                ex.id === item.id
                                  ? { ...ex, startAge: ageVal, endAge: ageVal }
                                  : ex
                              )
                            );
                          }}
                          className="w-16 text-center px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono text-amber-300 focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      <button
                        onClick={() => handleDeleteExpense(item.id)}
                        className="p-1 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-5 text-center text-xs text-slate-400">
            No one-time expenses added yet. Click <span className="text-amber-300 font-medium">Add One-Time Expense</span> above to add a lump-sum milestone.
          </div>
        )}
      </div>

      {/* Recurring Expenses Section */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
        <datalist id="base-categories-list">
          {allCategories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <Receipt className="w-5 h-5 text-indigo-400" />
              Recurring Expenses ({recurringExpenseCount})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Edit monthly or annual budgets across all expenditure profiles and optionally set start/end ages for items like mortgage or daycare.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddExpenseItem}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition shadow-md shadow-indigo-950/50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Expense
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search expenses by Base Category or Fine Category (e.g. Mortgage, Day care, Travel)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-slate-800">
              <button
                onClick={() => {
                  setViewPeriod('monthly');
                  trackEvent('expense_view_option', {
                    option: 'period',
                    value: 'monthly',
                  });
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  viewPeriod === 'monthly'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Monthly ({currencySymbol}/mo)
              </button>
              <button
                onClick={() => {
                  setViewPeriod('annual');
                  trackEvent('expense_view_option', {
                    option: 'period',
                    value: 'annual',
                  });
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  viewPeriod === 'annual'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Annual ({currencySymbol}/yr)
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !groupByCategory;
                setGroupByCategory(next);
                trackEvent('expense_view_option', {
                  option: 'group_by_category',
                  value: next,
                });
              }}
              className={`px-3 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
                groupByCategory
                  ? 'bg-indigo-950/60 border-indigo-500/40 text-indigo-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              Group by Base Category
            </button>

            {groupByCategory && (
              <button
                type="button"
                onClick={handleToggleCollapseAll}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-800 bg-slate-950 hover:bg-slate-900 text-xs font-medium text-slate-300 hover:text-white transition cursor-pointer"
                title={
                  allCategoriesCollapsed
                    ? 'Expand all expense categories'
                    : 'Collapse all expense categories'
                }
              >
                {allCategoriesCollapsed ? (
                  <>
                    <ChevronsUpDown className="w-3.5 h-3.5 text-indigo-400" />
                    Expand All
                  </>
                ) : (
                  <>
                    <ChevronsDownUp className="w-3.5 h-3.5 text-indigo-400" />
                    Collapse All
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0 mr-1" />
          <button
            onClick={() => {
              setSelectedCategory('ALL');
              trackEvent('expense_category_filter', { category: 'ALL' });
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium shrink-0 transition cursor-pointer ${
              selectedCategory === 'ALL'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            All ({recurringExpenseCount})
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => {
                const next = selectedCategory === cat ? 'ALL' : cat;
                setSelectedCategory(next);
                trackEvent('expense_category_filter', {
                  category: next === 'ALL' ? 'ALL' : sanitizeCategory(next),
                });
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium shrink-0 transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Expenses Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900/90 border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-3 px-3 w-10 text-center">On</th>
                <th className="py-3 px-3 min-w-[140px]">Base Category</th>
                <th className="py-3 px-3 min-w-[200px]">Fine Category</th>
                {profiles.map((prof) => (
                  <th
                    key={prof.id}
                    className="py-3 px-3 text-right min-w-[140px]"
                    style={{ color: prof.color }}
                  >
                    <div>{prof.name}</div>
                    <div className="text-[10px] font-normal text-slate-400">
                      {viewPeriod === 'monthly'
                        ? `Per Month (${currencySymbol} • ↑/↓ ±50)`
                        : `Per Year (${currencySymbol} • ↑/↓ ±500)`}
                    </div>
                  </th>
                ))}
                <th className="py-3 px-3 text-center min-w-[165px]">
                  Active Ages
                  <div className="text-[10px] font-normal text-slate-500">
                    Start Age — End Age
                  </div>
                </th>
                <th className="py-3 px-3 w-10 text-center">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {groupByCategory
                ? Object.entries(groupedExpenses).map(([cat, items]) => {
                    const isCollapsed = !!collapsedCategories[cat];
                    const allEnabled = items.every((i) => i.enabled);
                    const mult = viewPeriod === 'annual' ? 12 : 1;

                    return (
                      <React.Fragment key={cat}>
                        {/* Category Header Row */}
                        <tr className="bg-slate-900/70 hover:bg-slate-900 transition">
                          <td className="py-2.5 px-3 text-center">
                            <button
                              onClick={() => handleToggleCategory(cat)}
                              title="Toggle entire category on/off"
                              className="text-indigo-400 hover:text-indigo-300 cursor-pointer"
                            >
                              {allEnabled ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 inline" />
                              ) : (
                                <Circle className="w-4 h-4 text-slate-500 inline" />
                              )}
                            </button>
                          </td>
                          <td colSpan={2} className="py-2.5 px-3 font-semibold text-indigo-200">
                            <button
                              onClick={() =>
                                setCollapsedCategories((prev) => ({
                                  ...prev,
                                  [cat]: !prev[cat],
                                }))
                              }
                              className="flex items-center gap-1.5 cursor-pointer hover:text-white"
                            >
                              {isCollapsed ? (
                                <ChevronRight className="w-4 h-4 text-slate-400" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-slate-400" />
                              )}
                              <span>{cat}</span>
                              <span className="text-xs font-normal text-slate-400 ml-1">
                                ({items.length} {items.length === 1 ? 'item' : 'items'})
                              </span>
                            </button>
                          </td>
                          {profiles.map((prof) => {
                            const catSubtotal = items
                              .filter((i) => i.enabled)
                              .reduce(
                                (s, i) => s + (Number(i.values[prof.id]) || 0) * mult,
                                0
                              );
                            return (
                              <td
                                key={prof.id}
                                className="py-2.5 px-3 text-right font-semibold text-slate-200"
                              >
                                {formatCurrencyDecimal(catSubtotal, currency)}
                              </td>
                            );
                          })}
                          <td colSpan={2} />
                        </tr>

                        {/* Category Items */}
                        {!isCollapsed &&
                          items.map((item) => {
                            return (
                              <tr
                                key={item.id}
                                className={`transition ${
                                  item.enabled
                                    ? 'hover:bg-slate-900/40'
                                    : 'opacity-45 bg-slate-950'
                                }`}
                              >
                                <td className="py-2 px-3 text-center">
                                  <input
                                    type="checkbox"
                                    checked={item.enabled}
                                    onChange={(e) =>
                                      handleItemFieldChange(
                                        item.id,
                                        'enabled',
                                        e.target.checked
                                      )
                                    }
                                    className="rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                  />
                                </td>
                                <td className="py-2 px-3">
                                  <input
                                    type="text"
                                    list="base-categories-list"
                                    value={item.baseCategory}
                                    onChange={(e) =>
                                      handleItemFieldChange(
                                        item.id,
                                        'baseCategory',
                                        e.target.value
                                      )
                                    }
                                    className="w-full bg-transparent text-slate-300 text-xs border-b border-transparent hover:border-slate-700 focus:border-indigo-500 focus:outline-none py-0.5"
                                  />
                                </td>
                                <td className="py-2 px-3">
                                  <input
                                    type="text"
                                    value={item.fineCategory}
                                    placeholder="(General)"
                                    onChange={(e) =>
                                      handleItemFieldChange(
                                        item.id,
                                        'fineCategory',
                                        e.target.value
                                      )
                                    }
                                    className="w-full bg-transparent text-white font-medium text-sm border-b border-transparent hover:border-slate-700 focus:border-indigo-500 focus:outline-none py-0.5"
                                  />
                                </td>
                                {profiles.map((prof) => {
                                  const rawMonthly = item.values[prof.id] ?? 0;
                                  const displayVal =
                                    viewPeriod === 'annual'
                                      ? Number((rawMonthly * 12).toFixed(1))
                                      : rawMonthly;
                                  return (
                                    <td key={prof.id} className="py-1.5 px-3 text-right">
                                      <FormattedNumberInput
                                        step={viewPeriod === 'annual' ? 500 : 50}
                                        min={0}
                                        value={displayVal}
                                        onChange={(val) =>
                                          handleValueChange(
                                            item.id,
                                            prof.id,
                                            val
                                          )
                                        }
                                        title={`Use Up/Down arrow keys to adjust by ${currencySymbol}${
                                          viewPeriod === 'annual' ? 500 : 50
                                        }`}
                                        className="w-28 text-right px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-white text-sm font-mono focus:border-indigo-500 focus:outline-none"
                                      />
                                    </td>
                                  );
                                })}
                                <td className="py-1.5 px-3 text-center">
                                  <div className="flex items-center justify-center gap-1">
                                    <input
                                      type="number"
                                      placeholder="Start"
                                      title="Optional age when this expense starts (e.g. College starts at 48, Long-term care at 75)"
                                      value={item.startAge ?? ''}
                                      onChange={(e) =>
                                        handleItemFieldChange(
                                          item.id,
                                          'startAge',
                                          e.target.value === ''
                                            ? undefined
                                            : Number(e.target.value)
                                        )
                                      }
                                      className="w-16 text-center px-1.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 focus:border-indigo-500 focus:outline-none"
                                    />
                                    <span className="text-slate-600 text-xs">–</span>
                                    <input
                                      type="number"
                                      placeholder="End"
                                      title="Optional age when this expense stops (e.g. Day care ends at 42, Mortgage ends at 62)"
                                      value={item.endAge ?? ''}
                                      onChange={(e) =>
                                        handleItemFieldChange(
                                          item.id,
                                          'endAge',
                                          e.target.value === ''
                                            ? undefined
                                            : Number(e.target.value)
                                        )
                                      }
                                      className="w-16 text-center px-1.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 focus:border-indigo-500 focus:outline-none"
                                    />
                                  </div>
                                </td>
                                <td className="py-1.5 px-3 text-center">
                                  <button
                                    onClick={() => handleDeleteExpense(item.id)}
                                    className="p-1 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                                    title="Delete expense row"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                      </React.Fragment>
                    );
                  })
                : filteredExpenses.map((item) => (
                    <tr
                      key={item.id}
                      className={`transition ${
                        item.enabled ? 'hover:bg-slate-900/40' : 'opacity-45 bg-slate-950'
                      }`}
                    >
                      <td className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={(e) =>
                            handleItemFieldChange(item.id, 'enabled', e.target.checked)
                          }
                          className="rounded border-slate-700 bg-slate-900 text-indigo-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          list="base-categories-list"
                          value={item.baseCategory}
                          onChange={(e) =>
                            handleItemFieldChange(item.id, 'baseCategory', e.target.value)
                          }
                          className="w-full bg-transparent text-slate-300 text-xs border-b border-transparent hover:border-slate-700 focus:border-indigo-500 focus:outline-none"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={item.fineCategory}
                          onChange={(e) =>
                            handleItemFieldChange(item.id, 'fineCategory', e.target.value)
                          }
                          className="w-full bg-transparent text-white font-medium text-sm border-b border-transparent hover:border-slate-700 focus:border-indigo-500 focus:outline-none"
                        />
                      </td>
                      {profiles.map((prof) => {
                        const rawMonthly = item.values[prof.id] ?? 0;
                        const displayVal =
                          viewPeriod === 'annual'
                            ? Number((rawMonthly * 12).toFixed(1))
                            : rawMonthly;
                        return (
                          <td key={prof.id} className="py-1.5 px-3 text-right">
                            <FormattedNumberInput
                              step={viewPeriod === 'annual' ? 500 : 50}
                              min={0}
                              value={displayVal}
                              onChange={(val) =>
                                handleValueChange(item.id, prof.id, val)
                              }
                              title={`Use Up/Down arrow keys to adjust by ${currencySymbol}${
                                viewPeriod === 'annual' ? 500 : 50
                              }`}
                              className="w-28 text-right px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-white text-sm font-mono focus:border-indigo-500 focus:outline-none"
                            />
                          </td>
                        );
                      })}
                      <td className="py-1.5 px-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <input
                            type="number"
                            placeholder="Start"
                            title="Optional age when this expense starts"
                            value={item.startAge ?? ''}
                            onChange={(e) =>
                              handleItemFieldChange(
                                item.id,
                                'startAge',
                                e.target.value === '' ? undefined : Number(e.target.value)
                              )
                            }
                            className="w-16 text-center px-1.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 focus:border-indigo-500 focus:outline-none"
                          />
                          <span className="text-slate-600 text-xs">–</span>
                          <input
                            type="number"
                            placeholder="End"
                            title="Optional age when this expense stops"
                            value={item.endAge ?? ''}
                            onChange={(e) =>
                              handleItemFieldChange(
                                item.id,
                                'endAge',
                                e.target.value === '' ? undefined : Number(e.target.value)
                              )
                            }
                            className="w-16 text-center px-1.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                      </td>
                      <td className="py-1.5 px-3 text-center">
                        <button
                          onClick={() => handleDeleteExpense(item.id)}
                          className="p-1 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
            </tbody>

            {/* Grand Totals Footer */}
            <tfoot>
              <tr className="bg-slate-900 border-t-2 border-indigo-500/40 font-bold text-white">
                <td colSpan={3} className="py-3.5 px-4 text-sm">
                  TOTAL ({viewPeriod === 'monthly' ? 'Per Month' : 'Per Year'})
                </td>
                {profiles.map((prof) => {
                  const tot = profileTotals[prof.id] || { monthly: 0, annual: 0 };
                  return (
                    <td
                      key={prof.id}
                      className="py-3.5 px-3 text-right text-base font-mono"
                      style={{ color: prof.color }}
                    >
                      {formatCurrencyDecimal(
                        viewPeriod === 'monthly' ? tot.monthly : tot.annual,
                        currency
                      )}
                    </td>
                  );
                })}
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
