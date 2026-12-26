/** Turns a submitted test into a stored result. Runs once per attempt, however often it is asked. */
import { attemptId, finishAttempt, readAttempts, dropActive, type Attempt } from '../../../../packages/data/student/exam-store';
import { score, type Response } from '../../../../packages/domain/exam/score';
import { scoredKey, type Pack, type PackQuestion } from '../../../../packages/domain/exam/types';
import { shared } from '../solver/store';
import { reloadBank } from '../solver/bank';
import { loadKeys } from './packs';

export interface Done { paperId: string; startedAt: number; submittedAt: number; reason: 'student' | 'time_up'; responses: Response[] }

export async function finish(pack: Pack, questions: PackQuestion[], done: Done): Promise<string> {
  const id = attemptId(done.paperId, done.startedAt), store = shared.SukaphaStore;
  if (readAttempts(store).some(a => a.id === id)) { dropActive(store, done.paperId); return id; }
  const keys = await loadKeys(pack.id, done.paperId), all = score(pack, questions, keys, done.responses).all;
  const attempt: Attempt = {
    id, packId: pack.id, ...done, questionIds: questions.map(q => q.id),
    summary: { score: all.score, max: all.max, correct: all.correct, incorrect: all.incorrect, unattempted: all.unattempted },
  };
  finishAttempt(store, attempt, q => { const k = keys.get(q); return scoredKey(k) ? k.answer : null; });
  reloadBank();
  return id;
}
export const resultHref = (packId: string, paperId: string, id: string) => `#/exam/${packId}/${paperId}?attempt=${encodeURIComponent(id)}`;
