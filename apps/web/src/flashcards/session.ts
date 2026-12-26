/** One study run: a fixed list of cards, a place in it, and side trips that do not move that place. */
import { shared } from '../solver/bank';
import { RECALL_KEYS } from '../../../../packages/data/student/recall-store';
import type { Attempt, ReviewSource } from '../../../../packages/domain/recall/core';
import { POLICY, type RatingId } from '../../../../packages/domain/recall/config';

export interface Session {
  version: 1; id: string; title: string; source: ReviewSource; cards: string[]; index: number;
  /** Cards opened from the related list, newest last. Empty means the student is on the playlist. */
  explore: string[];
  flipped: boolean; lang: 'en' | 'as';
  /** Card IDs added again at the end because they were not recalled. */
  requeued: string[];
}
export function newSession(title: string, source: ReviewSource, cards: string[], start = 0): Session {
  return { version: 1, id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, title, source, cards: [...new Set(cards)], index: start, explore: [], flipped: false, lang: savedSession()?.lang ?? 'en', requeued: [] };
}
export function savedSession(): Session | null {
  try {
    const raw = shared.SukaphaStore.getItem(RECALL_KEYS.session), s = raw ? JSON.parse(raw) as Session : null;
    return s?.version === 1 && Array.isArray(s.cards) && s.cards.length ? s : null;
  } catch { return null; }
}
export const saveSession = (s: Session) => shared.SukaphaStore.setItem(RECALL_KEYS.session, JSON.stringify(s));
export const currentCard = (s: Session) => s.explore[s.explore.length - 1] ?? s.cards[s.index];
/** The same place in the playlist is the same attempt, however often it is revisited. */
export const attemptOf = (s: Session): Attempt => (s.explore.length
  ? { sessionId: s.id, attemptId: `${s.id}:x`, source: 'related' }
  : { sessionId: s.id, attemptId: `${s.id}:${s.index}`, source: s.source });

export function move(s: Session, by: 1 | -1): Session {
  const index = Math.min(s.cards.length - 1, Math.max(0, s.index + by));
  return index === s.index && !s.explore.length ? s : { ...s, index, explore: [], flipped: false };
}
export const openRelated = (s: Session, id: string): Session => (id === currentCard(s) ? s : { ...s, explore: [...s.explore, id], flipped: false });
export const goBack = (s: Session): Session => ({ ...s, explore: s.explore.slice(0, -1), flipped: false });

/** A card not recalled returns once at the end; correcting the rating takes that extra copy away again. */
export function requeue(s: Session, id: string, rating: RatingId): Session {
  if (!POLICY.requeueNoRecall || s.explore.length) return s;
  const has = s.requeued.includes(id), copy = s.cards.lastIndexOf(id);
  if (rating === 'NO_RECALL' && !has && copy === s.index && s.cards.indexOf(id) === s.index && s.cards.length > 1 && s.index < s.cards.length - 1)
    return { ...s, cards: [...s.cards, id], requeued: [...s.requeued, id] };
  if (rating !== 'NO_RECALL' && has && copy > s.index) return { ...s, cards: s.cards.filter((_, i) => i !== copy), requeued: s.requeued.filter(x => x !== id) };
  return s;
}
