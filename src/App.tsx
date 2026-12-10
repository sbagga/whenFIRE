import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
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
  CloudUpload,
} from 'lucide-react';
import { useTheme } from './ThemeContext';
import { useAuth } from './AuthContext';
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
import { CloudAccountMenu, GoogleGIcon } from './components/CloudAccountMenu';
import { CloudSyncModal } from './components/CloudSyncModal';
import {
  WhenFireLandingPage,
  SimulatorSection,
} from './components/WebsiteSections';
import {
  SavedCloudProfile,
  deleteCloudProfile,
  formatFirebaseError,
  getActiveCloudProfileId,
  listCloudProfiles,
  sanitizeProfileName,
  saveCloudProfile,
  setActiveCloudProfileId,
} from './services/cloudProfiles';
import {
  trackEvent,
  trackPageView,
  trackDebouncedEvent,
  bucketAge,
  bucketCurrency,
  bucketRate,
} from './analytics';

const STORAGE_KEY = 'whenfire_retirement_plan_v2';
const ACTIVE_PRESET_KEY = 'whenfire_active_preset_v2';
const CLOUD_AUTOSAVE_KEY = 'whenfire_cloud_autosave_v1';

type ActiveView = 'welcome' | SimulatorSection;

const VIEW_TITLES: Record<ActiveView, string> = {
  welcome: 'whenFIRE.fyi — Retire Informed | Free FIRE & FatFIRE Calculator',
  dashboard: 'Net Worth & FIRE Simulator — whenFIRE.fyi',
  expenses: 'Expenses & Lifestyle Profiles — whenFIRE.fyi',
  'assets-income': 'Assets & Income Streams — whenFIRE.fyi',
};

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
  const {
    user,
    isConfigured: isFirebaseConfigured,
    signInWithGoogle,
  } = useAuth();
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
  const [showCloudMenu, setShowCloudMenu] = useState<boolean>(false);
  const [showFirebaseSetupModal, setShowFirebaseSetupModal] = useState<boolean>(false);
  const [showInflationModal, setShowInflationModal] = useState<boolean>(false);
  const [pendingPreset, setPendingPreset] = useState<{
    preset: SampleProfilePreset;
    source: 'landing_tile' | 'header_menu' | 'reset_button';
  } | null>(null);

  // Cloud profile sync state (Firestore: users/{uid}/plans/{planId})
  const [cloudProfiles, setCloudProfiles] = useState<SavedCloudProfile[]>([]);
  const [activeCloudProfileId, setActiveCloudProfileIdState] = useState<string | null>(null);
  const [cloudProfileName, setCloudProfileName] = useState<string>('My Retirement Plan');
  const [lastSyncedPlanJson, setLastSyncedPlanJson] = useState<string | null>(null);
  const [lastSyncedName, setLastSyncedName] = useState<string | null>(null);
  const [cloudBusy, setCloudBusy] = useState<boolean>(false);
  const [cloudLoadingList, setCloudLoadingList] = useState<boolean>(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [pendingCloudSync, setPendingCloudSync] = useState<SavedCloudProfile | null>(null);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CLOUD_AUTOSAVE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveMenuRef = useRef<HTMLDivElement | null>(null);
  const sampleMenuRef = useRef<HTMLDivElement | null>(null);
  const hasTrackedFirstCustomEdit = useRef<boolean>(false);
  const loadedUidRef = useRef<string | null>(null);
  const latestPlanDataRef = useRef<RetirementPlanData>(planData);
  const latestIsModifiedRef = useRef<boolean>(false);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, durationMs = 3500) => {
    setSaveStatus(message);
    if (statusTimerRef.current) {
      clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = setTimeout(() => {
      setSaveStatus(null);
    }, durationMs);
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

  latestPlanDataRef.current = planData;
  latestIsModifiedRef.current = isPlanModified;

  const currentPlanJson = useMemo(() => JSON.stringify(planData), [planData]);

  const hasUnsavedCloudChanges = useMemo(() => {
    if (!activeCloudProfileId || lastSyncedPlanJson === null) return true;
    return (
      currentPlanJson !== lastSyncedPlanJson ||
      sanitizeProfileName(cloudProfileName) !== (lastSyncedName || '')
    );
  }, [
    activeCloudProfileId,
    lastSyncedPlanJson,
    currentPlanJson,
    cloudProfileName,
    lastSyncedName,
  ]);

  const applyCloudProfileToWorkspace = useCallback(
    (profile: SavedCloudProfile, options?: { openDashboard?: boolean; silent?: boolean }) => {
      const cloned = clonePlanData(profile.planData);
      setPlanData(cloned);
      setActivePresetId(profile.activePresetId);
      setActiveCloudProfileIdState(profile.id);
      setCloudProfileName(profile.name);
      setLastSyncedPlanJson(JSON.stringify(cloned));
      setLastSyncedName(profile.name);
      setPendingCloudSync(null);
      setShowCloudMenu(false);
      if (options?.openDashboard) {
        setLastSimulatorTab('dashboard');
        setActiveView('dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      if (!options?.silent) {
        showToast(`Loaded "${profile.name}" from Cloud`);
      }
    },
    [showToast]
  );

  const refreshCloudProfiles = useCallback(async (uid: string) => {
    setCloudLoadingList(true);
    setCloudError(null);
    try {
      const profiles = await listCloudProfiles(uid);
      setCloudProfiles(profiles);
    } catch (err) {
      setCloudError(formatFirebaseError(err));
    } finally {
      setCloudLoadingList(false);
    }
  }, []);

  // Sync saved cloud profiles when Google user signs in or out
  useEffect(() => {
    if (!user) {
      loadedUidRef.current = null;
      setCloudProfiles([]);
      setActiveCloudProfileIdState(null);
      setLastSyncedPlanJson(null);
      setLastSyncedName(null);
      setPendingCloudSync(null);
      setCloudError(null);
      setShowCloudMenu(false);
      return;
    }

    if (loadedUidRef.current === user.uid) return;
    loadedUidRef.current = user.uid;

    let cancelled = false;
    setCloudLoadingList(true);
    setCloudError(null);

    void Promise.all([
      listCloudProfiles(user.uid),
      getActiveCloudProfileId(user.uid),
    ])
      .then(([profiles, savedActiveId]) => {
        if (cancelled) return;
        setCloudProfiles(profiles);

        if (profiles.length === 0) {
          setActiveCloudProfileIdState(null);
          setLastSyncedPlanJson(null);
          setLastSyncedName(null);
          return;
        }

        const preferred =
          (savedActiveId
            ? profiles.find((p) => p.id === savedActiveId)
            : undefined) || profiles[0];

        const localJson = JSON.stringify(latestPlanDataRef.current);
        const preferredJson = JSON.stringify(clonePlanData(preferred.planData));

        if (localJson === preferredJson) {
          // Local browser already matches the saved cloud profile (e.g. page reload)
          setActiveCloudProfileIdState(preferred.id);
          setCloudProfileName(preferred.name);
          setLastSyncedPlanJson(preferredJson);
          setLastSyncedName(preferred.name);
          return;
        }

        if (!latestIsModifiedRef.current) {
          // Local browser only has an unmodified sample preset -> load cloud profile automatically
          applyCloudProfileToWorkspace(preferred, { openDashboard: false });
          trackEvent('cloud_profile_load', { source: 'auto_sign_in' });
        } else {
          // Local browser has custom edits AND cloud has saved profiles -> ask cleanly
          setPendingCloudSync(preferred);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setCloudError(formatFirebaseError(err));
      })
      .finally(() => {
        if (!cancelled) setCloudLoadingList(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, applyCloudProfileToWorkspace]);

  const handleSaveCloudProfile = useCallback(
    async (options?: {
      asNew?: boolean;
      overrideName?: string;
      silent?: boolean;
      source?: string;
    }) => {
      if (!user) return;
      const asNew = Boolean(options?.asNew);
      const existing =
        !asNew && activeCloudProfileId
          ? cloudProfiles.find((p) => p.id === activeCloudProfileId) || null
          : null;

      const baseName = options?.overrideName ?? cloudProfileName;
      const targetName =
        asNew && existing && sanitizeProfileName(baseName) === existing.name
          ? sanitizeProfileName(`${existing.name} (Copy)`)
          : sanitizeProfileName(baseName);

      setCloudBusy(true);
      setCloudError(null);
      try {
        const saved = await saveCloudProfile(user.uid, {
          id: existing?.id,
          name: targetName,
          planData: latestPlanDataRef.current,
          activePresetId,
          createdAt: existing?.createdAt,
        });

        setCloudProfiles((prev) => {
          const rest = prev.filter((p) => p.id !== saved.id);
          return [saved, ...rest];
        });
        setActiveCloudProfileIdState(saved.id);
        setCloudProfileName(saved.name);
        setLastSyncedPlanJson(JSON.stringify(latestPlanDataRef.current));
        setLastSyncedName(saved.name);
        setPendingCloudSync(null);

        trackEvent('cloud_profile_save', {
          mode: existing ? 'update' : 'create',
          source: options?.source || 'cloud_menu',
          profile_count: latestPlanDataRef.current.profiles.length,
        });

        if (!options?.silent) {
          showToast(`Saved "${saved.name}" to Cloud`);
        }
      } catch (err) {
        setCloudError(formatFirebaseError(err));
        setShowCloudMenu(true);
      } finally {
        setCloudBusy(false);
      }
    },
    [user, activeCloudProfileId, cloudProfiles, cloudProfileName, activePresetId, showToast]
  );

  const handleLoadCloudProfile = useCallback(
    (profile: SavedCloudProfile) => {
      applyCloudProfileToWorkspace(profile, { openDashboard: true });
      trackEvent('cloud_profile_load', { source: 'cloud_menu' });
      if (user) {
        void setActiveCloudProfileId(user.uid, profile.id).catch(() => {
          // Non-blocking pointer update
        });
      }
    },
    [applyCloudProfileToWorkspace, user]
  );

  const handleDeleteCloudProfile = useCallback(
    async (profile: SavedCloudProfile) => {
      if (!user) return;
      setCloudBusy(true);
      setCloudError(null);
      try {
        const wasActive = profile.id === activeCloudProfileId;
        await deleteCloudProfile(user.uid, profile.id, wasActive);
        setCloudProfiles((prev) => prev.filter((p) => p.id !== profile.id));
        if (wasActive) {
          setActiveCloudProfileIdState(null);
          setLastSyncedPlanJson(null);
          setLastSyncedName(null);
        }
        trackEvent('cloud_profile_delete', {});
        showToast(`Deleted "${profile.name}" from Cloud`);
      } catch (err) {
        setCloudError(formatFirebaseError(err));
      } finally {
        setCloudBusy(false);
      }
    },
    [user, activeCloudProfileId, showToast]
  );

  const handleToggleAutoSave = useCallback((enabled: boolean) => {
    setAutoSaveEnabled(enabled);
    try {
      localStorage.setItem(CLOUD_AUTOSAVE_KEY, enabled ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
    trackEvent('cloud_autosave_toggle', { enabled });
  }, []);

  // Optional debounced auto-save when a cloud profile is actively loaded
  useEffect(() => {
    if (
      !user ||
      !autoSaveEnabled ||
      !activeCloudProfileId ||
      !hasUnsavedCloudChanges ||
      cloudBusy ||
      pendingCloudSync
    ) {
      return;
    }
    const timer = setTimeout(() => {
      void handleSaveCloudProfile({ silent: true, source: 'auto_save' });
    }, 2500);
    return () => clearTimeout(timer);
  }, [
    user,
    autoSaveEnabled,
    activeCloudProfileId,
    hasUnsavedCloudChanges,
    cloudBusy,
    pendingCloudSync,
    handleSaveCloudProfile,
  ]);

  const handleRequestGoogleSignIn = useCallback(
    (source: string) => {
      if (!isFirebaseConfigured) {
        setShowFirebaseSetupModal(true);
        return;
      }
      void signInWithGoogle(source);
    },
    [isFirebaseConfigured, signInWithGoogle]
  );

  const openSimulatorSection = (section: SimulatorSection, source = 'tab_bar') => {
    setLastSimulatorTab(section);
    setActiveView(section);
    trackEvent('simulator_tab_select', {
      tab_name: section,
      source,
      active_preset: activePresetId || 'custom',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openWelcomePage = (source = 'header_nav') => {
    setActiveView('welcome');
    trackEvent('welcome_nav_click', {
      source,
      from_view: activeView,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    document.title = VIEW_TITLES[activeView];
    trackPageView(activeView, {
      active_preset: activePresetId || 'custom',
      is_plan_modified: isPlanModified,
      profile_count: planData.profiles.length,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView]);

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

  useEffect(() => {
    if (isPlanModified && !hasTrackedFirstCustomEdit.current) {
      hasTrackedFirstCustomEdit.current = true;
      trackEvent('plan_customized_first_time', {
        base_preset: activePresetId || 'custom',
        current_view: activeView,
      });
    }
  }, [isPlanModified, activePresetId, activeView]);

  const applyPresetDirectly = (
    preset: SampleProfilePreset,
    source: 'landing_tile' | 'header_menu' | 'reset_button',
    requiredConfirmation: boolean
  ) => {
    const summary = getSampleProfileSummary(preset);
    setPlanData(clonePlanData(preset.data));
    setActivePresetId(preset.id);
    // Detach active cloud profile so browsing a sample preset never auto-overwrites a saved plan
    setActiveCloudProfileIdState(null);
    setLastSyncedPlanJson(null);
    setLastSyncedName(null);
    setPendingPreset(null);
    openSimulatorSection('dashboard', `preset_${source}`);
    trackEvent('sample_profile_loaded', {
      preset_id: preset.id,
      preset_title: preset.title,
      source,
      required_confirmation: requiredConfirmation,
      portfolio_bucket: bucketCurrency(summary.totalAssets),
      income_bucket: bucketCurrency(summary.annualGrossIncome),
    });
    showToast(`Loaded "${preset.title}"`);
  };

  const handleRequestLoadPreset = (
    preset: SampleProfilePreset,
    source: 'landing_tile' | 'header_menu' | 'reset_button' = 'landing_tile'
  ) => {
    setShowSampleMenu(false);
    setShowSaveMenu(false);
    trackEvent('sample_profile_select', {
      preset_id: preset.id,
      source,
      is_plan_modified: isPlanModified,
      previous_preset: activePresetId || 'custom',
    });
    if (!isPlanModified) {
      applyPresetDirectly(preset, source, false);
      return;
    }
    trackEvent('sample_profile_confirm_prompt', {
      preset_id: preset.id,
      source,
      previous_preset: activePresetId || 'custom',
    });
    setPendingPreset({ preset, source });
  };

  const handleConfirmLoadPreset = () => {
    if (!pendingPreset) return;
    trackEvent('sample_profile_confirm_accepted', {
      preset_id: pendingPreset.preset.id,
      source: pendingPreset.source,
    });
    applyPresetDirectly(pendingPreset.preset, pendingPreset.source, true);
  };

  const handleCancelLoadPreset = (
    method: 'escape' | 'backdrop' | 'close_button' | 'cancel_button' = 'cancel_button'
  ) => {
    if (pendingPreset) {
      trackEvent('sample_profile_confirm_cancelled', {
        preset_id: pendingPreset.preset.id,
        source: pendingPreset.source,
        cancel_method: method,
      });
    }
    setPendingPreset(null);
  };

  const handleSaveToWorkspaceJson = async (filenameToSave = customFilename) => {
    trackEvent('plan_export', {
      export_type: 'workspace_save',
      profile_count: planData.profiles.length,
      expense_count: planData.expenses.length,
      asset_count: planData.assets.length,
      income_count: planData.incomes.length,
    });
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
    trackEvent('plan_export', {
      export_type: 'expenses_only_json',
      profile_count: planData.profiles.length,
      expense_count: planData.expenses.length,
    });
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
        // Detach active cloud profile so imported files aren't silently auto-overwritten onto an older plan
        setActiveCloudProfileIdState(null);
        setLastSyncedPlanJson(null);
        setLastSyncedName(null);
        const normalized = normalizeImportedJson(parsed, planData);
        setPlanData(normalized);
        setActivePresetId(null);
        trackEvent('plan_import', {
          status: 'success',
          profile_count: normalized.profiles.length,
          expense_count: normalized.expenses.length,
          asset_count: normalized.assets.length,
          income_count: normalized.incomes.length,
        });
        setSaveStatus(`Loaded ${file.name}`);
        setTimeout(() => setSaveStatus(null), 3500);
      } catch (err) {
        trackEvent('plan_import', {
          status: 'error',
        });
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
    trackEvent('plan_reset_click', {
      is_plan_modified: isPlanModified,
      target_preset: targetPreset.id,
    });
    if (!isPlanModified) {
      setSaveStatus('Already at sample profile defaults');
      setTimeout(() => setSaveStatus(null), 3000);
      return;
    }
    handleRequestLoadPreset(targetPreset, 'reset_button');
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
              onClick={() => openWelcomePage('header_logo')}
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
                onClick={() => openWelcomePage('header_nav')}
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
                onClick={() => openSimulatorSection(lastSimulatorTab, 'header_nav')}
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
                  const next = !showSampleMenu;
                  setShowSampleMenu(next);
                  setShowSaveMenu(false);
                  setShowCloudMenu(false);
                  if (next) {
                    trackEvent('sample_profiles_menu_open', {
                      from_view: activeView,
                    });
                  }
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
                          onClick={() =>
                            handleRequestLoadPreset(preset, 'header_menu')
                          }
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
                  const next = !showSaveMenu;
                  setShowSaveMenu(next);
                  setShowSampleMenu(false);
                  setShowCloudMenu(false);
                  if (next) {
                    trackEvent('save_export_menu_open', {
                      from_view: activeView,
                    });
                  }
                }}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition shadow-md shadow-indigo-950/50 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Save / Export
              </button>

              {showSaveMenu && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-4 z-50 space-y-3">
                  {/* Cloud Profile Save Section */}
                  <div className="pb-3 border-b border-slate-800 space-y-2">
                    <div className="text-xs font-semibold text-white">
                      Save to Cloud Account
                    </div>
                    {user ? (
                      <button
                        type="button"
                        disabled={cloudBusy}
                        onClick={() => {
                          setShowSaveMenu(false);
                          void handleSaveCloudProfile({ source: 'save_menu' });
                        }}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        <span>
                          {activeCloudProfileId
                            ? `Update "${sanitizeProfileName(cloudProfileName)}"`
                            : 'Save Profile to Cloud'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setShowSaveMenu(false);
                          handleRequestGoogleSignIn('save_menu');
                        }}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold transition cursor-pointer"
                      >
                        <GoogleGIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>Sign in with Google to Save</span>
                      </button>
                    )}
                  </div>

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
                      trackEvent('plan_export', {
                        export_type: 'full_plan_json',
                        profile_count: planData.profiles.length,
                        expense_count: planData.expenses.length,
                        asset_count: planData.assets.length,
                        income_count: planData.incomes.length,
                      });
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
              onClick={() => {
                trackEvent('plan_import_open', { from_view: activeView });
                fileInputRef.current?.click();
              }}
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
                  <Moon className="w-3.5 h-3.5 text-indigo-400" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            <CloudAccountMenu
              isOpen={showCloudMenu}
              onToggleOpen={(next) => {
                setShowCloudMenu(next);
                if (next) {
                  setShowSaveMenu(false);
                  setShowSampleMenu(false);
                }
              }}
              showSetupModal={showFirebaseSetupModal}
              onSetShowSetupModal={setShowFirebaseSetupModal}
              cloudProfiles={cloudProfiles}
              activeCloudProfileId={activeCloudProfileId}
              cloudProfileName={cloudProfileName}
              onChangeCloudProfileName={setCloudProfileName}
              hasUnsavedCloudChanges={hasUnsavedCloudChanges}
              cloudBusy={cloudBusy}
              cloudLoadingList={cloudLoadingList}
              cloudError={cloudError}
              onDismissCloudError={() => setCloudError(null)}
              autoSaveEnabled={autoSaveEnabled}
              onToggleAutoSave={handleToggleAutoSave}
              onSaveCurrentToCloud={() =>
                handleSaveCloudProfile({ asNew: false, source: 'cloud_menu' })
              }
              onSaveAsNewCloudProfile={() =>
                handleSaveCloudProfile({ asNew: true, source: 'cloud_menu_new' })
              }
              onLoadCloudProfile={handleLoadCloudProfile}
              onDeleteCloudProfile={handleDeleteCloudProfile}
              onRefreshCloudProfiles={async () => {
                if (user) await refreshCloudProfiles(user.uid);
              }}
            />
          </div>
        </div>
      </header>

      {activeView === 'welcome' ? (
        <WhenFireLandingPage
          activePresetId={activePresetId}
          isPlanModified={isPlanModified}
          savedCloudProfileCount={cloudProfiles.length}
          onRequestGoogleSignIn={handleRequestGoogleSignIn}
          onOpenCloudMenu={() => {
            setShowSaveMenu(false);
            setShowSampleMenu(false);
            setShowCloudMenu(true);
          }}
          onSelectSampleProfile={handleRequestLoadPreset}
          onOpenSimulator={(section, source) =>
            openSimulatorSection(section, source || 'landing_cta')
          }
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
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setPlanData({
                        ...planData,
                        assumptions: {
                          ...assumptions,
                          currentAge: val,
                        },
                      });
                      trackDebouncedEvent('assumption_current_age', 'assumption_change', {
                        parameter: 'current_age',
                        age_bucket: bucketAge(val),
                      });
                    }}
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
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setPlanData({
                        ...planData,
                        assumptions: {
                          ...assumptions,
                          retirementAge: val,
                        },
                      });
                      trackDebouncedEvent('assumption_retirement_age', 'assumption_change', {
                        parameter: 'retirement_age',
                        age_bucket: bucketAge(val),
                      });
                    }}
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
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setPlanData({
                        ...planData,
                        assumptions: {
                          ...assumptions,
                          lifeExpectancy: val,
                        },
                      });
                      trackDebouncedEvent('assumption_life_expectancy', 'assumption_change', {
                        parameter: 'life_expectancy',
                        age_bucket: bucketAge(val),
                      });
                    }}
                    className="w-full bg-transparent text-base font-bold text-white font-mono focus:outline-none mt-0.5"
                  />
                </div>

                <div
                  onClick={() => {
                    setShowInflationModal(true);
                    trackEvent('inflation_modal_open', {
                      current_rate: assumptions.inflationRate,
                    });
                  }}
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
                        trackEvent('inflation_modal_open', {
                          current_rate: assumptions.inflationRate,
                        });
                      }}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setPlanData({
                          ...planData,
                          assumptions: {
                            ...assumptions,
                            inflationRate: val,
                          },
                        });
                        trackDebouncedEvent('assumption_inflation', 'assumption_change', {
                          parameter: 'inflation_rate',
                          rate_bucket: bucketRate(val),
                        });
                      }}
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
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setPlanData({
                        ...planData,
                        assumptions: {
                          ...assumptions,
                          safeWithdrawalRate: val,
                        },
                      });
                      trackDebouncedEvent('assumption_swr', 'assumption_change', {
                        parameter: 'safe_withdrawal_rate',
                        rate_bucket: bucketRate(val),
                      });
                    }}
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
                    onClick={() => {
                      const nextReal = !assumptions.showRealDollars;
                      setPlanData({
                        ...planData,
                        assumptions: {
                          ...assumptions,
                          showRealDollars: nextReal,
                        },
                      });
                      trackEvent('assumption_change', {
                        parameter: 'dollar_display',
                        mode: nextReal ? 'real' : 'nominal',
                      });
                    }}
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

      {pendingCloudSync && (
        <CloudSyncModal
          cloudProfile={pendingCloudSync}
          totalCloudProfiles={cloudProfiles.length}
          localPortfolioTotal={totalCurrentAssets}
          localRetireAge={assumptions.retirementAge}
          busy={cloudBusy}
          onLoadCloud={() => {
            handleLoadCloudProfile(pendingCloudSync);
          }}
          onSaveLocalAsNew={() => {
            void handleSaveCloudProfile({
              asNew: true,
              overrideName: `My Local Plan (${new Date().toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              })})`,
              source: 'sync_modal',
            });
          }}
          onKeepLocalOnly={() => setPendingCloudSync(null)}
        />
      )}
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
          preset={pendingPreset.preset}
          onConfirm={handleConfirmLoadPreset}
          onCancel={handleCancelLoadPreset}
        />
      )}
    </div>
  );
};
export default App;
