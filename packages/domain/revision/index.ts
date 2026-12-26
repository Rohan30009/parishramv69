/** The revision queue: built only from recorded mistakes, and each entry says why it is there. */
export interface Try { ts?: string; correct?: boolean }
export interface Tracker {
  attemptHistory?: Record<string, Try[]>; lastAttempted?: Record<string, Try>;
  collections?: Record<string, { revise?: boolean; critical?: boolean; wrong?: boolean }>;
}
export interface Due { id: string; wrong: number; last: string | null; reason: string }

export function mistakeQueue(tracker: Tracker, dayText: (iso: string) => string): Due[] {
  const out: Due[] = [];
  for (const [id, tries] of Object.entries(tracker.attemptHistory ?? {})) {
    if (!Array.isArray(tries) || !tries.length) continue;
    const wrong = tries.filter(t => t.correct === false), last = tracker.lastAttempted?.[id] ?? tries[tries.length - 1];
    if (!wrong.length) continue;
    const at = wrong[wrong.length - 1].ts ?? null, flagged = !!tracker.collections?.[id]?.wrong;
    // Answered correctly since, and taken off the Wrong list: nothing left to do.
    if (last?.correct && !flagged) continue;
    out.push({ id, wrong: wrong.length, last: at, reason: `Wrong ${wrong.length === 1 ? 'once' : `${wrong.length} times`}${at ? `, last on ${dayText(at)}` : ''}${last?.correct ? '; answered correctly since' : ''}` });
  }
  // Still wrong first, then most often wrong, then most recent.
  const open = (d: Due) => (tracker.lastAttempted?.[d.id]?.correct ? 0 : 1);
  return out.sort((a, b) => open(b) - open(a) || b.wrong - a.wrong || (b.last ?? '').localeCompare(a.last ?? ''));
}
export type Collection = 'revise' | 'critical' | 'wrong';
export const inCollection = (tracker: Tracker, c: Collection) => Object.entries(tracker.collections ?? {}).filter(([, v]) => v?.[c]).map(([id]) => id);

/** Same shape and history entry the old pages write. */
export function setMembership<T extends Tracker & { revisionHistory?: Record<string, { ts: string; action: string }[]> }>(tracker: T, id: string, c: Collection, on: boolean, ts: string): T {
  const entry = { revise: false, critical: false, wrong: false, ...tracker.collections?.[id], [c]: on };
  return { ...tracker, collections: { ...tracker.collections, [id]: entry }, revisionHistory: { ...tracker.revisionHistory, [id]: [...(tracker.revisionHistory?.[id] ?? []), { ts, action: `${on ? 'added' : 'removed'}:${c}` }] } };
}
