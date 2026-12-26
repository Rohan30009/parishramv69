/** Scores a finished attempt. Marks are added as whole numbers of a common fraction, never as rounded decimals. */
import type { Key, Pack, PackQuestion, Ratio } from './types';
import { scoredKey } from './types';

export interface Response { answer?: string; marked: boolean; visited: boolean; ms: number }
export type Outcome = 'correct' | 'incorrect' | 'unattempted' | 'excluded';
export interface Row {
  total: number; correct: number; incorrect: number; unattempted: number;
  /** Positions whose key is flagged or missing. They add and remove no marks. */
  excluded: number; excludedAnswered: number; scored: number;
  attempted: number; score: number; max: number; negative: number; ms: number; attemptedMs: number;
  accuracy: number | null; attemptRate: number; averageMs: number | null;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
export function marksFor(correct: number, wrong: number, marking: Pack['marking']) {
  const [cn, cd]: Ratio = marking.correct, [wn, wd]: Ratio = marking.wrong;
  const den = (cd / gcd(cd, wd)) * wd;
  const plus = correct * cn * (den / cd), minus = wrong * wn * (den / wd);
  return { score: (plus - minus) / den, negative: minus / den };
}

export const outcomeOf = (r: Response, key: Key | undefined): Outcome =>
  !scoredKey(key) ? 'excluded' : !r.answer ? 'unattempted' : r.answer === key.answer ? 'correct' : 'incorrect';

export function summarise(rows: { r: Response; outcome: Outcome }[], marking: Pack['marking']): Row {
  const of = (o: Outcome) => rows.filter(x => x.outcome === o).length;
  const correct = of('correct'), incorrect = of('incorrect'), excluded = of('excluded');
  const excludedAnswered = rows.filter(x => x.outcome === 'excluded' && x.r.answer).length;
  const attempted = rows.filter(x => x.r.answer).length;
  const attemptedMs = rows.filter(x => x.r.answer).reduce((t, x) => t + x.r.ms, 0);
  return {
    total: rows.length, correct, incorrect, unattempted: rows.length - attempted, excluded, excludedAnswered, scored: rows.length - excluded,
    attempted, ...marksFor(correct, incorrect, marking), max: marksFor(rows.length - excluded, 0, marking).score,
    ms: rows.reduce((t, x) => t + x.r.ms, 0), attemptedMs,
    accuracy: correct + incorrect ? correct / (correct + incorrect) : null,
    attemptRate: rows.length ? attempted / rows.length : 0,
    averageMs: attempted ? attemptedMs / attempted : null,
  };
}

export function score(pack: Pack, questions: PackQuestion[], keys: Map<string, Key>, responses: Response[]) {
  const rows = questions.map((q, i) => ({ q, r: responses[i], outcome: outcomeOf(responses[i], keys.get(q.id)) }));
  const group = (of: (q: PackQuestion) => string) => {
    const names = [...new Set(rows.map(x => of(x.q)))];
    return names.map(name => ({ name, ...summarise(rows.filter(x => of(x.q) === name), pack.marking) }));
  };
  return {
    rows, all: summarise(rows, pack.marking),
    sections: pack.sections.map(s => ({ id: s.id, name: s.name, ...summarise(rows.filter(x => x.q.section === s.id), pack.marking) })),
    topics: group(q => q.topic),
    provisional: questions.filter(q => keys.get(q.id)?.status === 'provisional').length,
  };
}

/** Marks to two places for reading, without trailing zeroes: 2.5, 297.5, -0.83. */
export const showMarks = (x: number) => String(Math.round(x * 100) / 100).replace('-', '−');
