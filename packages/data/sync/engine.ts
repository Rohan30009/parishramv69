/**
 * One sync: look at the browser, send what is new, then fetch what other devices sent.
 * Safe to stop at any point and run again:
 *  - what is waiting to be sent is written down before it is sent, and crossed off only after a reply;
 *  - the account ignores a record it already has;
 *  - a fetched page is written down before it is applied, and applying it twice changes nothing.
 * The browser copy stays complete: nothing here deletes student progress.
 */
import type { Db } from '../student/db';
import { saveEvents } from '../student/records';
import type { KeyValue } from '../student/legacy-keys';
import { apply, scan, type Rec, type Seen } from './local';

export interface Transport {
  push(records: Rec[]): Promise<void>;
  pull(after: number, limit: number): Promise<{ seq: number; record: Rec }[]>;
}
export interface Replaced { key: string; text: string; at: string }
export interface SyncState {
  id: 'sync'; user: string; cursor: number; started: boolean;
  seen: Record<string, Seen>; outbox: Rec[];
  pending: { records: Rec[]; cursor: number } | null;
  replaced: Replaced[]; lastSyncedAt: string | null;
}
export interface Env { db: Db; store: KeyValue; subjectKeys: string[]; presentKeys: () => string[]; now?: () => Date }

export const newState = (user: string): SyncState => ({ id: 'sync', user, cursor: 0, started: false, seen: {}, outbox: [], pending: null, replaced: [], lastSyncedAt: null });
export const readState = async (db: Db) => (await db.get('meta', 'sync')) as unknown as SyncState | undefined;
export const writeState = (db: Db, s: SyncState) => db.write([{ store: 'meta', put: s as unknown as { id: string } }]);

const PAGE = 200;

async function finishPending(env: Env, s: SyncState) {
  if (!s.pending) return;
  const events = s.pending.records.filter(r => r.kind === 'event').map(({ body }) => { const { session_id: _s, question_id: _q, ...event } = body; return { ...event, ...(body.question_id ? { questionId: body.question_id } : {}) }; });
  if (events.length) await saveEvents(env.db, events as any);
  const replaced = apply(env.store, s.seen, s.pending.records, env.subjectKeys);
  s.replaced = [...replaced, ...s.replaced].slice(0, 100);
  s.cursor = s.pending.cursor;
  s.pending = null;
  await writeState(env.db, s);
}

/** Writes down what this browser has that the account does not. Works offline. */
export async function note(env: Env, s: SyncState) {
  await finishPending(env, s);
  const events = await env.db.all('events');
  const found = scan(env.store, s.seen, env.subjectKeys, env.presentKeys(), (env.now?.() ?? new Date()).toISOString(), !s.started, events);
  s.outbox.push(...found.out);
  s.started = true;
  await writeState(env.db, s);
  return found.unreadable;
}

export async function sync(env: Env, transport: Transport) {
  const s = await readState(env.db);
  if (!s) throw new Error('Sync is off');
  const unreadable = await note(env, s);
  let sent = 0, received = 0;
  while (s.outbox.length) {
    const batch = s.outbox.slice(0, PAGE);
    await transport.push(batch);
    s.outbox = s.outbox.slice(batch.length);
    sent += batch.length;
    await writeState(env.db, s);
  }
  for (;;) {
    const page = await transport.pull(s.cursor, PAGE);
    if (!page.length) break;
    // An edit made while we were waiting is noted first, so the older copy cannot overwrite it unrecorded.
    await note(env, s);
    s.pending = { records: page.map(p => p.record), cursor: page[page.length - 1].seq };
    await writeState(env.db, s);
    received += page.length;
    await finishPending(env, s);
    if (page.length < PAGE) break;
  }
  s.lastSyncedAt = (env.now?.() ?? new Date()).toISOString();
  await writeState(env.db, s);
  return { sent, received, waiting: s.outbox.length, unreadable };
}

/**
 * Turns sync on for an account. `uploadExisting: false` keeps what is already in this browser on this
 * browser only: it is marked as seen and never queued.
 */
export async function turnOn(env: Env, user: string, uploadExisting: boolean) {
  const old = await readState(env.db);
  if (old?.user === user) return;
  const s = newState(user);
  await note(env, s);
  if (!uploadExisting) s.outbox = [];
  await writeState(env.db, s);
}
export const turnOff = (db: Db) => db.write([{ store: 'meta', remove: 'sync' }]);
