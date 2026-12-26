/**
 * While the old pages exist, the new screens also save in the old format under the old names,
 * so progress shows up the same in both. Mirrors js/revision-ui-functions.js, the recall files
 * and saveActiveMock in js/mock-ui-functions.js.
 */
export interface KeyValue { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }

export const KEYS = {
  practice: 'apsc_pre_quiz_attempts_v2', tracker: 'apsc_upsc_tracker_meta_v1', activeTest: 'sukapha_active_mock_v1',
  testHistory: 'apsc_mock_full_history_v1', solver: 'sukapha_solver_practice_v1',
} as const;

/** Missing means empty. Unreadable text throws, so it is never overwritten with something smaller. */
export function readKey<T>(store: KeyValue, key: string, empty: T): T {
  const raw = store.getItem(key);
  if (raw === null) return empty;
  const value = JSON.parse(raw);
  if (typeof value !== 'object' || value === null) throw new Error('Saved data under ' + key + ' is not readable');
  return value as T;
}
const writeKey = (store: KeyValue, key: string, value: unknown) => store.setItem(key, JSON.stringify(value));

export function recordAttempt(store: KeyValue, qid: string, picked: string | null, correct: boolean, source: string, at: string) {
  const t = readKey<any>(store, KEYS.tracker, { version: 1, migratedPreQuiz: false, collections: {}, attemptHistory: {}, lastAttempted: {}, revisionHistory: {}, questionNotes: {}, quickNotes: '', quickNotesUpdatedAt: null });
  t.attemptHistory ??= {}; t.lastAttempted ??= {}; t.collections ??= {};
  (t.attemptHistory[qid] ??= []).push({ ts: at, picked, correct, source });
  t.lastAttempted[qid] = { ts: at, picked, correct, source };
  if (!correct) (t.collections[qid] ??= { revise: false, critical: false, wrong: false }).wrong = true;
  writeKey(store, KEYS.tracker, t);
}

export function recordPracticePick(store: KeyValue, qid: string, picked: string, correct: boolean) {
  const all = readKey<any>(store, KEYS.practice, {});
  const q = (all[qid] ??= { picked: null, wrongs: [], solved: false });
  q.picked = picked;
  if (correct) q.solved = true;
  else { q.wrongs ??= []; if (!q.wrongs.includes(picked)) q.wrongs.push(picked); }
  writeKey(store, KEYS.practice, all);
}

export interface Subject { id: string; topic: string; storageKey: string }
/** Updates the "needs recall" counters of every recall module the question belongs to. */
export function recordRecall(store: KeyValue, subjects: Subject[], q: Record<string, any>, correct: boolean, at: string) {
  for (const s of subjects) {
    const mid = q[`${s.id}RecallModuleId`];
    if (!mid || (s.id === 'polity' && q.topic !== 'iv')) continue;
    const all = readKey<any>(store, s.storageKey, {});
    if (s.id === 'polity') {
      const cur = all[mid] ?? { status: 'Not started', readingCompleted: false, masteryDemonstrated: false, wrongCount: 0, rightCount: 0 };
      cur.status = !correct ? (cur.status === 'Mastery demonstrated' ? 'Reassessment due' : 'Recall recommended') : cur.readingCompleted ? 'Reinforcement attempted' : cur.status;
      if (correct) cur.rightCount = (cur.rightCount || 0) + 1; else cur.wrongCount = (cur.wrongCount || 0) + 1;
      cur.updatedAt = at;
      all[mid] = cur;
    } else {
      const cur = { ...(all[mid] ?? { status: 'Not started', readingStarted: false, readingCompleted: false, masteryDemonstrated: false, wrongCount: 0, rightCount: 0, recallRecommendedCount: 0, reinforcementAttempts: 0 }) };
      if (correct) {
        cur.rightCount = (cur.rightCount || 0) + 1;
        if (cur.readingCompleted) cur.reinforcementAttempts = (cur.reinforcementAttempts || 0) + 1;
      } else {
        cur.wrongCount = (cur.wrongCount || 0) + 1;
        cur.recallRecommendedCount = (cur.recallRecommendedCount || 0) + 1;
        cur.masteryDemonstrated = false;
        cur.status = cur.readingCompleted ? 'Reassessment due' : 'Needs recall';
      }
      cur[s.id === 'geography' || s.id === 'economy' ? 'lastUpdated' : 'updatedAt'] = at;
      all[mid] = cur;
    }
    writeKey(store, s.storageKey, all);
  }
}
