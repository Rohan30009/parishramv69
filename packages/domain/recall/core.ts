/** Recall events and everything worked out from them. No browser, storage or screen code here. */
import { POLICY, ratingOf, type RatingId } from './config';

export interface ScheduleState {
  intervalIndex: number; interval: number; reviewCount: number; lapseCount: number; learningState: string;
  lastReviewDate: string | null; nextReviewDate: string | null; history: { date: string; rating: string; interval: number }[];
}
export type ReviewSource = 'due' | 'bookmarks' | 'module' | 'revision' | 'question-review' | 'related';

export interface RecallEvent {
  id: string; schema: 1;
  flashcardId: string; sourceQuestionId: string | null; studentId: 'local';
  sessionId: string; attemptId: string;
  /** Null: the answer was seen and left without a rating. That is not a failed recall. */
  rating: RatingId | null; score: number | null;
  reviewedAt: string; createdAt: string; updatedAt: string;
  subjectId: string; topicId: string; microtopicId: string; competencyIds: string[];
  source: ReviewSource;
  /** The card's schedule before this attempt was first rated, so a correction starts from the same place. */
  before?: ScheduleState;
}
export type CardRef = Pick<RecallEvent, 'flashcardId' | 'sourceQuestionId' | 'subjectId' | 'topicId' | 'microtopicId' | 'competencyIds'>;
export interface Attempt { sessionId: string; attemptId: string; source: ReviewSource }
export type Events = Record<string, RecallEvent>;

export const eventId = (attemptId: string, cardId: string) => `recall:${attemptId}:${cardId}`;

/**
 * One event per card per attempt. The same rating again returns the same object, so nothing is written;
 * a different rating corrects the attempt. A missing rating never replaces a given one.
 */
export function record(events: Events, card: CardRef, attempt: Attempt, rating: RatingId | null, at: string, before?: ScheduleState): Events {
  const id = eventId(attempt.attemptId, card.flashcardId), old = events[id];
  if (old && (old.rating === rating || rating === null)) return events;
  const event: RecallEvent = {
    ...card, ...attempt, id, schema: 1, studentId: 'local', rating, score: rating ? ratingOf(rating).score : null,
    reviewedAt: at, createdAt: old?.createdAt ?? at, updatedAt: at,
    ...(old?.before ?? before ? { before: old?.before ?? before } : {}),
  };
  return { ...events, [id]: event };
}

export interface CardStats {
  flashcardId: string; latest: RatingId; latestScore: number; weighted: number; attempts: number; confidentRun: number;
  lastReviewed: string; trend: 'up' | 'down' | 'steady' | 'first'; priority: 'high' | 'medium' | 'low';
  history: { at: string; rating: RatingId }[];
}
const rated = (e: RecallEvent): e is RecallEvent & { rating: RatingId; score: number } => e.rating !== null;

export function cardStats(events: RecallEvent[]): Map<string, CardStats> {
  const byCard = new Map<string, (RecallEvent & { rating: RatingId; score: number })[]>();
  for (const e of events.filter(rated)) byCard.set(e.flashcardId, [...(byCard.get(e.flashcardId) ?? []), e]);
  return new Map([...byCard].map(([id, list]) => {
    list.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    const last = list[list.length - 1], prev = list[list.length - 2];
    let run = 0;
    for (let i = list.length - 1; i >= 0 && list[i].rating === 'CONFIDENT_RECALL'; i--) run++;
    return [id, {
      flashcardId: id, latest: last.rating, latestScore: last.score, attempts: list.length, confidentRun: run,
      weighted: list.slice(1).reduce((w, e) => POLICY.recencyAlpha * e.score + (1 - POLICY.recencyAlpha) * w, list[0].score),
      lastReviewed: last.reviewedAt, trend: !prev ? 'first' : last.score > prev.score ? 'up' : last.score < prev.score ? 'down' : 'steady',
      priority: ratingOf(last.rating).priority, history: list.map(e => ({ at: e.reviewedAt, rating: e.rating })),
    } satisfies CardStats];
  }));
}

export interface Strength {
  reviewed: number; confident: number; partial: number; none: number;
  /** Mean of the latest score of each reviewed card, 0–100. Null when nothing has been rated. */
  percent: number | null; weightedPercent: number | null;
  /** Cards reviewed out of cards that exist, so a high score on two cards is seen for what it is. */
  available: number; coverage: number;
}
const round1 = (x: number) => Math.round(x * 10) / 10;

