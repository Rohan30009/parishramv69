/** Assamese through the model the old pages already use. It runs on the student's device; English stays authoritative. */
import { useEffect, useState } from 'react';

interface Reply { id: number; type: 'progress' | 'result' | 'error'; message?: string; parts?: string[]; fallback?: number }
export interface Translated { parts: string[]; fallback: number }
const cache = new Map<string, Translated>(), pending = new Map<string, Promise<Translated>>();
const jobs = new Map<number, { resolve(t: Translated): void; reject(e: Error): void; progress(m: string): void }>();
let worker: Worker | null = null, sequence = 0;
const listeners = new Map<string, Set<(m: string) => void>>();

function engine() {
  if (worker) return worker;
  worker = new Worker('../js/translation-worker.js', { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    const job = jobs.get(data.id);
    if (!job) return;
    if (data.type === 'progress') return job.progress(data.message ?? '');
    jobs.delete(data.id);
    if (data.type === 'result') job.resolve({ parts: data.parts!, fallback: data.fallback ?? 0 }); else job.reject(new Error(data.message));
  };
  worker.onerror = () => { jobs.forEach(j => j.reject(new Error('worker'))); jobs.clear(); worker?.terminate(); worker = null; };
  return worker;
}
function translate(key: string, parts: string[]) {
  let p = pending.get(key);
  if (!p) {
    const id = ++sequence;
    p = new Promise<Translated>((resolve, reject) => {
      jobs.set(id, { resolve, reject, progress: m => listeners.get(key)?.forEach(f => f(m)) });
      engine().postMessage({ type: 'translate', id, parts });
    }).then(t => { cache.set(key, t); if (cache.size > 200) cache.delete(cache.keys().next().value!); return t; }).finally(() => pending.delete(key));
    pending.set(key, p);
  }
  return p;
}
export interface Translation { text: string[] | null; status: string; failed: boolean; fallback: number; retry(): void }
/** `parts` are the pieces of one card face. Until they are ready, `text` is null and English stays on screen. */
export function useAssamese(on: boolean, parts: string[]): Translation {
  const key = JSON.stringify(parts);
  const [state, setState] = useState<{ key: string; done?: Translated; status: string; failed: boolean }>({ key: '', status: '', failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!on || !parts.length) return;
    const ready = cache.get(key);
    if (ready) { setState({ key, done: ready, status: '', failed: false }); return; }
    let live = true;
    const progress = (m: string) => live && setState({ key, status: m, failed: false });
    const set = listeners.get(key) ?? new Set();
    set.add(progress); listeners.set(key, set);
    progress('Preparing the translator. The first use downloads it.');
    translate(key, parts).then(done => live && setState({ key, done, status: '', failed: false }),
      () => live && setState({ key, status: 'Assamese is not available right now. English is shown.', failed: true }));
    return () => { live = false; set.delete(progress); };
  }, [on, key, attempt]);
  const mine = on && state.key === key;
  const done = on ? cache.get(key) ?? (mine ? state.done : undefined) : undefined;
  return { text: done?.parts ?? null, status: mine && !done ? state.status : '', failed: mine && !done && state.failed, fallback: done?.fallback ?? 0, retry: () => setAttempt(a => a + 1) };
}
