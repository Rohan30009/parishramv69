/** Read-only flashcard projections. The legacy scheduler owns all writes and review rules. */
import type { ParishramStateSnapshot } from './state-store';

export const FLASHCARD_STORAGE_KEY = 'sukapha_flashcards_v1';

export interface FlashcardBankCard {
  readonly card_id: string;
  readonly subject?: string;
  readonly subject_code?: string;
  readonly parent_topic_id?: string | null;
  readonly microtopic_id?: string | null;
  readonly card_category?: string;
  readonly front?: string;
  readonly back?: string;
  readonly recall_module_id?: string;
  readonly related_question_ids?: readonly string[];
}
export interface FlashcardSubjectBank {
  readonly schema_version: string;
  readonly subject_code: string;
  readonly subject_name: string;
  readonly cards: readonly FlashcardBankCard[];
  readonly total_cards: number;
  readonly total_modules_covered: number;
  readonly category_breakdown: Readonly<Record<string, number>>;
  readonly content_version?: string;
}
export interface SavedFlashcard {
  readonly card_id?: string;
  readonly subject?: string;
  readonly subject_code?: string;
  readonly front?: string;
  readonly back?: string;
  readonly suspended?: boolean;
  readonly learningState?: string;
  readonly lapseCount?: number;
  readonly nextReviewDate?: string | null;
  readonly [key: string]: unknown;
}
export interface FlashcardStore {
  readonly schema_version?: string;
  readonly updated_at?: string;
  readonly cards: Readonly<Record<string, SavedFlashcard>>;
}
export interface FlashcardStats {
  readonly total: number;
  readonly dueToday: number;
  readonly overdue: number;
  readonly newCards: number;
  readonly learning: number;
  readonly frequentlyForgotten: number;
  readonly maintenance: number;
  readonly suspended: number;
  readonly bySubject: Readonly<Record<string, number>>;
}
export interface FlashcardDeckSummary {
  readonly subjectCode: string;
  readonly subjectName: string;
  readonly availableCards: number;
  readonly modulesCovered: number;
  readonly categoryBreakdown: Readonly<Record<string, number>>;
  readonly savedCards: number;
}
export interface FlashcardViewModel {
  readonly questionCount: number;
  readonly topicCount: number;
  readonly savedAvailable: boolean;
  readonly stats: FlashcardStats | null;
  readonly duePreview: readonly SavedFlashcard[] | null;
  readonly decks: readonly FlashcardDeckSummary[];
}
export interface FlashcardSchedulerReadOnly {
  loadStore(): FlashcardStore;
  getStats(refDateISO?: string): FlashcardStats;
  todayISO(): string;
}

/** Optional browser bridge to the existing, authoritative scheduler. Never mutates its store. */
export function readFlashcardScheduler(): FlashcardSchedulerReadOnly | undefined {
  if (typeof window === 'undefined') return undefined;
  const scheduler = (window as Window & { FlashcardScheduler?: FlashcardSchedulerReadOnly }).FlashcardScheduler;
  return scheduler && typeof scheduler.loadStore === 'function' &&
    typeof scheduler.getStats === 'function' && typeof scheduler.todayISO === 'function'
    ? scheduler : undefined;
}

/** Identical predicate and insertion order to flashcard-ui.js openCentre(). */
export function selectFlashcardDuePreview(store: FlashcardStore, todayISO: string, limit = 10): readonly SavedFlashcard[] {
  return Object.keys(store.cards).map(id => store.cards[id]).filter(card =>
    !card.suspended && (!card.nextReviewDate || card.nextReviewDate <= todayISO)
  ).slice(0, Math.max(0, Math.floor(limit)));
}

