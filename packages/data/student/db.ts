export const STORES = ['events', 'attempts', 'notes', 'collections', 'cardReviews', 'history', 'legacy', 'meta'] as const;
export type StoreName = (typeof STORES)[number];
export interface Row { id: string; [k: string]: unknown }
export type Op = { store: StoreName; put: Row } | { store: StoreName; remove: string };

/** `write` is all or nothing: if it fails, none of the operations happened. */
export interface Db {
  get(store: StoreName, id: string): Promise<Row | undefined>;
  all(store: StoreName): Promise<Row[]>;
  write(ops: Op[]): Promise<void>;
}

/** Used by tests, and by the app when the browser refuses to open a database. */
export function memoryDb(failAfter = Infinity): Db {
  let data = new Map<StoreName, Map<string, Row>>(STORES.map(s => [s, new Map()]));
  let writes = 0;
  return {
    async get(store, id) { return data.get(store)!.get(id); },
    async all(store) { return [...data.get(store)!.values()]; },
    async write(ops) {
      const next = new Map([...data].map(([k, v]) => [k, new Map(v)]));
      for (const op of ops) {
        if (++writes > failAfter) throw new Error('Storage is full');
        if ('put' in op) next.get(op.store)!.set(op.put.id, structuredClone(op.put)); else next.get(op.store)!.delete(op.remove);
      }
      data = next;
    },
  };
}
