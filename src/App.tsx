import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  BarChart2,
  Sliders,
  Wallet,
  Download,
  Upload,
  Save,
  RotateCcw,
  Check,
  FileJson,
  Users,
  ChevronDown,
  Sun,
  Moon,
} from 'lucide-react';
import { useTheme } from './ThemeContext';
import { RetirementPlanData, SampleProfilePreset } from './types';
import {
  DEFAULT_PLAN_DATA,
  DEFAULT_SAMPLE_PROFILE_ID,
} from './defaultData';
import {
  SAMPLE_PROFILES,
  clonePlanData,
  getSampleProfileSummary,
  isPlanModifiedFromPresets,
} from './sampleProfiles';
import {
  simulateRetirementPlan,
  normalizeImportedJson,
  formatCurrency,
} from './simulation';
import { ExpensesSection } from './components/ExpensesSection';
import { AssetsAndIncomeSection } from './components/AssetsAndIncomeSection';
import { ComparisonGraphsSection } from './components/ComparisonGraphsSection';
import { InflationHistoryModal } from './components/InflationHistoryModal';
import { SampleProfileConfirmModal } from './components/SampleProfileConfirmModal';
import {
  WhenFireLandingPage,
  SimulatorSection,
} from './components/WebsiteSections';

const STORAGE_KEY = 'whenfire_retirement_plan_v2';
const ACTIVE_PRESET_KEY = 'whenfire_active_preset_v2';

type ActiveView = 'welcome' | SimulatorSection;

function getInitialView(): ActiveView {
  if (typeof window === 'undefined') return 'welcome';
  const hash = window.location.hash.replace('#', '');
  if (hash === 'dashboard' || hash === 'simulator') return 'dashboard';
  if (hash === 'expenses') return 'expenses';
  if (hash === 'assets-income' || hash === 'assets') return 'assets-income';
  return 'welcome';
}

