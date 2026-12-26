/** Where exam-pack attempts are kept. New keys, so the old pages never meet records they cannot read. */
import { readKey, type KeyValue, recordAttempt } from './legacy-keys';
import type { Sectional } from '../../domain/exam/sectional';
import type { Response } from '../../domain/exam/score';
import type { EngineEvent } from '../../domain/assessment/session';

export const EXAM_KEYS = { active: 'sukapha_exam_active_v1', attempts: 'sukapha_exam_attempts_v1' } as const;

export type Active = { packId: string; paperId: string; startedAt: number; rev: number } &
  ({ kind: 'sectional'; state: Sectional } | { kind: 'focused'; events: EngineEvent[] });
export interface Attempt {
  id: string; packId: string; paperId: string; startedAt: number; submittedAt: number; reason: 'student' | 'time_up';
  questionIds: string[]; responses: Response[];
  /** Kept so that lists can show a score without loading the answer key. */
  summary: { score: number; max: number; correct: number; incorrect: number; unattempted: number };
}

const write = (store: KeyValue, key: string, value: unknown) => store.setItem(key, JSON.stringify(value));
export const readActive = (store: KeyValue) => readKey<Record<string, Active>>(store, EXAM_KEYS.active, {});
export const readAttempts = (store: KeyValue) => {
  const all = readKey<Attempt[]>(store, EXAM_KEYS.attempts, []);
  return Array.isArray(all) ? all : [];
};

export class Conflict extends Error { constructor() { super('This test is open in another tab, which has saved a newer copy.'); } }

/** Saves an unfinished attempt, unless another tab has moved it on or finished it. */
export function saveActive(store: KeyValue, next: Active): Active {
  const all = readActive(store), had = all[next.paperId];
  if (had ? had.startedAt !== next.startedAt || had.rev !== next.rev : next.rev !== 0) throw new Conflict();
  const saved = { ...next, rev: next.rev + 1 };
  write(store, EXAM_KEYS.active, { ...all, [next.paperId]: saved });
  return saved;
}
export function dropActive(store: KeyValue, paperId: string) {
  const all = readActive(store);
  delete all[paperId];
  write(store, EXAM_KEYS.active, all);
}

export const attemptId = (paperId: string, startedAt: number) => `${paperId}@${startedAt}`;

/**
 * Stores a finished attempt once. Progress records are written only for answers to questions whose key
 * can be scored, so an unresolved question never counts for or against the student.
 */
export function finishAttempt(store: KeyValue, attempt: Attempt, correctOf: (questionId: string) => string | null) {
  const all = readAttempts(store);
  if (!all.some(a => a.id === attempt.id)) {
    write(store, EXAM_KEYS.attempts, [attempt, ...all]);
    const at = new Date(attempt.submittedAt).toISOString();
    attempt.questionIds.forEach((id, i) => {
      const picked = attempt.responses[i].answer, correct = correctOf(id);
      if (picked && correct) recordAttempt(store, id, picked, picked === correct, 'exam_pack', at);
    });
  }
  dropActive(store, attempt.paperId);
}
