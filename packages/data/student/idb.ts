import { STORES, type Db, type Row } from './db';

const done = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export async function openIdb(name = 'sukapha_student_v1'): Promise<Db> {
  const request = indexedDB.open(name, 1);
  request.onupgradeneeded = () => { for (const s of STORES) request.result.createObjectStore(s, { keyPath: 'id' }); };
  const db = await done(request);
  return {
    get: (store, id) => done<Row | undefined>(db.transaction(store).objectStore(store).get(id)),
    all: store => done<Row[]>(db.transaction(store).objectStore(store).getAll()),
    write: ops => new Promise<void>((ok, no) => {
      if (!ops.length) return ok();
      const tx = db.transaction([...new Set(ops.map(o => o.store))], 'readwrite');
      tx.oncomplete = () => ok();
      tx.onabort = tx.onerror = () => no(tx.error ?? new Error('The database did not accept the change'));
      try { for (const o of ops) { const s = tx.objectStore(o.store); if ('put' in o) s.put(o.put); else s.delete(o.remove); } }
      catch (e) { tx.abort(); no(e); }
    }),
  };
}