export const App: React.FC = () => {
  const { isDark, toggleTheme } = useTheme();
  const [planData, setPlanData] = useState<RetirementPlanData>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return normalizeImportedJson(JSON.parse(saved), DEFAULT_PLAN_DATA);
      }
    } catch {
      // Fallback to default
    }
    return clonePlanData(DEFAULT_PLAN_DATA);
  });

  const [activePresetId, setActivePresetId] = useState<string | null>(() => {
    try {
      const savedPreset = localStorage.getItem(ACTIVE_PRESET_KEY);
      if (savedPreset !== null) {
        return savedPreset || null;
      }
      if (localStorage.getItem(STORAGE_KEY)) {
        return null;
      }
    } catch {
      // Ignore storage access errors
    }
    return DEFAULT_SAMPLE_PROFILE_ID;
  });

  const [activeView, setActiveView] = useState<ActiveView>(getInitialView);
  const [lastSimulatorTab, setLastSimulatorTab] = useState<SimulatorSection>(() => {
    const initial = getInitialView();
    return initial === 'welcome' ? 'dashboard' : initial;
  });
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [customFilename, setCustomFilename] = useState<string>('retirement-plan.json');
  const [showSaveMenu, setShowSaveMenu] = useState<boolean>(false);
  const [showSampleMenu, setShowSampleMenu] = useState<boolean>(false);
  const [showInflationModal, setShowInflationModal] = useState<boolean>(false);
  const [pendingPreset, setPendingPreset] = useState<SampleProfilePreset | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveMenuRef = useRef<HTMLDivElement | null>(null);
  const sampleMenuRef = useRef<HTMLDivElement | null>(null);

  const openSimulatorSection = (section: SimulatorSection) => {
    setLastSimulatorTab(section);
    setActiveView(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openWelcomePage = () => {
    setActiveView('welcome');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(planData));
    } catch {
      // Ignore storage quota errors
    }
  }, [planData]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_PRESET_KEY, activePresetId || '');
    } catch {
      // Ignore storage quota errors
    }
  }, [activePresetId]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (saveMenuRef.current && !saveMenuRef.current.contains(target)) {
        setShowSaveMenu(false);
      }
      if (sampleMenuRef.current && !sampleMenuRef.current.contains(target)) {
        setShowSampleMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const simulationResults = useMemo(
    () => simulateRetirementPlan(planData),
    [planData]
  );

  const totalCurrentAssets = useMemo(
    () =>
      planData.assets
        .filter((a) => a.enabled)
        .reduce((sum, a) => sum + a.balance, 0),
    [planData.assets]
  );

  const isPlanModified = useMemo(
    () => isPlanModifiedFromPresets(planData, activePresetId),
    [planData, activePresetId]
  );

  const applyPresetDirectly = (preset: SampleProfilePreset) => {
    setPlanData(clonePlanData(preset.data));
    setActivePresetId(preset.id);
    setPendingPreset(null);
    openSimulatorSection('dashboard');
    setSaveStatus(`Loaded "${preset.title}"`);
    setTimeout(() => setSaveStatus(null), 3500);
  };

  const handleRequestLoadPreset = (preset: SampleProfilePreset) => {
    setShowSampleMenu(false);
    setShowSaveMenu(false);
    if (!isPlanModified) {
      applyPresetDirectly(preset);
      return;
    }
    setPendingPreset(preset);
  };

  const handleConfirmLoadPreset = () => {
    if (!pendingPreset) return;
    applyPresetDirectly(pendingPreset);
  };

  const handleSaveToWorkspaceJson = async (filenameToSave = customFilename) => {
    try {
      const res = await fetch('/api/save-json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: filenameToSave,
          data: planData,
        }),
      });
      if (res.ok) {
        const result = await res.json();
        setSaveStatus(`Saved to ${result.savedTo}`);
      } else {
        handleDownloadJson(filenameToSave, planData);
        setSaveStatus(`Downloaded ${filenameToSave}`);
      }
    } catch {
      handleDownloadJson(filenameToSave, planData);
      setSaveStatus(`Downloaded ${filenameToSave}`);
    }
    setTimeout(() => setSaveStatus(null), 3500);
    setShowSaveMenu(false);
  };

  const handleDownloadJson = (filename: string, payload: unknown) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.json') ? filename : `${filename}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportExpensesOnly = () => {
    const expensesOnly = {
      profiles: planData.profiles.map((p) => {
        const monthlyTotal = planData.expenses
          .filter((e) => e.enabled && !e.isOneTime)
          .reduce((s, e) => s + (Number(e.values[p.id]) || 0), 0);
        return {
          id: p.id,
          name: p.name,
          monthlyTotal: Number(monthlyTotal.toFixed(2)),
        };
      }),
      expenses: planData.expenses.map((e) => {
        const row: Record<string, string | number | boolean | undefined> = {
          id: e.id,
          baseCategory: e.baseCategory,
          fineCategory: e.fineCategory,
          enabled: e.enabled,
          ...(e.isOneTime ? { isOneTime: true } : {}),
          ...(e.startAge !== undefined ? { startAge: e.startAge } : {}),
          ...(e.endAge !== undefined ? { endAge: e.endAge } : {}),
        };
        for (const p of planData.profiles) {
          row[p.id] = e.values[p.id] ?? 0;
        }
        return row;
      }),
    };
    handleDownloadJson('expenses.json', expensesOnly);
    setSaveStatus('Downloaded expenses.json');
    setTimeout(() => setSaveStatus(null), 3000);
    setShowSaveMenu(false);
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(String(event.target?.result || '{}'));
        const normalized = normalizeImportedJson(parsed, planData);
        setPlanData(normalized);
        setActivePresetId(null);
        setSaveStatus(`Loaded ${file.name}`);
        setTimeout(() => setSaveStatus(null), 3500);
      } catch (err) {
        alert(
          `Could not parse JSON file: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetDefaults = () => {
    const targetPreset =
      SAMPLE_PROFILES.find((p) => p.id === activePresetId) ||
      SAMPLE_PROFILES.find((p) => p.id === DEFAULT_SAMPLE_PROFILE_ID) ||
      SAMPLE_PROFILES[0];
    if (!isPlanModified) {
      setSaveStatus('Already at sample profile defaults');
      setTimeout(() => setSaveStatus(null), 3000);
      return;
    }
    handleRequestLoadPreset(targetPreset);
  };

  const { assumptions } = planData;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* TOP BAR */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-slate-950/90 border-b border-slate-800/90 px-4 sm:px-6 lg:px-8 py-3">
        <div className="max-w-[1760px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => openWelcomePage()}
              className="flex items-center gap-2.5 text-left group cursor-pointer"
              title="Go to Welcome"
            >
              <img
                src={`${import.meta.env.BASE_URL}logo-whenfire.svg`}
                alt="whenFIRE.fyi logo"
                className="w-9 h-9 rounded-xl shadow-lg shadow-indigo-950/60"
              />
              <h1 className="text-lg font-extrabold tracking-tight text-white group-hover:text-indigo-200 transition">
                whenFIRE<span className="text-orange-400">.fyi</span>
              </h1>
            </button>

            <nav className="flex items-center gap-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => openWelcomePage()}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  activeView === 'welcome'
                    ? 'bg-slate-800 text-white font-semibold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                Welcome
              </button>
              <button
                type="button"
                onClick={() => openSimulatorSection(lastSimulatorTab)}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  activeView !== 'welcome'
                    ? 'bg-indigo-600/20 text-indigo-200 border border-indigo-500/40 font-semibold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                Simulator
              </button>
            </nav>
          </div>

          {/* Sample Profiles + Save / Export / Load JSON Controls */}
          <div className="flex items-center gap-2 flex-wrap relative">
            {saveStatus && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-950/90 border border-emerald-500/40 text-emerald-300 text-xs font-medium">
                <Check className="w-3.5 h-3.5" />
                {saveStatus}
              </span>
            )}

            <div className="relative" ref={sampleMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setShowSampleMenu((prev) => !prev);
                  setShowSaveMenu(false);
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-indigo-400" />
                <span>Sample Profiles</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {showSampleMenu && (
                <div className="absolute right-0 mt-2 w-88 sm:w-96 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-3 z-50 space-y-2">
                  <div className="px-2 pt-1 pb-2 border-b border-slate-800">
                    <div className="text-xs font-bold text-white">
                      Load a Sample Profile
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Each preset includes Frugal, Moderate &amp; FatFIRE spending
                      tiers. Confirmation is only asked if you have updated values.
                    </p>
                  </div>
                  <div className="space-y-1.5 max-h-[65vh] overflow-y-auto">
                    {SAMPLE_PROFILES.map((preset) => {
                      const summary = getSampleProfileSummary(preset);
                      const isActive = activePresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleRequestLoadPreset(preset)}
                          className={`w-full text-left p-2 rounded-xl border transition cursor-pointer flex items-center gap-3 ${
                            isActive
                              ? 'bg-indigo-950/50 border-indigo-500/50'
                              : 'bg-slate-950/80 hover:bg-slate-800/80 border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          <img
                            src={`${import.meta.env.BASE_URL}${preset.image}`}
                            alt={preset.imageAlt}
                            className="w-16 h-11 rounded-lg object-cover border border-slate-800 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-white truncate">
                                {preset.title}
                              </span>
                              {isActive && (
                                <span className="text-[10px] font-semibold text-emerald-300 shrink-0">
                                  {isPlanModified ? 'Customized' : 'Active'}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                              {preset.subtitle}
                            </div>
                            <div className="flex items-center gap-3 text-[10px] font-mono text-slate-400 mt-1">
                              <span>
                                Portfolio:{' '}
                                <strong className="text-emerald-400">
                                  {formatCurrency(summary.totalAssets)}
                                </strong>
                              </span>
                              <span>
                                Income:{' '}
                                <strong className="text-sky-400">
                                  {formatCurrency(summary.annualGrossIncome)}
                                </strong>
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="relative" ref={saveMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setShowSaveMenu((prev) => !prev);
                  setShowSampleMenu(false);
                }}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition shadow-md shadow-indigo-950/50 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Save / Export JSON
              </button>

              {showSaveMenu && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-4 z-50 space-y-3">
                  <div className="text-xs font-semibold text-white">
                    Save Plan or Expenses to JSON File
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Target JSON Filename
                    </label>
                    <input
                      type="text"
                      value={customFilename}
                      onChange={(e) => setCustomFilename(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  {import.meta.env.DEV && (
                    <button
                      type="button"
                      onClick={() => handleSaveToWorkspaceJson(customFilename)}
                      className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Locally ({customFilename})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      handleDownloadJson(customFilename, planData);
                      setSaveStatus(`Downloaded ${customFilename}`);
                      setTimeout(() => setSaveStatus(null), 3000);
                      setShowSaveMenu(false);
                    }}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Full Plan JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleExportExpensesOnly}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    Download Expenses-Only JSON
                  </button>
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJsonFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Load JSON
            </button>

            <button
              type="button"
              onClick={handleResetDefaults}
              title="Reset to sample profile defaults"
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white text-xs transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
          isPlanModified={isPlanModified}
                  <Moon className="w-3.5 h-3.5 text-indigo-400" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {activeView === 'welcome' ? (
        <WhenFireLandingPage
          activePresetId={activePresetId}
          isPlanModified={isPlanModified}
          onSelectSampleProfile={handleRequestLoadPreset}
          onOpenSimulator={(section) => openSimulatorSection(section)}
        />
      ) : (
        <>
          {/* GLOBAL ASSUMPTIONS & DEDICATED 3-TAB BAR */}
          <div className="tab-strip-shell border-b px-4 sm:px-6 lg:px-8 pt-5">
            <div className="max-w-[1760px] mx-auto space-y-5">
              {/* Quick Global Parameters */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4 items-center">
                <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800">
                  <label className="block text-[10px] uppercase tracking-wider text-slate-400">
                    Current Age
                  </label>
                  <input
                    type="number"
                    min={18}
                    max={95}
                    value={assumptions.currentAge}
                    onChange={(e) =>
                      setPlanData({
                        ...planData,
                        assumptions: {
                          ...assumptions,
                          currentAge: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full bg-transparent text-base font-bold text-white font-mono focus:outline-none mt-0.5"
                  />
                </div>

                <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800">
                  <label className="block text-[10px] uppercase tracking-wider text-amber-400">
                    Target Retire Age
                  </label>
                  <input
                    type="number"
                    min={assumptions.currentAge}
                    max={100}
                    value={assumptions.retirementAge}
                    onChange={(e) =>
                      setPlanData({
                        ...planData,
                        assumptions: {
                          ...assumptions,
                          retirementAge: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full bg-transparent text-base font-bold text-amber-300 font-mono focus:outline-none mt-0.5"
                  />
                </div>

                <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800">
                  <label className="block text-[10px] uppercase tracking-wider text-slate-400">
                    Plan Until Age
                  </label>
                  <input
                    type="number"
                    min={assumptions.retirementAge + 1}
                    max={115}
                    value={assumptions.lifeExpectancy}
                    onChange={(e) =>
                      setPlanData({
                        ...planData,
                        assumptions: {
                          ...assumptions,
                          lifeExpectancy: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full bg-transparent text-base font-bold text-white font-mono focus:outline-none mt-0.5"
                  />
                </div>

                <div
                  onClick={() => setShowInflationModal(true)}
                  title="Click to view 30-year US Inflation history & apply recommended rate"
                  className="p-2.5 rounded-xl bg-slate-950/90 border border-indigo-500/40 hover:border-indigo-400 transition cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <label className="block text-[10px] uppercase tracking-wider text-indigo-300 group-hover:text-indigo-200 cursor-pointer">
                      Inflation (% / yr)
                    </label>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-950 text-indigo-300 border border-indigo-500/30">
                      30Y Chart ↗
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-0.5">
                    <input
                      type="number"
                      step="0.25"
                      min={0}
                      max={15}
                      value={assumptions.inflationRate}
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowInflationModal(true);
                      }}
                      onChange={(e) =>
                        setPlanData({
                          ...planData,
                          assumptions: {
                            ...assumptions,
                            inflationRate: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full bg-transparent text-base font-bold text-white font-mono focus:outline-none cursor-pointer"
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800">
                  <label className="block text-[10px] uppercase tracking-wider text-slate-400">
                    Target SWR (%)
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min={1}
                    max={10}
                    value={assumptions.safeWithdrawalRate}
                    onChange={(e) =>
                      setPlanData({
                        ...planData,
                        assumptions: {
                          ...assumptions,
                          safeWithdrawalRate: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full bg-transparent text-base font-bold text-indigo-400 font-mono focus:outline-none mt-0.5"
                  />
                </div>

                <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Current Portfolio
                  </div>
                  <div className="text-base font-bold text-emerald-400 font-mono mt-0.5">
                    {formatCurrency(totalCurrentAssets, true)}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-col justify-between">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Dollar Display
                  </div>
                  <button
                    onClick={() =>
                      setPlanData({
                        ...planData,
                        assumptions: {
                          ...assumptions,
                          showRealDollars: !assumptions.showRealDollars,
                        },
                      })
                    }
                    className="mt-1 text-left text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                  >
                    {assumptions.showRealDollars
                      ? "Today's Real $"
                      : 'Nominal Future $'}{' '}
                    ⇄
                  </button>
                </div>
              </div>

              {/* Dedicated 3-Part Tab Strip */}
              <div
                role="tablist"
                aria-label="Simulator sections"
                className="flex flex-col md:flex-row items-stretch gap-3 -mb-px"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'dashboard'}
                  onClick={() => openSimulatorSection('dashboard')}
                  className={`group flex-1 flex items-center gap-3 px-4 py-3 rounded-t-xl border border-b-0 border-t-2 text-left transition cursor-pointer ${
                    activeView === 'dashboard'
                      ? 'tab-active border-t-indigo-400 text-white relative z-10 pb-[13px]'
                      : 'tab-inactive border-t-transparent text-slate-400 hover:text-slate-100 mb-px'
                  }`}
                >
                  <BarChart2
                    className={`w-4 h-4 shrink-0 transition ${
                      activeView === 'dashboard'
                        ? 'text-indigo-400'
                        : 'text-slate-500 group-hover:text-indigo-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-semibold truncate ${
                        activeView === 'dashboard' ? 'text-white' : 'text-slate-300 group-hover:text-white'
                      }`}
                    >
                      Comparison Graphs &amp; Source Drawdown
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      Trajectories, FIRE ages &amp; sequential bucket draws
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'expenses'}
                  onClick={() => openSimulatorSection('expenses')}
                  className={`group flex-1 flex items-center gap-3 px-4 py-3 rounded-t-xl border border-b-0 border-t-2 text-left transition cursor-pointer ${
                    activeView === 'expenses'
                      ? 'tab-active border-t-emerald-400 text-white relative z-10 pb-[13px]'
                      : 'tab-inactive border-t-transparent text-slate-400 hover:text-slate-100 mb-px'
                  }`}
                >
                  <Sliders
                    className={`w-4 h-4 shrink-0 transition ${
                      activeView === 'expenses'
                        ? 'text-emerald-400'
                        : 'text-slate-500 group-hover:text-emerald-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-semibold truncate ${
                        activeView === 'expenses' ? 'text-white' : 'text-slate-300 group-hover:text-white'
                      }`}
                    >
                      Expenses
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      Lifestyle tiers, budgets &amp; one-time milestones
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'assets-income'}
                  onClick={() => openSimulatorSection('assets-income')}
                  className={`group flex-1 flex items-center gap-3 px-4 py-3 rounded-t-xl border border-b-0 border-t-2 text-left transition cursor-pointer ${
                    activeView === 'assets-income'
                      ? 'tab-active border-t-sky-400 text-white relative z-10 pb-[13px]'
                      : 'tab-inactive border-t-transparent text-slate-400 hover:text-slate-100 mb-px'
                  }`}
                >
                  <Wallet
                    className={`w-4 h-4 shrink-0 transition ${
                      activeView === 'assets-income'
                        ? 'text-sky-400'
                        : 'text-slate-500 group-hover:text-sky-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-semibold truncate ${
                        activeView === 'assets-income' ? 'text-white' : 'text-slate-300 group-hover:text-white'
                      }`}
                    >
                      Assets &amp; Income
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      Account buckets, returns, taxes &amp; income streams
                    </div>
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* MAIN CONTENT (ENTIRE SELECTED SHEET) */}
          <div className="flex-1 selected-sheet">
            <main className="max-w-[1760px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
              {activeView === 'dashboard' && (
                <ComparisonGraphsSection
                  data={planData}
                  results={simulationResults}
                />
              )}

              {activeView === 'expenses' && (
                <ExpensesSection
                  profiles={planData.profiles}
                  expenses={planData.expenses}
                  safeWithdrawalRate={planData.assumptions.safeWithdrawalRate}
                  currentAge={planData.assumptions.currentAge}
                  onUpdateProfiles={(profiles) =>
                    setPlanData((prev) => ({ ...prev, profiles }))
                  }
                  onUpdateExpenses={(expenses) =>
                    setPlanData((prev) => ({ ...prev, expenses }))
                  }
                />
              )}

              {activeView === 'assets-income' && (
                <AssetsAndIncomeSection
                  assets={planData.assets}
                  incomes={planData.incomes}
                  assumptions={planData.assumptions}
                  onUpdateAssets={(assets) =>
                    setPlanData((prev) => ({ ...prev, assets }))
                  }
                  onUpdateIncomes={(incomes) =>
                    setPlanData((prev) => ({ ...prev, incomes }))
                  }
                  onUpdateAssumptions={(assumptions) =>
                    setPlanData((prev) => ({ ...prev, assumptions }))
                  }
                />
              )}
            </main>
          </div>
        </>
      )}

      {showInflationModal && (
        <InflationHistoryModal
          currentInflationRate={assumptions.inflationRate}
          onApplyRate={(rate) => {
            setPlanData((prev) => ({
              ...prev,
              assumptions: {
                ...prev.assumptions,
                inflationRate: rate,
              },
            }));
            setSaveStatus(`Applied ${rate}% US Inflation rate`);
            setTimeout(() => setSaveStatus(null), 3000);
          }}
          onClose={() => setShowInflationModal(false)}
        />
      )}

      {pendingPreset && (
        <SampleProfileConfirmModal
          preset={pendingPreset}
          onConfirm={handleConfirmLoadPreset}
          onCancel={() => setPendingPreset(null)}
        />
      )}
    </div>
  );
};
export default App;
