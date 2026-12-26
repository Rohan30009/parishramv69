/** Connects the account server and the sync engine to this browser. */
import { account, enabled, type AccountConfig } from '../../../../packages/data/remote/supabase';
import { readState, sync, type Env } from '../../../../packages/data/sync/engine';
import { openIdb } from '../../../../packages/data/student/idb';
import type { Db } from '../../../../packages/data/student/db';

interface OldStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void; exportSnapshot(): Record<string, string> }
const shared = window as unknown as { SukaphaStore: OldStore; SukaphaSubjects: { list: { storageKey: string }[] } };

let config: Promise<AccountConfig | null> | null = null;
export const loadConfig = () => config ??= fetch('../content/account/config.json')
  .then(r => (r.ok ? r.json() : null)).then(c => (enabled(c) ? c : null)).catch(() => null);

let database: Promise<Db> | null = null;
/** No fallback to memory: sync must not forget what it has sent. */
const db = () => database ??= openIdb().catch(e => { database = null; throw e; });

export async function env(): Promise<Env> {
  return {
    db: await db(), store: shared.SukaphaStore,
    subjectKeys: shared.SukaphaSubjects.list.map(s => s.storageKey),
    presentKeys: () => Object.keys(shared.SukaphaStore.exportSnapshot()),
  };
}
export const client = (c: AccountConfig) => account(c, shared.SukaphaStore);

/** One sync at a time, across tabs where the browser can do that. */
let running: Promise<unknown> = Promise.resolve();
export function alone<T>(job: () => Promise<T>): Promise<T> {
  const locked = () => (navigator.locks ? navigator.locks.request('sukapha-sync', job) as Promise<T> : job());
  const next = running.then(locked, locked);
  running = next.catch(() => undefined);
  return next;
}

export const syncNow = (c: AccountConfig) => alone(async () => {
  const e = await env(), a = client(c), who = a.current(), state = await readState(e.db);
  if (!who || !state || state.user !== who.userId) return null;
  return sync(e, a.transport);
});

/** Syncs on opening, when the connection returns, when the tab is shown or hidden, and once a minute. */
export function keepInSync(c: AccountConfig) {
  const go = () => { void syncNow(c).catch(e => console.warn('Sync will be tried again', e)); };
  go();
  const timer = setInterval(go, 60_000);
  window.addEventListener('online', go);
  document.addEventListener('visibilitychange', go);
  return () => { clearInterval(timer); window.removeEventListener('online', go); document.removeEventListener('visibilitychange', go); };
}