/** Each card counts once however many competencies or topics list it, so totals are never inflated. */
export function strength(stats: Map<string, CardStats>, cardIds: Iterable<string>): Strength {
  const ids = [...new Set(cardIds)], seen = ids.map(id => stats.get(id)).filter(Boolean) as CardStats[];
  const count = (r: RatingId) => seen.filter(s => s.latest === r).length;
  const mean = (f: (s: CardStats) => number) => (seen.length ? round1((seen.reduce((t, s) => t + f(s), 0) / seen.length) * 100) : null);
  return {
    reviewed: seen.length, confident: count('CONFIDENT_RECALL'), partial: count('PARTIAL_RECALL'), none: count('NO_RECALL'),
    percent: mean(s => s.latestScore), weightedPercent: mean(s => s.weighted), available: ids.length, coverage: ids.length ? seen.length / ids.length : 0,
  };
}

/** Recall strength at the end of each week, over the cards rated by then. Weeks start on Monday. */
export function weeklyTrend(events: RecallEvent[], cardIds: Set<string>, weeks = 8): { week: string; percent: number; cards: number }[] {
  const list = events.filter(rated).filter(e => cardIds.has(e.flashcardId)).sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt));
  const monday = (iso: string) => { const d = new Date(iso.slice(0, 10) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
  const latest = new Map<string, number>(), out = new Map<string, { percent: number; cards: number }>();
  for (const e of list) {
    latest.set(e.flashcardId, e.score);
    out.set(monday(e.reviewedAt), { percent: round1(([...latest.values()].reduce((a, b) => a + b, 0) / latest.size) * 100), cards: latest.size });
  }
  return [...out].slice(-weeks).map(([week, v]) => ({ week, ...v }));
}

export type Scheduler = (state: Partial<ScheduleState>, rating: string, day: string) => ScheduleState;

/**
 * When a rated card that is not in the review deck should come back, by replaying its ratings
 * through the same scheduler the deck uses.
 */
export function replaySchedule(events: RecallEvent[], schedule: Scheduler, dayOf: (iso: string) => string): Map<string, ScheduleState> {
  const out = new Map<string, ScheduleState>();
  for (const e of events.filter(rated).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)))
    out.set(e.flashcardId, schedule(out.get(e.flashcardId) ?? {}, ratingOf(e.rating).schedule, dayOf(e.reviewedAt)));
  return out;
}

export interface Objective { state: 'not_enough_evidence' | 'early' | 'estimated'; accuracy: number | null }
export interface Intervention { action: 'remediate' | 'reinforce' | 'apply' | 'maintain' | 'practise' | 'review'; priority: 1 | 2 | 3 | 4; advice: string }

/**
 * What to do next for one microtopic. Objective accuracy and self-rated recall are compared, never added.
 * Without enough answered questions no level of mastery is assumed.
 */
export function intervene(objective: Objective, recall: Pick<Strength, 'percent' | 'reviewed' | 'available'>, confidentRun = 0): Intervention | null {
  const known = objective.state !== 'not_enough_evidence' && objective.accuracy !== null;
  const enoughRecall = recall.percent !== null && recall.reviewed >= Math.min(POLICY.minCardsForRecall, recall.available);
  const highRecall = enoughRecall && recall.percent! / 100 >= POLICY.recallHigh;
  if (!known) {
    if (!enoughRecall) return null;
    if (!highRecall) return { action: 'review', priority: 2, advice: 'Revisit these cards. Too few questions answered to judge the topic.' };
    return { action: 'practise', priority: confidentRun >= POLICY.confidentRunBeforeCheck ? 2 : 3, advice: 'Answer questions on this to check it. Too few answered so far.' };
  }
  const highObjective = objective.accuracy! >= POLICY.objectiveHigh;
  if (!enoughRecall) return highObjective ? null : { action: 'remediate', priority: 2, advice: 'Read the recall note and review its cards.' };
  if (!highObjective && !highRecall) return { action: 'remediate', priority: 1, advice: 'Go back to the idea: read the note, then the concept cards, then easy questions.' };
  if (highObjective && !highRecall) return { action: 'reinforce', priority: 2, advice: 'You answer well but recall is slipping: review the cards.' };
  if (!highObjective) return { action: 'apply', priority: 2, advice: 'You remember the facts but miss questions: practise applying them.' };
  return { action: 'maintain', priority: 4, advice: 'Holding well. Check again later.' };
}
