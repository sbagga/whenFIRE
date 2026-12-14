import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  BarChart2,
  Sliders,
  Wallet,
  RotateCcw,
  Check,
  Users,
  ChevronDown,
  Sun,
  Moon,
  CloudUpload,
  Loader2,
  Globe,
  MapPin,
  ShieldCheck,
  X,
  Coins,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useTheme } from './ThemeContext';
import { useAuth } from './AuthContext';
import { CurrencyCode, RetirementPlanData, SampleProfilePreset } from './types';
import {
  DEFAULT_PLAN_DATA,
  DEFAULT_SAMPLE_PROFILE_ID,
} from './defaultData';
import {
  SAMPLE_PROFILES,
  clonePlanData,
  getPlanSummary,
  getSampleProfileSummary,
  isPlanModifiedFromPresets,
} from './sampleProfiles';
import {
  simulateRetirementPlan,
  normalizeImportedJson,
  formatCurrency,
} from './simulation';
import {
  COUNTRY_SUGGESTIONS,
  CURRENCY_OPTIONS,
  formatLocationLabel,
  getCurrencyMeta,
} from './currency';
import { ExpensesSection } from './components/ExpensesSection';
import { AssetsAndIncomeSection } from './components/AssetsAndIncomeSection';
import { ComparisonGraphsSection } from './components/ComparisonGraphsSection';
import { InflationHistoryModal } from './components/InflationHistoryModal';
import { SampleProfileConfirmModal } from './components/SampleProfileConfirmModal';
import { CloudAccountMenu } from './components/CloudAccountMenu';
import { CloudSyncModal } from './components/CloudSyncModal';
import { SharePublicModal } from './components/SharePublicModal';
import {
  WhenFireLandingPage,
  SimulatorSection,
} from './components/WebsiteSections';
import {
  PublicSharedProfile,
  SavedCloudProfile,
  deleteCloudProfile,
  deletePublicProfileAsAdmin,
  formatFirebaseError,
  getActiveCloudProfileId,
  getPublicProfileById,
  listCloudProfiles,
  listPublicProfiles,
  sanitizeProfileName,
  saveAndPublishCloudProfile,
  saveCloudProfile,
  setActiveCloudProfileId,
  unpublishCloudProfile,
  updatePublicProfileAsAdmin,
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
  'assets-income': 'Assets & Income Streams — whenFIRE.fyi',
  expenses: 'Expenses & Lifestyle Profiles — whenFIRE.fyi',
  dashboard: 'Projections / Verdict — whenFIRE.fyi',
};

function getInitialShareIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('share')?.trim();
  if (fromQuery) return fromQuery;
  const hash = window.location.hash.replace(/^#/, '');
  if (hash.startsWith('shared=')) {
    const val = decodeURIComponent(hash.slice('shared='.length)).trim();
    if (val) return val;
  }
  return null;
}

function getInitialView(): ActiveView {
  if (typeof window === 'undefined') return 'welcome';
  if (getInitialShareIdFromUrl()) return 'dashboard';
  const hash = window.location.hash.replace('#', '');
  if (hash === 'assets-income' || hash === 'assets' || hash === 'simulator') {
    return 'assets-income';
  }
  if (hash === 'expenses') return 'expenses';
  if (hash === 'dashboard' || hash === 'projections' || hash === 'verdict') {
    return 'dashboard';
  }
  return 'welcome';
}

