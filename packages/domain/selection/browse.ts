/** The Question bank's filters: what they match, and how they are written in the page address. */
import type { SourcePolicy } from '../../contracts/src';
import { select, type Item } from '.';

export const filterKeys = ['policy', 'exam', 'year', 'subject', 'topic', 'key', 'origin', 'history', 'collection', 'q'] as const;
export type FilterKey = (typeof filterKeys)[number];
export type Filters = Record<FilterKey, string>;

export const readFilters = (query: string): Filters => {
  const p = new URLSearchParams(query);
  return Object.fromEntries(filterKeys.map(k => [k, p.get(k) ?? (k === 'policy' ? 'all-sources' : '')])) as Filters;
};
export const writeFilters = (f: Filters) => {
  const p = new URLSearchParams();
  for (const k of filterKeys) if (f[k] && !(k === 'policy' && f[k] === 'all-sources')) p.set(k, f[k]);
  return p.toString();
};

export interface Student { lastAttempted: Record<string, { correct?: boolean }>; collections: Record<string, Record<string, boolean>> }

const tests: Record<Exclude<FilterKey, 'policy' | 'q'>, (q: Item, v: string, s: Student) => boolean> = {
  exam: (q, v) => q.group === v,
  year: (q, v) => String(q.year) === v,
  subject: (q, v) => q.subjectId === v,
  topic: (q, v) => q.topic === v,
  key: (q, v) => q.verification === v,
  origin: (q, v) => q.origin === v,
  history: (q, v, s) => { const last = s.lastAttempted[q.id]; return v === 'new' ? !last : v === 'right' ? !!last?.correct : !!last && !last.correct; },
  collection: (q, v, s) => !!s.collections[q.id]?.[v],
};

/** Every filter except the search box, which needs the question text. `skip` leaves one out, for counting its choices. */
export function browse(items: Item[], policies: SourcePolicy[], f: Filters, student: Student, skip?: FilterKey): Item[] {
  const policy = policies.find(p => p.id === f.policy);
  if (!policy && skip !== 'policy') return [];
  let found = skip === 'policy' ? items : select(policy!, items);
  for (const [k, test] of Object.entries(tests)) if (k !== skip && f[k as FilterKey]) found = found.filter(q => test(q, f[k as FilterKey], student));
  return found;
}
export function counts(found: Item[], of: (q: Item) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const q of found) { const k = of(q); out[k] = (out[k] ?? 0) + 1; }
  return out;
}
