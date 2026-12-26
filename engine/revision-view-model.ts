/** Pure, read-only revision contract and state readers.
 * The legacy revision UI owns tracker writes and PRELIMS_MCQS. No scheduling,
 * collection aggregation, DOM access or persistence is performed here.
 */
import { getItem, type ParishramStateSnapshot } from './state-store';

export const REVISION_TRACKER_META_KEY = 'apsc_upsc_tracker_meta_v1';
export type RevisionCollectionKey = 'revise' | 'critical' | 'wrong';

export interface RevisionCollectionMembership {
  readonly revise?: boolean;
  readonly critical?: boolean;
  readonly wrong?: boolean;
}
export interface RevisionAttempt {
  readonly ts?: string;
  readonly picked?: unknown;
  readonly correct?: boolean;
  readonly source?: string;
}
export interface RevisionHistoryEntry {
  readonly ts?: string;
  readonly action?: string;
}
export interface RevisionQuestionNote {
  readonly text?: string;
  readonly updatedAt?: string | null;
}
export interface RevisionTrackerMeta {
  readonly version: number;
  readonly migratedPreQuiz: boolean;
  readonly collections: Readonly<Record<string, RevisionCollectionMembership>>;
  readonly attemptHistory: Readonly<Record<string, readonly RevisionAttempt[]>>;
  readonly lastAttempted: Readonly<Record<string, RevisionAttempt>>;
  readonly revisionHistory: Readonly<Record<string, readonly RevisionHistoryEntry[]>>;
  readonly questionNotes: Readonly<Record<string, RevisionQuestionNote>>;
  readonly quickNotes: string;
  readonly quickNotesUpdatedAt: string | null;
}
/** The question bank is supplied separately; it is not in ParishramStateSnapshot. */
export interface RevisionQuestion {
  readonly id: string;
  readonly topic?: string;
  readonly topicFull?: string;
  readonly topicSub?: string;
  readonly exam?: string;
  readonly stem?: string;
  readonly [key: string]: unknown;
}
export interface RevisionViewModel {
  readonly questionCount: number;
  readonly topicCount: number;
  readonly preQuizAttempts: Readonly<Record<string, unknown>>;
  readonly progress: Readonly<Record<string, unknown>>;
  readonly tracker: RevisionTrackerMeta;
  readonly questionsAvailable: boolean;
  readonly questions: readonly RevisionQuestion[] | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const recordOrEmpty = (value: unknown): Record<string, unknown> => isRecord(value) ? value : {};

function readObjectMap<T>(value: unknown, accept: (item: unknown) => item is T): Readonly<Record<string, T>> {
  const result: Record<string, T> = {};
  for (const [key, item] of Object.entries(recordOrEmpty(value))) {
    if (accept(item)) result[key] = item;
  }
  return result;
}

function isAttempt(value: unknown): value is RevisionAttempt { return isRecord(value); }
function isHistoryEntry(value: unknown): value is RevisionHistoryEntry { return isRecord(value); }
function isMembership(value: unknown): value is RevisionCollectionMembership { return isRecord(value); }
function isQuestionNote(value: unknown): value is RevisionQuestionNote { return isRecord(value); }
function isAttemptArray(value: unknown): value is readonly RevisionAttempt[] {
  return Array.isArray(value) && value.every(isAttempt);
}
function isHistoryArray(value: unknown): value is readonly RevisionHistoryEntry[] {
  return Array.isArray(value) && value.every(isHistoryEntry);
}

/** Same default keys as legacy defaultTrackerMeta(); never writes them back. */
export function defaultRevisionTrackerMeta(): RevisionTrackerMeta {
  return {
    version: 1, migratedPreQuiz: false, collections: {}, attemptHistory: {},
    lastAttempted: {}, revisionHistory: {}, questionNotes: {},
    quickNotes: '', quickNotesUpdatedAt: null,
  };
}

/** Defensive, read-only projection of the legacy persisted JSON shape. */
export function parseRevisionTrackerMeta(raw: string | null): RevisionTrackerMeta {
  if (!raw) return defaultRevisionTrackerMeta();
  let decoded: unknown;
  try { decoded = JSON.parse(raw); } catch { return defaultRevisionTrackerMeta(); }
  if (!isRecord(decoded)) return defaultRevisionTrackerMeta();
  return {
    version: typeof decoded.version === 'number' ? decoded.version : 1,
    migratedPreQuiz: typeof decoded.migratedPreQuiz === 'boolean' ? decoded.migratedPreQuiz : false,
    collections: readObjectMap(decoded.collections, isMembership),
    attemptHistory: readObjectMap(decoded.attemptHistory, isAttemptArray),
    lastAttempted: readObjectMap(decoded.lastAttempted, isAttempt),
    revisionHistory: readObjectMap(decoded.revisionHistory, isHistoryArray),
    questionNotes: readObjectMap(decoded.questionNotes, isQuestionNote),
    quickNotes: typeof decoded.quickNotes === 'string' ? decoded.quickNotes : '',
    quickNotesUpdatedAt: typeof decoded.quickNotesUpdatedAt === 'string' ? decoded.quickNotesUpdatedAt : null,
  };
}

/** Reads only through the existing SukaphaStore-backed state-store bridge. */
export function readRevisionTrackerMeta(): RevisionTrackerMeta {
  try { return parseRevisionTrackerMeta(getItem(REVISION_TRACKER_META_KEY)); }
  catch { return defaultRevisionTrackerMeta(); } // SSR or legacy store not initialized
}

/** Questions remain optional until the read-only legacy QB provider is mounted. */
export function createRevisionViewModel(
  snapshot: ParishramStateSnapshot,
  questions?: readonly RevisionQuestion[],
  tracker: RevisionTrackerMeta = readRevisionTrackerMeta(),
): RevisionViewModel {
  return {
    questionCount: snapshot.questionCount,
    topicCount: snapshot.topicCount,
    preQuizAttempts: snapshot.preQuizAttempts,
    progress: snapshot.progress,
    tracker,
    questionsAvailable: questions !== undefined,
    questions: questions ?? null,
  };
}


/** Legacy revision bank uses twelve questions per page. */
export const REVISION_BANK_PAGE_SIZE = 12;
export type RevisionQuestionBank = 'apsc_qb' | 'upsc_qb' | 'entire_qb';
export type RevisionSourceFilter = 'all' | 'apsc' | 'upsc' | 'cds' | 'capf' | 'nda';
export type RevisionStatusFilter = 'all' | 'pending' | 'studied' | 'revised' | 'incorrect' | 'correct';

export interface RevisionBankFilters {
  readonly questionBank?: RevisionQuestionBank;
  readonly collection: RevisionCollectionKey;
  readonly subject?: string;
  readonly topic?: string;
  readonly source?: RevisionSourceFilter;
  readonly status?: RevisionStatusFilter;
  readonly search?: string;
  readonly page?: number;
}
export interface RevisionCollectionCounts {
  readonly revise: number;
  readonly critical: number;
  readonly wrong: number;
}
export interface RevisionBankPage {
  readonly collectionCounts: RevisionCollectionCounts;
  readonly subjectCounts: Readonly<Record<string, number>>;
  readonly microtopicCounts: Readonly<Record<string, number>>;
  readonly filteredCount: number;
  readonly totalPages: number;
  readonly page: number;
  readonly questions: readonly RevisionQuestion[];
}
export interface RevisionBankOverview {
  readonly counts: RevisionCollectionCounts;
  readonly bySubject: Readonly<Record<string, RevisionCollectionCounts>>;
  readonly previews: Readonly<Record<RevisionCollectionKey, readonly RevisionQuestion[]>>;
}

/** Optional legacy classifier injection preserves classifyPreSubTopic behavior. */
export type RevisionMicrotopicClassifier = (question: RevisionQuestion) => string;

const cdsQuestion = (q: RevisionQuestion): boolean =>
  Boolean(q.isCds || /\bCDS/i.test(q.exam || ''));
const capfQuestion = (q: RevisionQuestion): boolean =>
  Boolean(q.isCapf || /\bCAPF/i.test(q.exam || ''));
const ndaQuestion = (q: RevisionQuestion): boolean =>
  Boolean(q.isNda || /\bNDA/i.test(q.exam || ''));
const upscBankQuestion = (q: RevisionQuestion): boolean =>
  Boolean(q.isUpsc || cdsQuestion(q) || capfQuestion(q) || ndaQuestion(q));

export function selectRevisionQuestionPool(
  questions: readonly RevisionQuestion[],
  bank: RevisionQuestionBank = 'apsc_qb',
): readonly RevisionQuestion[] {
  if (bank === 'upsc_qb') return questions.filter(upscBankQuestion);
  if (bank === 'entire_qb') return questions.filter(q => !q.assam);
  return questions;
}

export function selectRevisionCollection(
  questions: readonly RevisionQuestion[],
  tracker: RevisionTrackerMeta,
  collection: RevisionCollectionKey,
): readonly RevisionQuestion[] {
  return questions.filter(q => Boolean(tracker.collections[q.id]?.[collection]));
}

/** The fallback "General" matches legacy behavior when no classifier exists. */
export function getRevisionMicrotopic(
  question: RevisionQuestion,
  classifier?: RevisionMicrotopicClassifier,
): string {
  if (question.topicSub && String(question.topicSub).trim()) {
    return String(question.topicSub).trim().split('—')[0].split('–')[0].trim();
  }
  return classifier ? classifier(question) : 'General';
}

function zeroCounts(): RevisionCollectionCounts {
  return { revise: 0, critical: 0, wrong: 0 };
}
function addMembership(counts: RevisionCollectionCounts, membership?: RevisionCollectionMembership): RevisionCollectionCounts {
  return {
    revise: counts.revise + (membership?.revise ? 1 : 0),
    critical: counts.critical + (membership?.critical ? 1 : 0),
    wrong: counts.wrong + (membership?.wrong ? 1 : 0),
  };
}

/** Subject counts follow the legacy question.topic key, not taxonomy-v2 remapping. */
export function selectRevisionOverview(
  questions: readonly RevisionQuestion[],
  tracker: RevisionTrackerMeta,
  bank: RevisionQuestionBank = 'apsc_qb',
): RevisionBankOverview {
  const pool = selectRevisionQuestionPool(questions, bank);
  let counts = zeroCounts();
  const bySubject: Record<string, RevisionCollectionCounts> = {};
  for (const q of pool) {
    const membership = tracker.collections[q.id];
    if (!membership) continue;
    counts = addMembership(counts, membership);
    if (q.topic) bySubject[q.topic] = addMembership(bySubject[q.topic] ?? zeroCounts(), membership);
  }
  return {
    counts,
    bySubject,
    previews: {
      revise: selectRevisionCollection(pool, tracker, 'revise').slice(0, 3),
      critical: selectRevisionCollection(pool, tracker, 'critical').slice(0, 3),
      wrong: selectRevisionCollection(pool, tracker, 'wrong').slice(0, 3),
    },
  };
}

function lastAttempt(
  id: string,
  tracker: RevisionTrackerMeta,
  preQuizAttempts: Readonly<Record<string, unknown>>,
): RevisionAttempt | null {
  const tracked = tracker.lastAttempted[id];
  if (tracked) return tracked;
  const raw = preQuizAttempts[id];
  if (!isRecord(raw)) return null;
  if (raw.solved) return { correct: true, picked: raw.picked, source: 'prelims' };
  if (Array.isArray(raw.wrongs) && raw.wrongs.length) {
    return { correct: false, picked: raw.wrongs[raw.wrongs.length - 1], source: 'prelims' };
  }
  return null;
}

/**
 * Mirrors renderRbCollectionPage's filter order, pre-filter sidebar counts,
 * 12-item pagination and fallback to the last available page.
 * "Due" and BKT mastery are deliberately absent: legacy revision bank does
 * not define either calculation.
 */
export function selectRevisionBankPage(
  model: RevisionViewModel,
  filters: RevisionBankFilters,
  classifier?: RevisionMicrotopicClassifier,
): RevisionBankPage {
  const pool = selectRevisionQuestionPool(model.questions ?? [], filters.questionBank ?? 'apsc_qb');
  const collectionCounts: RevisionCollectionCounts = {
    revise: selectRevisionCollection(pool, model.tracker, 'revise').length,
    critical: selectRevisionCollection(pool, model.tracker, 'critical').length,
    wrong: selectRevisionCollection(pool, model.tracker, 'wrong').length,
  };
  const base = selectRevisionCollection(pool, model.tracker, filters.collection);
  const subjectCounts: Record<string, number> = {};
  const microtopicCounts: Record<string, number> = {};
  for (const q of base) {
    if (q.topic) subjectCounts[q.topic] = (subjectCounts[q.topic] ?? 0) + 1;
    const micro = getRevisionMicrotopic(q, classifier);
    microtopicCounts[micro] = (microtopicCounts[micro] ?? 0) + 1;
  }
  const search = (filters.search ?? '').trim().toLowerCase();
  const filtered = base.filter(q => {
    if (filters.subject && filters.subject !== 'all' && q.topic !== filters.subject) return false;
    if (filters.topic && filters.topic !== 'all' && q.topic !== filters.topic) return false;
    switch (filters.source ?? 'all') {
      case 'apsc': if (upscBankQuestion(q)) return false; break;
      case 'upsc': if (!q.isUpsc) return false; break;
      case 'cds': if (!cdsQuestion(q)) return false; break;
      case 'capf': if (!capfQuestion(q)) return false; break;
      case 'nda': if (!ndaQuestion(q)) return false; break;
    }
    const status = recordOrEmpty(model.progress?.[q.id]);
    const attempt = lastAttempt(q.id, model.tracker, model.preQuizAttempts);
    switch (filters.status ?? 'all') {
      case 'studied': if (!status.studied) return false; break;
      case 'revised': if (!status.revised) return false; break;
      case 'pending': if (status.studied) return false; break;
      case 'incorrect': if (!attempt || attempt.correct) return false; break;
      case 'correct': if (!attempt || !attempt.correct) return false; break;
    }
    if (search) {
      const hay = `${String(q.stem ?? '')} ${q.exam ?? ''} ${q.topicFull || ''} ${q.topicSub || ''}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / REVISION_BANK_PAGE_SIZE));
  const requested = Number.isFinite(filters.page) ? Math.floor(filters.page!) : 1;
  const page = Math.max(1, Math.min(totalPages, requested));
  return {
    collectionCounts, subjectCounts, microtopicCounts,
    filteredCount: filtered.length, totalPages, page,
    questions: filtered.slice((page - 1) * REVISION_BANK_PAGE_SIZE, page * REVISION_BANK_PAGE_SIZE),
  };
}
