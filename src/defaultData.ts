import { RetirementPlanData, ExpenseItem, ExpenseProfile } from './types';
import {
  PROFILE_COLOR_PALETTE,
  SAMPLE_PROFILES,
  clonePlanData,
} from './sampleProfiles';

export { PROFILE_COLOR_PALETTE };

// Default starting preset for new sessions: Married Double Income + 2 Kids
const DEFAULT_SAMPLE_PRESET =
  SAMPLE_PROFILES.find((p) => p.id === 'married-dual-2kids') ||
  SAMPLE_PROFILES[0];

export const DEFAULT_SAMPLE_PROFILE_ID = DEFAULT_SAMPLE_PRESET.id;

export const DEFAULT_PROFILES: ExpenseProfile[] =
  DEFAULT_SAMPLE_PRESET.data.profiles;

export const DEFAULT_EXPENSES: ExpenseItem[] =
  DEFAULT_SAMPLE_PRESET.data.expenses;

export const DEFAULT_PLAN_DATA: RetirementPlanData = clonePlanData(
  DEFAULT_SAMPLE_PRESET.data
);
