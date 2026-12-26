/** Rating, bookmarking and the list of cards that are due. */
import { useSyncExternalStore } from 'react';
import { shared } from '../solver/bank';
import { listEvents, readBookmarks, readEvents, toggleBookmark, writeEvents, type Bookmarks } from '../../../../packages/data/student/recall-store';
import { cardStats, eventId, record, replaySchedule, type Attempt, type RecallEvent, type ScheduleState } from '../../../../packages/domain/recall/core';
import { POLICY, ratingOf, type RatingId } from '../../../../packages/domain/recall/config';
import { old, refOf, type Card, type DeckCard } from './cards';

const store = () => shared.SukaphaStore;
const listeners = new Set<() => void>();
let version = 0;
export function changed() { version++; listeners.forEach(f => f()); }
export function useStored() {
  return useSyncExternalStore(f => { listeners.add(f); window.addEventListener('storage', changed); return () => { listeners.delete(f); if (!listeners.size) window.removeEventListener('storage', changed); }; }, () => version);
}
/** Saved progress that cannot be read is left alone and treated as empty on screen. */
export const safely = <T,>(f: () => T, empty: T): T => { try { return f(); } catch (e) { console.warn(e); return empty; } };
export const events = () => safely(() => listEvents(store()), [] as RecallEvent[]);
export const bookmarks = () => safely(() => readBookmarks(store()), {} as Bookmarks);
export const deck = () => old.FlashcardScheduler.loadStore().cards;
export function bookmark(card: Card) { toggleBookmark(store(), card.card_id, card.source_question_id || undefined, new Date().toISOString()); changed(); }

const schedule = (s: Partial<ScheduleState>, rating: string, day: string) => old.FlashcardScheduler.scheduleNext({ ...s, history: [...(s.history ?? [])] }, rating, day, POLICY.intervals);
const dayOf = (iso: string) => old.FlashcardScheduler.todayISO(iso);
const SCHEDULE = ['intervalIndex', 'interval', 'reviewCount', 'lapseCount', 'learningState', 'lastReviewDate', 'nextReviewDate', 'history'] as const;
const scheduleOf = (c: DeckCard) => Object.fromEntries(SCHEDULE.map(k => [k, c[k]])) as unknown as ScheduleState;

export const ratingFor = (attemptId: string, cardId: string): RatingId | null => safely(() => readEvents(store())[eventId(attemptId, cardId)]?.rating ?? null, null);

/**
 * Saves one rating for this attempt and moves the card's review date. Pressing the same rating again does nothing;
 * a correction is worked out from where the card stood before this attempt, so it is never counted twice.
 */
export function rate(card: Card, attempt: Attempt, rating: RatingId | null): boolean {
  const all = readEvents(store()), saved = old.FlashcardScheduler.loadStore(), entry = saved.cards[card.card_id];
  const next = record(all, refOf(card), attempt, rating, new Date().toISOString(), rating && entry ? scheduleOf(entry) : undefined);
  if (next === all) return false;
  writeEvents(store(), next);
  const mine = next[eventId(attempt.attemptId, card.card_id)];
  const later = Object.values(next).some(e => e.flashcardId === card.card_id && e.rating && e.createdAt > mine.createdAt);
  if (rating && entry && mine.before && !later) {
    Object.assign(entry, schedule(mine.before, ratingOf(rating).schedule, dayOf(mine.reviewedAt)));
    old.FlashcardScheduler.saveStore(saved);
  }
  changed();
  return true;
}

export interface DueCard { id: string; next: string | null; priority: 'high' | 'medium' | 'low' | 'new' }
/** Deck cards whose date has come, plus rated cards outside the deck whose replayed date has come. Weakest first. */
export function dueCards(): DueCard[] {
  const today = old.FlashcardScheduler.todayISO(), list = events(), stats = cardStats(list), saved = deck(), out: DueCard[] = [];
  for (const c of Object.values(saved)) if (!c.suspended && (!c.nextReviewDate || c.nextReviewDate <= today)) out.push({ id: c.card_id, next: c.nextReviewDate, priority: stats.get(c.card_id)?.priority ?? 'new' });
  for (const [id, s] of replaySchedule(list, schedule, dayOf)) if (!saved[id] && s.nextReviewDate && s.nextReviewDate <= today) out.push({ id, next: s.nextReviewDate, priority: stats.get(id)!.priority });
  const order = { high: 0, medium: 1, new: 2, low: 3 };
  return out.sort((a, b) => order[a.priority] - order[b.priority] || (a.next ?? '').localeCompare(b.next ?? ''));
}
