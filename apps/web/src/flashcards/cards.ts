/** Cards come from the same engine and data files the old pages use, so IDs and wording are identical. */
import { need, loadBank, shared, type Q } from '../solver/bank';
import { relatedCards, type Related, type Relationship } from '../../../../packages/domain/recall/related';
import type { CardRef, ScheduleState } from '../../../../packages/domain/recall/core';

export interface Card {
  card_id: string; front: string; back: string; explanation?: string; card_category: string; subject: string; subject_code: string;
  parent_topic_id?: string; microtopic_id?: string; recall_module_id?: string; module_title?: string; source_reference?: string; source_url?: string;
  source_question_id?: string; competency_ids?: string[]; content_version?: string;
  /** The question itself, for original-question cards. */
  question?: Q;
}
export interface DeckCard extends Card, ScheduleState { suspended?: boolean; createdAt?: string }
export interface SubjectState { cardsById: Record<string, Card>; cardsByModule: Record<string, Card[]>; relationships: Record<string, Relationship & { title?: string; parent_topic_id?: string }>; questionMappings: Record<string, any> }
export interface Recommendation { originalQuestion: Card | null; coreConcepts: Card[]; relatedConcepts: Card[]; commonlyConfused: Card[]; exceptions: Card[]; moduleId: string; mappingLevel?: string; ineligibleReason: string | null }

interface Old {
  FlashcardEngine: {
    loadSubjectData(code: string): Promise<SubjectState>; getState(code: string): SubjectState | null; subjectForQuestion(q: Q): string | null;
    subjectForModule(id: string): string | null; canOpenQuestion(q: Q): boolean; buildQuestionCard(q: Q): Card | null; recommendForQuestion(q: Q, ctx?: { outcome?: string }): Recommendation;
  };
  FlashcardScheduler: {
    loadStore(): { cards: Record<string, DeckCard> }; saveStore(s: unknown): boolean; todayISO(d?: string): string; scheduleNext(s: Partial<ScheduleState>, rating: string, day: string, intervals?: number[]): ScheduleState;
    addCard(c: Card): { added: boolean; reason?: string }; getStats(): { total: number; dueToday: number }; exportAnkiTSV(): string; clearAll(): boolean;
  };
  SukaphaSubjects: { list: { code: string; id: string; name: string; modulePrefix: string; storageKey: string }[] };
}
export const old = window as unknown as Old;
export const subjects = () => old.SukaphaSubjects.list;
export const subjectName = (code: string) => subjects().find(s => s.code === code)?.name ?? code;
export const load = (code: string) => old.FlashcardEngine.loadSubjectData(code);
export const allCards = (code: string) => Object.values(old.FlashcardEngine.getState(code)?.cardsById ?? {});
const codeOf = (id: string) => (id.startsWith('FC-') ? id.split('-')[1] : null);

export const categoryLabel = (kind: string) => ({ core_concept: 'Core concept', constitutional_provision: 'Constitutional provision', adjacent_concept: 'Exam fact', misconception: 'Exam trap', application: 'Application', comparative: 'Comparison', exception: 'Exception', question: 'Previous-year question' } as Record<string, string>)[kind] ?? 'Concept';

/** Topic titles come from the recall files; a card only carries the topic's ID. */
const titles = new Map<string, Record<string, string>>();
export async function loadTitles(code: string) {
  if (titles.has(code)) return;
  const id = subjects().find(s => s.code === code)!.id;
  try {
    const modules = await shared.SukaphaStore.fetchJSON(`../content/recall/${id}.json`) as { body: { parent_topic_id: string; parent_topic_title: string } }[];
    titles.set(code, Object.fromEntries(modules.map(m => [m.body.parent_topic_id, m.body.parent_topic_title])));
  } catch { /* The module title is shown instead. */ }
}
export const topicTitle = (c: Card) => titles.get(c.subject_code)?.[c.parent_topic_id ?? ''] ?? '';

/** Looks each ID up in the card bank, then the question bank, then the student's own deck. Cards that are gone are left out. */
export async function resolveCards(ids: string[]): Promise<Map<string, Card>> {
  const codes = new Set(ids.map(codeOf).filter((c): c is string => !!c && subjects().some(s => s.code === c)));
  await Promise.all([...codes].flatMap(c => [load(c), loadTitles(c)]));
  const out = new Map<string, Card>(), questionIds = ids.filter(id => id.startsWith('QFC-')).map(id => id.slice(4));
  if (questionIds.length) {
    const bank = await loadBank(), questions = (await need(bank, questionIds.filter(q => bank.itemById.has(q)))).filter(Boolean);
    for (const q of questions) {
      const card = await questionCard(q);
      if (card) out.set(card.card_id, card);
    }
  }
  const deck = old.FlashcardScheduler.loadStore().cards;
  for (const id of ids) {
    if (out.has(id)) continue;
    const code = codeOf(id), card = (code && old.FlashcardEngine.getState(code)?.cardsById[id]) || deck[id];
    if (card?.front && card.back) out.set(id, card);
  }
  return out;
}
export async function questionCard(q: Q): Promise<Card | null> {
  const code = old.FlashcardEngine.subjectForQuestion(q);
  if (!code) return null;
  await Promise.all([load(code), loadTitles(code)]);
  const card = old.FlashcardEngine.buildQuestionCard(q);
  return card && { ...card, question: q };
}
export function related(card: Card): Related<Card>[] {
  const state = old.FlashcardEngine.getState(card.subject_code);
  if (!state) return [];
  const linked: string[] = card.source_question_id ? state.questionMappings[card.source_question_id]?.recommended_concept_card_ids ?? [] : [];
  return relatedCards(card, Object.values(state.cardsById), state.relationships, linked);
}
/** Only mappings already on the card are used. None are worked out from the module or the wording. */
export const refOf = (c: Card): CardRef => ({
  flashcardId: c.card_id, sourceQuestionId: c.source_question_id || null, subjectId: c.subject_code, topicId: c.parent_topic_id ?? '',
  microtopicId: c.recall_module_id || c.microtopic_id || '', competencyIds: c.competency_ids ?? [],
});