export const App: React.FC = () => {
  const { isDark, toggleTheme } = useTheme();
  const {
    user,
    isAdmin,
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
    return initial === 'welcome' ? 'assets-income' : initial;
  });
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [showSampleMenu, setShowSampleMenu] = useState<boolean>(false);
  const [profileMenuTab, setProfileMenuTab] = useState<'samples' | 'community'>('samples');
  const [showCloudMenu, setShowCloudMenu] = useState<boolean>(false);
  const [showShareModal, setShowShareModal] = useState<boolean>(false);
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

  // Anonymous public shared profiles state (Firestore: publicProfiles/{shareId})
  const [adminPublicTitle, setAdminPublicTitle] = useState<string>('');
  const [confirmDeletePublicBanner, setConfirmDeletePublicBanner] = useState<boolean>(false);
  const [confirmDeletePublicMenuId, setConfirmDeletePublicMenuId] = useState<string | null>(null);
  const [publicProfiles, setPublicProfiles] = useState<PublicSharedProfile[]>([]);
  const [publicProfilesLoading, setPublicProfilesLoading] = useState<boolean>(false);
  const [viewingPublicProfile, setViewingPublicProfile] = useState<PublicSharedProfile | null>(null);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CLOUD_AUTOSAVE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const sampleMenuRef = useRef<HTMLDivElement | null>(null);
  const hasTrackedFirstCustomEdit = useRef<boolean>(false);
  const loadedUidRef = useRef<string | null>(null);
  const initialShareHandledRef = useRef<boolean>(false);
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
      setViewingPublicProfile(null);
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

  const refreshPublicProfiles = useCallback(async () => {
    if (!isFirebaseConfigured) return;
    setPublicProfilesLoading(true);
    try {
      const list = await listPublicProfiles(24);
      setPublicProfiles(list);
    } catch {
      // Do not surface noisy errors on anonymous public gallery load
    } finally {
      setPublicProfilesLoading(false);
    }
  }, [isFirebaseConfigured]);

  const handleSelectPublicProfile = useCallback(
    (
      profile: PublicSharedProfile,
      source = 'community_gallery',
      initialTab: SimulatorSection = 'dashboard'
    ) => {
      const cloned = clonePlanData(profile.planData);
      setPlanData(cloned);
      setActivePresetId(null);
      // Detach private cloud profile so exploring a shared plan never overwrites user's own saved plan
      setActiveCloudProfileIdState(null);
      setLastSyncedPlanJson(null);
      setLastSyncedName(null);
      setCloudProfileName(profile.title);
      setViewingPublicProfile(profile);
      setAdminPublicTitle(profile.title);
      setConfirmDeletePublicBanner(false);
      setConfirmDeletePublicMenuId(null);
      setShowSampleMenu(false);
      setShowCloudMenu(false);
      setLastSimulatorTab(initialTab);
      setActiveView(initialTab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      trackEvent('public_profile_loaded', {
        source,
        currency: profile.planData.assumptions.currency,
        has_location: Boolean(
          profile.planData.assumptions.country || profile.planData.assumptions.city
        ),
      });
      showToast(`Loaded anonymous shared profile "${profile.title}"`);
    },
    [showToast]
  );

  // Load community public profiles + honor any direct ?share=<id> link on page load
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    void refreshPublicProfiles();

    if (initialShareHandledRef.current) return;
    const shareId = getInitialShareIdFromUrl();
    if (!shareId) return;
    initialShareHandledRef.current = true;

    void getPublicProfileById(shareId)
      .then((shared) => {
        if (shared) {
          handleSelectPublicProfile(shared, 'direct_share_link');
        } else {
          showToast('That shared profile link is no longer public or could not be found.', 5000);
        }
      })
      .catch(() => {
        showToast('Could not load the shared profile right now.', 4500);
      });
  }, [isFirebaseConfigured, refreshPublicProfiles, handleSelectPublicProfile, showToast]);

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

        if (getInitialShareIdFromUrl()) {
          // User explicitly opened a direct shared link; don't overwrite what they came to view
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
          isPublic: existing?.isPublic ?? false,
          publicShareId: existing?.publicShareId ?? null,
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
        setViewingPublicProfile(null);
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

  const handlePublishCloudProfile = useCallback(
    async (publicTitle: string) => {
      if (!user) return;
      const existing = activeCloudProfileId
        ? cloudProfiles.find((p) => p.id === activeCloudProfileId) || null
        : null;

      const cleanTitle = sanitizeProfileName(publicTitle);
      setCloudBusy(true);
      setCloudError(null);
      try {
        const { savedProfile, publicProfile } = await saveAndPublishCloudProfile(
          user.uid,
          {
            id: existing?.id,
            name: sanitizeProfileName(cloudProfileName || cleanTitle),
            publicTitle: cleanTitle,
            planData: latestPlanDataRef.current,
            activePresetId,
            publicShareId: existing?.publicShareId ?? null,
            createdAt: existing?.createdAt,
          }
        );

        setCloudProfiles((prev) => {
          const rest = prev.filter((p) => p.id !== savedProfile.id);
          return [savedProfile, ...rest];
        });
        setActiveCloudProfileIdState(savedProfile.id);
        setCloudProfileName(savedProfile.name);
        setLastSyncedPlanJson(JSON.stringify(latestPlanDataRef.current));
        setLastSyncedName(savedProfile.name);
        setViewingPublicProfile(null);
        setPendingCloudSync(null);

        setPublicProfiles((prev) => {
          const rest = prev.filter((p) => p.id !== publicProfile.id);
          return [publicProfile, ...rest];
        });

        trackEvent('public_profile_publish', {
          is_update: Boolean(existing?.publicShareId),
          currency: latestPlanDataRef.current.assumptions.currency,
          has_location: Boolean(
            latestPlanDataRef.current.assumptions.country ||
              latestPlanDataRef.current.assumptions.city
          ),
        });

        showToast(
          existing?.publicShareId
            ? `Updated public profile "${publicProfile.title}"`
            : `Published "${publicProfile.title}" anonymously`
        );
      } catch (err) {
        setCloudError(formatFirebaseError(err));
      } finally {
        setCloudBusy(false);
      }
    },
    [user, activeCloudProfileId, cloudProfiles, cloudProfileName, activePresetId, showToast]
  );

  const handleUnpublishCloudProfile = useCallback(async () => {
    if (!user || !activeCloudProfileId) return;
    const existing = cloudProfiles.find((p) => p.id === activeCloudProfileId);
    if (!existing || !existing.publicShareId) return;

    const removedShareId = existing.publicShareId;
    setCloudBusy(true);
    setCloudError(null);
    try {
      const updated = await unpublishCloudProfile(user.uid, {
        ...existing,
        planData: latestPlanDataRef.current,
      });
      setCloudProfiles((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p))
      );
      setPublicProfiles((prev) => prev.filter((p) => p.id !== removedShareId));
      trackEvent('public_profile_unpublish', {});
      showToast(`"${updated.name}" is now private`);
    } catch (err) {
      setCloudError(formatFirebaseError(err));
    } finally {
      setCloudBusy(false);
    }
  }, [user, activeCloudProfileId, cloudProfiles, showToast]);

  const handleAdminUpdatePublicProfile = useCallback(async () => {
    if (!isAdmin || !viewingPublicProfile) return;
    setCloudBusy(true);
    setCloudError(null);
    try {
      const updated = await updatePublicProfileAsAdmin({
        id: viewingPublicProfile.id,
        title: adminPublicTitle || viewingPublicProfile.title,
        planData: latestPlanDataRef.current,
        publishedAt: viewingPublicProfile.publishedAt,
      });
      setViewingPublicProfile(updated);
      setAdminPublicTitle(updated.title);
      setPublicProfiles((prev) => {
        const rest = prev.filter((p) => p.id !== updated.id);
        return [updated, ...rest];
      });
      trackEvent('admin_public_profile_update', {});
      showToast(`Updated public profile "${updated.title}"`);
    } catch (err) {
      const msg = formatFirebaseError(err);
      setCloudError(msg);
      showToast(msg, 5000);
    } finally {
      setCloudBusy(false);
    }
  }, [isAdmin, viewingPublicProfile, adminPublicTitle, showToast]);

  const handleAdminDeletePublicProfile = useCallback(
    async (profile: PublicSharedProfile) => {
      if (!isAdmin) return;
      setCloudBusy(true);
      setCloudError(null);
      try {
        await deletePublicProfileAsAdmin(profile.id);
        setPublicProfiles((prev) => prev.filter((p) => p.id !== profile.id));
        // If this was also one of admin's own cloud profiles, reflect unpublished state locally
        setCloudProfiles((prev) =>
          prev.map((p) =>
            p.publicShareId === profile.id
              ? { ...p, isPublic: false, publicShareId: null }
              : p
          )
        );
        if (viewingPublicProfile?.id === profile.id) {
          setViewingPublicProfile(null);
          setConfirmDeletePublicBanner(false);
        }
        setConfirmDeletePublicMenuId(null);
        trackEvent('admin_public_profile_delete', {});
        showToast(`Removed public profile "${profile.title}"`);
      } catch (err) {
        const msg = formatFirebaseError(err);
        setCloudError(msg);
        showToast(msg, 5000);
      } finally {
        setCloudBusy(false);
      }
    },
    [isAdmin, viewingPublicProfile, showToast]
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
        await deleteCloudProfile(
          user.uid,
          profile.id,
          wasActive,
          profile.publicShareId
        );
        setCloudProfiles((prev) => prev.filter((p) => p.id !== profile.id));
        if (profile.publicShareId) {
          setPublicProfiles((prev) =>
            prev.filter((p) => p.id !== profile.publicShareId)
          );
        }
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
    setViewingPublicProfile(null);
    setPendingPreset(null);
    openSimulatorSection('assets-income', `preset_${source}`);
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
      showToast('Already at sample profile defaults', 3000);
      return;
    }
    handleRequestLoadPreset(targetPreset, 'reset_button');
  };

  const { assumptions } = planData;
  const currencyMeta = getCurrencyMeta(assumptions.currency);
  const currencySymbol = currencyMeta.symbol;
  const activeCloudProfile = useMemo(
    () => cloudProfiles.find((p) => p.id === activeCloudProfileId) || null,
    [cloudProfiles, activeCloudProfileId]
  );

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

          {/* Profiles + Save to Cloud + Share Controls */}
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
                <span>Profiles</span>
                {publicProfiles.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-emerald-950 border border-emerald-500/40 text-emerald-300 text-[10px] font-semibold">
                    {publicProfiles.length}
                  </span>
                )}
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {showSampleMenu && (
                <div className="absolute right-0 mt-2 w-88 sm:w-96 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-3 z-50 space-y-2.5">
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setProfileMenuTab('samples')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        profileMenuTab === 'samples'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Sample Presets ({SAMPLE_PROFILES.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setProfileMenuTab('community')}
                      className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        profileMenuTab === 'community'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Globe className="w-3 h-3" />
                      <span>Community ({publicProfiles.length})</span>
                    </button>
                  </div>

                  {profileMenuTab === 'samples' ? (
                    <>
                      <div className="px-1.5 pb-1 border-b border-slate-800">
                        <p className="text-[11px] text-slate-400">
                          Each preset includes Frugal, Moderate &amp; FatFIRE spending
                          tiers. Confirmation is only asked if you have updated values.
                        </p>
                      </div>
                      <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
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
                                      {formatCurrency(
                                        summary.totalAssets,
                                        false,
                                        preset.data.assumptions.currency
                                      )}
                                    </strong>
                                  </span>
                                  <span>
                                    Income:{' '}
                                    <strong className="text-sky-400">
                                      {formatCurrency(
                                        summary.annualGrossIncome,
                                        false,
                                        preset.data.assumptions.currency
                                      )}
                                    </strong>
                                  </span>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="px-1.5 pb-1.5 border-b border-slate-800 flex items-center justify-between gap-2">
                        <p className="text-[11px] text-emerald-300/90 flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>Anonymous — no personal info surfaced</span>
                        </p>
                      </div>
                      <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
                        {publicProfilesLoading && publicProfiles.length === 0 ? (
                          <div className="p-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                            <span>Loading community profiles...</span>
                          </div>
                        ) : publicProfiles.length === 0 ? (
                          <div className="p-4 rounded-xl bg-slate-950/70 border border-dashed border-slate-800 text-center space-y-2">
                            <p className="text-[11px] text-slate-400">
                              No public community profiles yet.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setShowSampleMenu(false);
                                setShowShareModal(true);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              <Globe className="w-3 h-3" />
                              <span>Share Yours Anonymously</span>
                            </button>
                          </div>
                        ) : (
                          publicProfiles.map((pub) => {
                            const summary = getPlanSummary(pub.planData);
                            const pubAssumptions = pub.planData.assumptions;
                            const pubLocation = formatLocationLabel(
                              pubAssumptions.country,
                              pubAssumptions.city
                            );
                            const isViewing = viewingPublicProfile?.id === pub.id;
                            const isConfirmingRemove =
                              confirmDeletePublicMenuId === pub.id;
                            return (
                              <div
                                key={pub.id}
                                className={`p-2.5 rounded-xl border transition ${
                                  isViewing
                                    ? 'bg-emerald-950/40 border-emerald-500/50'
                                    : 'bg-slate-950/80 hover:bg-slate-800/80 border-slate-800 hover:border-slate-600'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSelectPublicProfile(pub, 'header_menu')
                                    }
                                    className="flex-1 text-left min-w-0 space-y-1 cursor-pointer"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-xs font-semibold text-white truncate">
                                        {pub.title}
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded bg-indigo-950 border border-indigo-500/40 text-indigo-300 text-[9px] font-semibold shrink-0">
                                        {pubAssumptions.currency}
                                      </span>
                                    </div>
                                    {pubLocation && (
                                      <div className="flex items-center gap-1 text-[10px] text-slate-400 truncate">
                                        <MapPin className="w-2.5 h-2.5 text-sky-400 shrink-0" />
                                        <span className="truncate">{pubLocation}</span>
                                      </div>
                                    )}
                                    <div className="flex items-center gap-3 text-[10px] font-mono text-slate-400">
                                      <span>
                                        Portfolio:{' '}
                                        <strong className="text-emerald-400">
                                          {formatCurrency(
                                            summary.totalAssets,
                                            false,
                                            pubAssumptions.currency
                                          )}
                                        </strong>
                                      </span>
                                      <span>
                                        Retire:{' '}
                                        <strong className="text-amber-300">
                                          {pubAssumptions.retirementAge}
                                        </strong>
                                      </span>
                                    </div>
                                  </button>

                                  {isAdmin && (
                                    <div className="flex items-center gap-1 shrink-0">
                                      {isConfirmingRemove ? (
                                        <>
                                          <button
                                            type="button"
                                            disabled={cloudBusy}
                                            onClick={() =>
                                              void handleAdminDeletePublicProfile(pub)
                                            }
                                            className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-semibold cursor-pointer"
                                          >
                                            Remove
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setConfirmDeletePublicMenuId(null)
                                            }
                                            className="px-1.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] cursor-pointer"
                                          >
                                            Cancel
                                          </button>
                                        </>
                                      ) : (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleSelectPublicProfile(
                                                pub,
                                                'admin_menu_edit',
                                                'assets-income'
                                              )
                                            }
                                            title="Admin: Edit public profile"
                                            className="p-1 rounded-lg text-slate-400 hover:text-indigo-300 hover:bg-slate-800 transition cursor-pointer"
                                          >
                                            <Pencil className="w-3 h-3" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setConfirmDeletePublicMenuId(pub.id)
                                            }
                                            title="Admin: Remove public profile"
                                            className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition cursor-pointer"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={cloudBusy}
              onClick={() => {
                setShowSampleMenu(false);
                if (user) {
                  void handleSaveCloudProfile({ source: 'header_save_button' });
                } else {
                  handleRequestGoogleSignIn('header_save_button');
                }
              }}
              title={
                user
                  ? activeCloudProfileId
                    ? `Save updates to "${sanitizeProfileName(cloudProfileName)}" in Cloud`
                    : 'Save current profile to Cloud'
                  : 'Sign in with Google to save your profile to Cloud'
              }
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold transition shadow-md shadow-indigo-950/50 cursor-pointer"
            >
              {cloudBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CloudUpload className="w-4 h-4" />
              )}
              <span>{cloudBusy ? 'Saving...' : 'Save to Cloud'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowSampleMenu(false);
                setShowCloudMenu(false);
                setShowShareModal(true);
              }}
              title="Share this profile publicly (no personal information is ever surfaced)"
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                activeCloudProfile?.isPublic
                  ? 'bg-emerald-950/70 hover:bg-emerald-900/70 border-emerald-500/50 text-emerald-200'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <Globe
                className={`w-3.5 h-3.5 ${
                  activeCloudProfile?.isPublic
                    ? 'text-emerald-400'
                    : 'text-emerald-400'
                }`}
              />
              <span>{activeCloudProfile?.isPublic ? 'Shared' : 'Share'}</span>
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
              onOpenShareModal={() => setShowShareModal(true)}
            />
          </div>
        </div>
      </header>

      {viewingPublicProfile && (
        <div className="bg-emerald-950/60 border-b border-emerald-500/35 px-4 sm:px-6 lg:px-8 py-2.5">
          <div className="max-w-[1760px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-emerald-100">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-900/80 border border-emerald-500/40 text-emerald-200 text-[11px] font-semibold">
                <Globe className="w-3 h-3" />
                Public Shared Profile
              </span>

              {isAdmin ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-amber-950/90 border border-amber-500/40 text-amber-300 text-[10px] font-semibold">
                    Admin Edit
                  </span>
                  <input
                    type="text"
                    maxLength={100}
                    value={adminPublicTitle}
                    onChange={(e) => setAdminPublicTitle(e.target.value)}
                    aria-label="Edit public profile title"
                    className="w-56 sm:w-64 px-2.5 py-1 rounded-lg bg-slate-950 border border-emerald-500/40 text-xs font-semibold text-white focus:border-indigo-400 focus:outline-none"
                  />
                </div>
              ) : (
                <strong className="text-white">{viewingPublicProfile.title}</strong>
              )}

              {formatLocationLabel(
                assumptions.country,
                assumptions.city
              ) && (
                <span className="inline-flex items-center gap-1 text-emerald-200/90">
                  <MapPin className="w-3 h-3" />
                  {formatLocationLabel(assumptions.country, assumptions.city)}
                </span>
              )}

              {!isAdmin && (
                <span className="text-emerald-200/80">
                  • Anonymous community plan (no personal info surfaced). Edits stay local unless you save your own copy.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <>
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={() => void handleAdminUpdatePublicProfile()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-[11px] font-semibold transition cursor-pointer"
                  >
                    {cloudBusy ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Check className="w-3 h-3" />
                    )}
                    <span>Save Public Update</span>
                  </button>

                  {confirmDeletePublicBanner ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={cloudBusy}
                        onClick={() =>
                          void handleAdminDeletePublicProfile(viewingPublicProfile)
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Confirm Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePublicBanner(false)}
                        className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={cloudBusy}
                      onClick={() => setConfirmDeletePublicBanner(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-rose-950 border border-rose-500/40 text-rose-300 text-[11px] font-semibold transition cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove Public Profile</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  setViewingPublicProfile(null);
                  setConfirmDeletePublicBanner(false);
                }}
                aria-label="Dismiss shared profile banner"
                className="p-1 rounded-lg text-emerald-200 hover:text-white hover:bg-emerald-900/60 transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {activeView === 'welcome' ? (
        <WhenFireLandingPage
          activePresetId={activePresetId}
          activePublicProfileId={viewingPublicProfile?.id || null}
          isPlanModified={isPlanModified}
          savedCloudProfileCount={cloudProfiles.length}
          publicProfiles={publicProfiles}
          publicProfilesLoading={publicProfilesLoading}
          adminBusy={cloudBusy}
          onRefreshPublicProfiles={refreshPublicProfiles}
          onSelectPublicProfile={handleSelectPublicProfile}
          onAdminDeletePublicProfile={handleAdminDeletePublicProfile}
          onOpenShareModal={() => setShowShareModal(true)}
          onRequestGoogleSignIn={handleRequestGoogleSignIn}
          onOpenCloudMenu={() => {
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
          <div className="tab-strip-shell border-b px-4 sm:px-6 lg:px-8 pt-4">
            <div className="max-w-[1760px] mx-auto space-y-4">
              {/* Currency & Optional Location Context Bar */}
              <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-xl bg-slate-950/75 border border-slate-800/90 text-xs">
                <div className="flex items-center gap-2">
                  <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <label
                    htmlFor="global-currency-select"
                    className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold shrink-0"
                  >
                    Currency
                  </label>
                  <select
                    id="global-currency-select"
                    value={assumptions.currency}
                    onChange={(e) => {
                      const nextCurrency = e.target.value as CurrencyCode;
                      setPlanData((prev) => ({
                        ...prev,
                        assumptions: {
                          ...prev.assumptions,
                          currency: nextCurrency,
                        },
                      }));
                      trackEvent('assumption_change', {
                        parameter: 'currency',
                        currency: nextCurrency,
                      });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                  >
                    {CURRENCY_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.code} ({opt.symbol}) — {opt.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="hidden sm:block h-4 w-px bg-slate-800" />

                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                  <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <label
                    htmlFor="global-country-input"
                    className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold shrink-0"
                  >
                    Country
                  </label>
                  <input
                    id="global-country-input"
                    type="text"
                    list="global-country-suggestions"
                    maxLength={80}
                    value={assumptions.country}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPlanData((prev) => ({
                        ...prev,
                        assumptions: {
                          ...prev.assumptions,
                          country: val,
                        },
                      }));
                    }}
                    placeholder="e.g., United States, India"
                    className="w-40 sm:w-44 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                  <datalist id="global-country-suggestions">
                    {COUNTRY_SUGGESTIONS.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>

                  <label
                    htmlFor="global-city-input"
                    className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold shrink-0 ml-1"
                  >
                    City
                  </label>
                  <input
                    id="global-city-input"
                    type="text"
                    maxLength={80}
                    value={assumptions.city}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPlanData((prev) => ({
                        ...prev,
                        assumptions: {
                          ...prev.assumptions,
                          city: val,
                        },
                      }));
                    }}
                    placeholder="e.g., Seattle, Bengaluru"
                    className="w-36 sm:w-44 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 ml-auto">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="hidden lg:inline">
                    Public shares are anonymous — no personal info is surfaced.
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowShareModal(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold transition cursor-pointer"
                  >
                    <Globe className="w-3 h-3" />
                    <span>
                      {activeCloudProfile?.isPublic
                        ? 'Public Link'
                        : 'Share Publicly'}
                    </span>
                  </button>
                </div>
              </div>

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
                  <div className="text-base font-bold text-emerald-400 font-mono mt-0.5 truncate">
                    {formatCurrency(totalCurrentAssets, true, assumptions.currency)}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-col justify-between">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Value Display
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
                      ? `Today's Real ${currencySymbol}`
                      : `Nominal Future ${currencySymbol}`}{' '}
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
                  aria-selected={activeView === 'assets-income'}
                  onClick={() => openSimulatorSection('assets-income')}
                  className={`group flex-1 flex items-center gap-3 px-4 py-3 rounded-t-xl border border-b-0 border-t-2 text-left transition cursor-pointer ${
                    activeView === 'assets-income'
                      ? 'tab-active border-t-sky-400 text-white relative z-10 pb-[13px]'
                      : 'tab-inactive border-t-transparent text-slate-400 hover:text-slate-100 mb-px'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition ${
                      activeView === 'assets-income'
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-800 border border-slate-700 text-slate-300 group-hover:border-sky-500/60 group-hover:text-sky-300'
                    }`}
                  >
                    1
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`flex items-center gap-1.5 text-sm font-semibold ${
                        activeView === 'assets-income' ? 'text-white' : 'text-slate-300 group-hover:text-white'
                      }`}
                    >
                      <Wallet
                        className={`w-3.5 h-3.5 shrink-0 transition ${
                          activeView === 'assets-income'
                            ? 'text-sky-400'
                            : 'text-slate-500 group-hover:text-sky-400'
                        }`}
                      />
                      <span className="truncate">Assets &amp; Income</span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      Account buckets, returns, taxes &amp; income streams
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
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition ${
                      activeView === 'expenses'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 border border-slate-700 text-slate-300 group-hover:border-emerald-500/60 group-hover:text-emerald-300'
                    }`}
                  >
                    2
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`flex items-center gap-1.5 text-sm font-semibold ${
                        activeView === 'expenses' ? 'text-white' : 'text-slate-300 group-hover:text-white'
                      }`}
                    >
                      <Sliders
                        className={`w-3.5 h-3.5 shrink-0 transition ${
                          activeView === 'expenses'
                            ? 'text-emerald-400'
                            : 'text-slate-500 group-hover:text-emerald-400'
                        }`}
                      />
                      <span className="truncate">Expenses</span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      Lifestyle tiers, budgets &amp; one-time milestones
                    </div>
                  </div>
                </button>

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
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition ${
                      activeView === 'dashboard'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800 border border-slate-700 text-slate-300 group-hover:border-indigo-500/60 group-hover:text-indigo-300'
                    }`}
                  >
                    3
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`flex items-center gap-1.5 text-sm font-semibold ${
                        activeView === 'dashboard' ? 'text-white' : 'text-slate-300 group-hover:text-white'
                      }`}
                    >
                      <BarChart2
                        className={`w-3.5 h-3.5 shrink-0 transition ${
                          activeView === 'dashboard'
                            ? 'text-indigo-400'
                            : 'text-slate-500 group-hover:text-indigo-400'
                        }`}
                      />
                      <span className="truncate">Projections / Verdict</span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      Trajectories, FIRE ages &amp; sequential bucket draws
                    </div>
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* MAIN CONTENT (ENTIRE SELECTED SHEET) */}
          <div className="flex-1 selected-sheet">
            <main className="max-w-[1760px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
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

              {activeView === 'expenses' && (
                <ExpensesSection
                  profiles={planData.profiles}
                  expenses={planData.expenses}
                  safeWithdrawalRate={planData.assumptions.safeWithdrawalRate}
                  currentAge={planData.assumptions.currentAge}
                  currency={planData.assumptions.currency}
                  onUpdateProfiles={(profiles) =>
                    setPlanData((prev) => ({ ...prev, profiles }))
                  }
                  onUpdateExpenses={(expenses) =>
                    setPlanData((prev) => ({ ...prev, expenses }))
                  }
                />
              )}

              {activeView === 'dashboard' && (
                <ComparisonGraphsSection
                  data={planData}
                  results={simulationResults}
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
            showToast(`Applied ${rate}% US Inflation rate`, 3000);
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

      {pendingCloudSync && (
        <CloudSyncModal
          cloudProfile={pendingCloudSync}
          totalCloudProfiles={cloudProfiles.length}
          localPortfolioTotal={totalCurrentAssets}
          localRetireAge={assumptions.retirementAge}
          localCurrency={assumptions.currency}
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

      {showShareModal && (
        <SharePublicModal
          activeCloudProfile={activeCloudProfile}
          profileName={cloudProfileName}
          assumptions={assumptions}
          busy={cloudBusy}
          error={cloudError}
          onDismissError={() => setCloudError(null)}
          onChangeProfileName={setCloudProfileName}
          onUpdateAssumptions={(nextAssumptions) =>
            setPlanData((prev) => ({ ...prev, assumptions: nextAssumptions }))
          }
          onPublish={handlePublishCloudProfile}
          onUnpublish={handleUnpublishCloudProfile}
          onRequestGoogleSignIn={handleRequestGoogleSignIn}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
};
export default App;
