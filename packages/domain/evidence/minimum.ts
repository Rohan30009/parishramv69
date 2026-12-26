/** How much may be claimed from answered questions. The thresholds are proposals from the plan, not validated values. */
export interface Answer { questionId: string; correct: boolean; at: string | null }
export interface Estimate {
  state: 'not_enough_evidence' | 'early' | 'estimated';
  questions: number; correct: number; days: number;
  accuracy: number | null; low: number | null; high: number | null;
}
/** Only the first answer to each question counts: later tries measure memory of this question. */
export function firstPerQuestion(answers: Answer[]): Answer[] {
  const first = new Map<string, Answer>();
  for (const a of [...answers].sort((x, y) => (x.at ?? '').localeCompare(y.at ?? ''))) if (!first.has(a.questionId)) first.set(a.questionId, a);
  return [...first.values()];
}
export function estimate(answers: Answer[]): Estimate {
  const list = firstPerQuestion(answers), n = list.length, k = list.filter(a => a.correct).length;
  const days = new Set(list.map(a => a.at?.slice(0, 10)).filter(Boolean)).size;
  const state = n >= 10 && days >= 3 ? 'estimated' : n >= 5 && days >= 2 ? 'early' : 'not_enough_evidence';
  if (state === 'not_enough_evidence') return { state, questions: n, correct: k, days, accuracy: null, low: null, high: null };
  // Wilson 95% interval: honest about how wide the range is with few answers.
  const p = k / n, z = 1.96, d = 1 + (z * z) / n, mid = (p + (z * z) / (2 * n)) / d, half = (z / d) * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return { state, questions: n, correct: k, days, accuracy: p, low: state === 'estimated' ? Math.max(0, mid - half) : null, high: state === 'estimated' ? Math.min(1, mid + half) : null };
}
