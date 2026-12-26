import { problems, ResponseEvent, SessionEvent, type Schema } from '../../contracts/src';
import type { EngineEvent } from '../../domain/assessment/session';
import { STORES, type Db, type Op, type Row, type StoreName } from './db';

const valid = (e: EngineEvent) => !problems<unknown>(e.kind === 'started' || e.kind === 'paused' || e.kind === 'resumed' || e.kind === 'submitted' ? (SessionEvent as Schema<unknown>) : (ResponseEvent as Schema<unknown>), e).length;

/** Saving the same events twice changes nothing: they are filed by ID. */
export function saveEvents(db: Db, events: EngineEvent[]) {
  const bad = events.find(e => !valid(e));
  if (bad) return Promise.reject(new Error('Refusing to save an invalid event: ' + bad.id));
  return db.write(events.map(e => ({ store: 'events' as const, put: e as unknown as Row })));
}
export async function loadEvents(db: Db, sessionId: string): Promise<EngineEvent[]> {
  return (await db.all('events')).filter(e => e.sessionId === sessionId).sort((a, b) => a.id.localeCompare(b.id)) as unknown as EngineEvent[];
}

export interface Backup { format: 'sukapha-student'; version: 1; stores: Record<StoreName, Row[]> }
export async function backup(db: Db): Promise<Backup> {
  const stores = {} as Record<StoreName, Row[]>;
  for (const s of STORES) stores[s] = await db.all(s);
  return { format: 'sukapha-student', version: 1, stores };
}
/** Replaces the database with the backup, or changes nothing. */
export async function restore(db: Db, input: unknown) {
  const b = input as Backup;
  if (b?.format !== 'sukapha-student' || b.version !== 1 || !b.stores) throw new Error('This is not a student backup.');
  const ops: Op[] = [];
  for (const s of STORES) {
    const rows = b.stores[s];
    if (!Array.isArray(rows) || rows.some(r => typeof r?.id !== 'string')) throw new Error('The backup is damaged: ' + s);
    for (const r of await db.all(s)) ops.push({ store: s, remove: r.id });
    for (const r of rows) ops.push({ store: s, put: r });
  }
  await db.write(ops);
}