/** Mirrors flashcard-scheduler.js getStats() without scheduling or persisting anything. */
export function selectFlashcardStats(store: FlashcardStore, todayISO: string): FlashcardStats {
  const bySubject: Record<string, number> = {};
  let total = 0, dueToday = 0, overdue = 0, newCards = 0;
  let learning = 0, frequentlyForgotten = 0, maintenance = 0, suspended = 0;
  for (const id of Object.keys(store.cards)) {
    const c = store.cards[id];
    total++;
    const subject = c.subject || 'Other';
    bySubject[subject] = (bySubject[subject] || 0) + 1;
    if (c.suspended) { suspended++; continue; }
    if (c.learningState === 'new') newCards++;
    else if (c.learningState === 'maintenance') maintenance++;
    else learning++;
    if ((c.lapseCount || 0) >= 2) frequentlyForgotten++;
    if (c.nextReviewDate && c.nextReviewDate < todayISO) overdue++;
    if (c.nextReviewDate && c.nextReviewDate <= todayISO) dueToday++;
  }
  return { total, dueToday, overdue, newCards, learning, frequentlyForgotten, maintenance, suspended, bySubject };
}

/** Subject bank metadata is distinct from the user's saved deck. */
export function selectFlashcardDeckSummaries(
  banks: readonly FlashcardSubjectBank[], store?: FlashcardStore,
): readonly FlashcardDeckSummary[] {
  const savedByCode: Record<string, number> = {};
  if (store) for (const id of Object.keys(store.cards)) {
    const card = store.cards[id];
    const code = card.subject_code || (/^FC-([A-Z]+)-/.exec(id)?.[1] ?? '');
    if (code) savedByCode[code] = (savedByCode[code] || 0) + 1;
  }
  return banks.map(bank => ({
    subjectCode: bank.subject_code, subjectName: bank.subject_name,
    availableCards: bank.cards.length, modulesCovered: bank.total_modules_covered,
    categoryBreakdown: bank.category_breakdown,
    savedCards: savedByCode[bank.subject_code] || 0,
  }));
}

/** The second and third inputs are optional: state-store snapshots do not contain saved cards or academic banks. */
export function createFlashcardViewModel(
  snapshot: ParishramStateSnapshot,
  banks: readonly FlashcardSubjectBank[] = [],
  scheduler?: FlashcardSchedulerReadOnly,
  previewLimit = 10,
): FlashcardViewModel {
  const active = scheduler ?? readFlashcardScheduler();
  if (!active) return {
    questionCount: snapshot.questionCount, topicCount: snapshot.topicCount,
    savedAvailable: false, stats: null, duePreview: null,
    decks: selectFlashcardDeckSummaries(banks),
  };
  try {
    const store = active.loadStore();
    const today = active.todayISO();
    return {
      questionCount: snapshot.questionCount, topicCount: snapshot.topicCount,
      savedAvailable: true, stats: active.getStats(today),
      duePreview: selectFlashcardDuePreview(store, today, previewLimit),
      decks: selectFlashcardDeckSummaries(banks, store),
    };
  } catch {
    return {
      questionCount: snapshot.questionCount, topicCount: snapshot.topicCount,
      savedAvailable: false, stats: null, duePreview: null,
      decks: selectFlashcardDeckSummaries(banks),
    };
  }
}


/** Contracts taken from data/flashcards/*-question-mappings.json. */
export interface FlashcardQuestionMapping {
  readonly question_id: string;
  readonly module_id: string;
  readonly parent_topic_id: string;
  readonly microtopic_id: string;
  readonly eligible_question_card: boolean;
  readonly ineligible_reason: string | null;
  readonly mapping_level: string;
  readonly recommended_concept_card_ids: readonly string[];
  readonly answer_key_status?: string;
}
export interface FlashcardQuestionMappingRegistry {
  readonly schema_version: string;
  readonly subject_code: string;
  readonly mappings: Readonly<Record<string, FlashcardQuestionMapping>>;
  readonly total_questions: number;
  readonly eligible_question_cards: number;
  readonly fallback_mappings?: number;
  readonly lexical_ranked_mappings?: number;
}

