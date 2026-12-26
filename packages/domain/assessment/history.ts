/** Builds the result record in the shape the old Performance page reads (finishMockTest in js/mock-ui-functions.js). */
import { tally, type Marking } from './scoring';
import { presets, type Mode } from './mock';

type Q = Record<string, any>;
export interface Topic { key: string; short: string }
export interface Finished {
  mode: string; marking: string; pool: string; questions: Q[]; answers: Record<string, string>; marked: Record<string, boolean>;
  startedAt: number; endedAt: number; durationSec: number; timeUp: boolean; topics: Topic[];
  paper?: { paperId: string; title: string; positiveMarks: number; negativeMarks: number; maximumMarks: number };
}

export function difficultyOf(q: Q): 'Easy' | 'Medium' | 'Hard' {
  const stem = String(q.stem || '').toLowerCase(), upsc = String(q.exam || '').startsWith('UPSC');
  // The old pattern also lists "statement i" and "statement 1", but invisible control characters in the old file
  // mean those two never match. This keeps today's labels.
  const multi = /consider the following|which of the following statements|how many of the above|only one|only two|only three/.test(stem);
  const match = /match list|assertion\s*\(a\)|both \(a\) and \(r\)|pairs? given above/.test(stem);
  if (upsc && (stem.includes('how many of the above') || stem.includes('statement-i') || (multi && stem.length > 210) || (match && stem.length > 220))) return 'Hard';
  if (!upsc && multi && stem.length > 260) return 'Hard';
  return upsc || multi || match || stem.length > 145 ? 'Medium' : 'Easy';
}

export const clock = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map(n => String(n).padStart(2, '0')).join(':');
};

export const markingFor = (f: Pick<Finished, 'marking' | 'paper'>, table: Record<string, Marking>): Marking =>
  f.paper ? { positive: f.paper.positiveMarks, negative: f.paper.negativeMarks } : table[f.marking] ?? table.raw;

export function historyRecord(f: Finished, table: Record<string, Marking>) {
  const marking = markingFor(f, table);
  const t = tally(f.questions.map((q, i) => ({ picked: f.answers[i], correct: q.answer, unscored: q.paperUnscored })), marking);
  const cell = () => ({ c: 0, w: 0, s: 0, t: 0 });
  const subjectStats: Record<string, any> = Object.fromEntries(f.topics.map(p => [p.key, { key: p.key, short: p.short, ...cell() }]));
  const diffStats = { Easy: cell(), Medium: cell(), Hard: cell() }, region = { assam: cell(), nat: cell() };
  f.questions.forEach((q, i) => {
    if (q.paperUnscored) return;
    const k = !f.answers[i] ? 's' : f.answers[i] === q.answer ? 'c' : 'w';
    for (const b of [region[q.assam ? 'assam' : 'nat'], diffStats[difficultyOf(q)], subjectStats[q.topic]]) if (b) { b.t++; b[k]++; }
  });
  const total = f.questions.length;
  let score = t.score, maxScore = total * 2, scoreText: string;
  if (f.paper) { maxScore = f.paper.maximumMarks - t.unscored * f.paper.positiveMarks; scoreText = String(Number(score.toFixed(3))); }
  else if (f.marking === 'apsc') scoreText = Number.isInteger(score) ? String(score) : score.toFixed(1);
  else if (f.marking === 'cds') { maxScore = total === 120 ? 100 : Math.round((total * 100 / 120) * 100) / 100; scoreText = score.toFixed(2); }
  else scoreText = score.toFixed(2);
  const used = Math.min(f.durationSec, Math.max(0, Math.floor((f.endedAt - f.startedAt) / 1000)));
  const when = new Date(f.endedAt), mode = (f.mode in presets ? f.mode : 'apsc_mode') as Mode;
  const prefix = { cds_mode: 'CDSE Mock · ', upsc_mode: 'UPSC Mock · ', apsc_mode: 'APSC Mock · ' }[mode];
  return {
    id: `mock-${f.startedAt}`, timestamp: f.endedAt,
    date: when.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    dateTime: when.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
    iso: when.toISOString(), mode, pool: f.pool,
    poolLabel: f.paper?.title ?? prefix + (f.pool === 'all_both' ? 'All Banks' : f.pool === 'upsc_cds' ? 'UPSC+CDSE+CAPF+NDA' : 'Mixed'),
    marking: f.marking, submitReason: f.timeUp ? "Time's up — Auto-submitted" : 'Submitted manually',
    questionIds: f.questions.map(q => q.id),
    ...(f.paper ? {
      attemptType: 'original_paper', paperId: f.paper.paperId, paperTitle: f.paper.title, durationSec: f.durationSec,
      paperOptionOrders: f.questions.map(q => q.canonicalOptionOrder), paperVariants: f.questions.map(q => q.paperVariant || null),
      paperSourceImages: f.questions.map(q => q.paperSourceImage), paperUnscored: f.questions.map(q => q.paperUnscored), unscored: t.unscored,
    } : {}),
    answers: { ...f.answers }, marked: { ...f.marked }, correctAnswers: f.questions.map(q => q.answer),
    score: Number(score.toFixed(3)), scoreText: `${scoreText} / ${maxScore}`, maxScore,
    correct: t.correct, wrong: t.wrong, skipped: t.skipped, total,
    accuracy: t.correct + t.wrong ? Math.round((t.correct / (t.correct + t.wrong)) * 100) : 0,
    timeUsedSec: used, timeUsed: clock(used), subjectStats, diffStats, regionStats: mode === 'apsc_mode' ? region : null,
  };
}
