/**
 * Recall events, bookmarks and the open study session, saved through the same adapter as all other
 * progress, so backup and restore include them. Unreadable text is never overwritten.
 */
import { readKey, type KeyValue } from './legacy-keys';
import type { Events, RecallEvent } from '../../domain/recall/core';

export const RECALL_KEYS = { events: 'sukapha_recall_events_v1', bookmarks: 'sukapha_flashcard_bookmarks_v1', session: 'sukapha_flashcard_session_v1' } as const;

export function readEvents(store: KeyValue): Events {
  return readKey<{ version: 1; events: Events }>(store, RECALL_KEYS.events, { version: 1, events: {} }).events ?? {};
}
export const listEvents = (store: KeyValue): RecallEvent[] => Object.values(readEvents(store));
export function writeEvents(store: KeyValue, events: Events) { store.setItem(RECALL_KEYS.events, JSON.stringify({ version: 1, events })); }

export type Bookmarks = Record<string, { at: string; questionId?: string }>;
export function readBookmarks(store: KeyValue): Bookmarks {
  return readKey<{ version: 1; cards: Bookmarks }>(store, RECALL_KEYS.bookmarks, { version: 1, cards: {} }).cards ?? {};
}
export function toggleBookmark(store: KeyValue, cardId: string, questionId: string | undefined, at: string): Bookmarks {
  const cards = { ...readBookmarks(store) };
  if (cards[cardId]) delete cards[cardId]; else cards[cardId] = { at, ...(questionId ? { questionId } : {}) };
  store.setItem(RECALL_KEYS.bookmarks, JSON.stringify({ version: 1, cards }));
  return cards;
}