/** SCI-M030 is an empty array in the existing science relationship registry. */
export interface FlashcardConceptRelationship {
  readonly module_id: string;
  readonly parent_topic_id: string;
  readonly title: string;
  readonly core_concepts: readonly string[];
  readonly adjacent_concepts: readonly string[];
  readonly commonly_confused: readonly string[];
  readonly institutional_comparisons: readonly string[];
  readonly application_concepts: readonly string[];
  readonly exceptions: readonly string[];
}
export interface FlashcardRelationshipRegistry {
  readonly schema_version: string;
  readonly subject_code: string;
  readonly relationships: Readonly<Record<string, FlashcardConceptRelationship | readonly never[]>>;
  readonly total_modules?: number;
  readonly total_adjacent_links?: number;
}
export interface FlashcardMappingSummary {
  readonly subjectCode: string;
  readonly mappedQuestions: number;
  readonly eligibleQuestions: number;
  readonly mappingLevels: Readonly<Record<string, number>>;
  readonly answerKeyStatuses: Readonly<Record<string, number>>;
}
export interface FlashcardRelationshipSummary {
  readonly subjectCode: string;
  readonly modules: number;
  readonly adjacentLinks: number;
  readonly coreConceptReferences: number;
}
export function selectFlashcardQuestionMapping(
  registries: readonly FlashcardQuestionMappingRegistry[],
  questionId: string,
  subjectCode?: string,
): FlashcardQuestionMapping | undefined {
  for (const registry of registries) {
    if (subjectCode && registry.subject_code !== subjectCode) continue;
    const mapping = registry.mappings[questionId];
    if (mapping) return mapping;
  }
  return undefined;
}

/** Recommendations remain ordered; no inferred matching or eligibility changes. */
export function selectFlashcardRecommendedConceptIds(
  registries: readonly FlashcardQuestionMappingRegistry[],
  questionId: string,
  subjectCode?: string,
): readonly string[] {
  return selectFlashcardQuestionMapping(registries, questionId, subjectCode)
    ?.recommended_concept_card_ids ?? [];
}

export function selectFlashcardMappingSummaries(
  registries: readonly FlashcardQuestionMappingRegistry[],
): readonly FlashcardMappingSummary[] {
  return registries.map(registry => {
    const mappingLevels: Record<string, number> = {};
    const answerKeyStatuses: Record<string, number> = {};
    let eligibleQuestions = 0;
    for (const mapping of Object.values(registry.mappings)) {
      if (mapping.eligible_question_card) eligibleQuestions++;
      mappingLevels[mapping.mapping_level] = (mappingLevels[mapping.mapping_level] ?? 0) + 1;
      if (mapping.answer_key_status !== undefined) {
        answerKeyStatuses[mapping.answer_key_status] = (answerKeyStatuses[mapping.answer_key_status] ?? 0) + 1;
      }
    }
    return {
      subjectCode: registry.subject_code,
      mappedQuestions: Object.keys(registry.mappings).length,
      eligibleQuestions,
      mappingLevels,
      answerKeyStatuses,
    };
  });
}

export function selectFlashcardConceptRelationship(
  registries: readonly FlashcardRelationshipRegistry[],
  moduleId: string,
  subjectCode?: string,
): FlashcardConceptRelationship | undefined {
  for (const registry of registries) {
    if (subjectCode && registry.subject_code !== subjectCode) continue;
    const entry = registry.relationships[moduleId];
    if (entry && !Array.isArray(entry)) return entry as FlashcardConceptRelationship;
  }
  return undefined;
}

export function selectFlashcardRelationshipSummaries(
  registries: readonly FlashcardRelationshipRegistry[],
): readonly FlashcardRelationshipSummary[] {
  return registries.map(registry => {
    let modules = 0, adjacentLinks = 0, coreConceptReferences = 0;
    for (const entry of Object.values(registry.relationships)) {
      if (Array.isArray(entry)) continue;
      const relation = entry as FlashcardConceptRelationship;
      modules++;
      adjacentLinks += relation.adjacent_concepts.length;
      coreConceptReferences += relation.core_concepts.length;
    }
    return { subjectCode: registry.subject_code, modules, adjacentLinks, coreConceptReferences };
  });
}
