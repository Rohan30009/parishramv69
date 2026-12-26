/** Read-only projection of the existing diagnostic attempt and intervention contracts.
 * Scoring and academic prescriptions remain owned by js/diagnostic-engine.js
 * and js/diagnostic-plan.js. No new test runner or storage writes.
 */
import { getItem } from './state-store';

export type DiagnosticTestKey = 'adre' | 'apsc';
export const DIAGNOSTIC_ATTEMPT_KEYS: Readonly<Record<DiagnosticTestKey, string>> = {
  adre: 'sukapha_diag_last_attempt_v1_adre',
  apsc: 'sukapha_diag_last_attempt_v1_apsc',
};
export const DIAGNOSTIC_CHECK_KEYS: Readonly<Record<DiagnosticTestKey, string>> = {
  adre: 'sukapha_diag_blueprint_checks_v1_adre',
  apsc: 'sukapha_diag_blueprint_checks_v1_apsc',
};
export const LEGACY_ADRE_ATTEMPT_KEY = 'sukapha_diag_last_attempt_v1';

export interface DiagnosticResponse {
  readonly selected?: string | null;
  readonly time_spent_sec?: number;
  readonly flagged?: boolean;
  readonly confidence?: string | null;
}
export interface DiagnosticSavedAttempt {
  readonly test_id: string;
  readonly attempt_id: string;
  readonly completed_at: string;
  readonly time_used_sec: number;
  readonly responses: Readonly<Record<string, DiagnosticResponse>>;
}
export interface DiagnosticAttemptOverview {
  readonly test: DiagnosticTestKey;
  readonly attempt: DiagnosticSavedAttempt | null;
  readonly answeredCount: number;
  readonly responseCount: number;
  readonly flaggedCount: number;
  readonly totalRecordedSeconds: number;
}
export interface DiagnosticAcademicFinding {
  readonly question_id?: string | number;
  readonly subject?: string;
  readonly finding?: string;
  readonly reason?: string;
  readonly impact?: number;
  readonly [key: string]: unknown;
}
export interface DiagnosticAcademicGroup {
  readonly subject: string;
  readonly priority: number;
  readonly [key: string]: unknown;
}
export interface DiagnosticAcademicProfile {
  readonly rows: readonly DiagnosticAcademicFinding[];
  readonly groups: readonly DiagnosticAcademicGroup[];
  readonly need: readonly DiagnosticAcademicFinding[];
  readonly focus: readonly DiagnosticAcademicFinding[];
  readonly maintenance: boolean;
}
export interface DiagnosticPlanAssignment {
  readonly id: string;
  readonly day: string;
  readonly label: string;
  readonly rows: readonly DiagnosticAcademicFinding[];
  readonly mode: string;
}
export interface DiagnosticLegacyPlanner {
  analyse(test: DiagnosticTestKey, details: readonly unknown[], db: unknown): DiagnosticAcademicProfile;
  plan(profile: DiagnosticAcademicProfile): readonly DiagnosticPlanAssignment[];
}
export interface DiagnosticReadOnlyModel {
  readonly attempts: Readonly<Record<DiagnosticTestKey, DiagnosticAttemptOverview>>;
  readonly latestTest: DiagnosticTestKey | null;
}
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** Malformed or missing persisted JSON is treated as unavailable, never rewritten. */
export function parseDiagnosticAttempt(raw: string | null, test: DiagnosticTestKey): DiagnosticSavedAttempt | null {
  if (!raw) return null;
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!record(value) || value.test_id !== test || typeof value.attempt_id !== 'string' ||
      typeof value.completed_at !== 'string' || typeof value.time_used_sec !== 'number' ||
      !Number.isFinite(value.time_used_sec) || !record(value.responses)) return null;
  const responses: Record<string, DiagnosticResponse> = {};
  for (const [id, response] of Object.entries(value.responses)) {
    if (!record(response)) return null;
    responses[id] = {
      selected: typeof response.selected === 'string' ? response.selected : null,
      time_spent_sec: typeof response.time_spent_sec === 'number' && Number.isFinite(response.time_spent_sec)
        ? response.time_spent_sec : 0,
      flagged: response.flagged === true,
      confidence: typeof response.confidence === 'string' ? response.confidence : null,
    };
  }
  return {
    test_id: test, attempt_id: value.attempt_id as string,
    completed_at: value.completed_at, time_used_sec: value.time_used_sec, responses,
  };
}
export function readDiagnosticAttempt(test: DiagnosticTestKey, read: (key: string) => string | null = getItem): DiagnosticSavedAttempt | null {
  const raw = read(DIAGNOSTIC_ATTEMPT_KEYS[test]) || (test === 'adre' ? read(LEGACY_ADRE_ATTEMPT_KEY) : null);
  return parseDiagnosticAttempt(raw, test);
}
export function selectDiagnosticAttemptOverview(test: DiagnosticTestKey, attempt: DiagnosticSavedAttempt | null): DiagnosticAttemptOverview {
  const responses = Object.values(attempt?.responses ?? {});
  return {
    test, attempt,
    answeredCount: responses.filter(r => !!r.selected).length,
    responseCount: responses.length,
    flaggedCount: responses.filter(r => r.flagged === true).length,
    totalRecordedSeconds: responses.reduce((sum, r) => sum + (r.time_spent_sec ?? 0), 0),
  };
}
/** Pure projection only: a score cannot be computed from an attempt without the original test's answer key. */
export function createDiagnosticViewModel(read: (key: string) => string | null = getItem): DiagnosticReadOnlyModel {
  const adre = selectDiagnosticAttemptOverview('adre', readDiagnosticAttempt('adre', read));
  const apsc = selectDiagnosticAttemptOverview('apsc', readDiagnosticAttempt('apsc', read));
  const timestamps = ([adre, apsc] as const).filter(x => x.attempt && Number.isFinite(Date.parse(x.attempt.completed_at)));
  const latest = [...timestamps].sort((a, b) => Date.parse(b.attempt!.completed_at) - Date.parse(a.attempt!.completed_at))[0];
  return { attempts: { adre, apsc }, latestTest: latest?.test ?? null };
}
/** Delegates to the actual legacy planner. Never synthesizes findings or assignments. */
export function selectDiagnosticInterventionPlan(
  planner: DiagnosticLegacyPlanner | null | undefined,
  profile: DiagnosticAcademicProfile | null | undefined,
): readonly DiagnosticPlanAssignment[] | null {
  return planner && profile ? planner.plan(profile) : null;
}
