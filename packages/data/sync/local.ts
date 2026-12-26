/**
 * Turns what the browser holds into sync records, and puts records from the account back.
 *
 * Two sorts of record. Events (answers, session events, card reviews, finished tests) are only ever added,
 * so they cannot conflict. Items that are edited in place (notes, collections, schedules, module progress)
 * are sent as dated versions: the latest edit wins and every earlier version stays in the account.
 */
import { readKey, type KeyValue, KEYS } from '../student/legacy-keys';
import { EXAM_KEYS } from '../student/exam-store';
import { RECALL_KEYS } from '../student/recall-store';

export interface Rec { kind: string; id: string; body: Record<string, any> }
/** `h`: what this browser last held. `id`: the version it came from. */
export interface Seen { h: string; at: string; id: string }
export interface Scan { out: Rec[]; unreadable: string[] }

const EPOCH = '1970-01-01T00:00:00.000Z';
const TRACKER = KEYS.tracker, HISTORIES = [KEYS.testHistory, 'apsc_mock_history_v1', 'apsc_daily_quiz_history_v1'];
/** Objects synced entry by entry: [storage key, property holding the entries or null for the object itself]. */
const MAPS: [string, string | null][] = [
  ['sukapha_flashcards_v1', 'cards'], [RECALL_KEYS.bookmarks, 'cards'], [TRACKER, 'revisionHistory'],
  [KEYS.practice, null], ['apsc_mains_master_tracker_v1', null], ['apsc_study_material_ah_v1', null],
];
const DIAGNOSTIC = /^sukapha_diag_/;

export function hash(value: unknown): string {
  const s = stable(value);
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619); b = Math.imul(b ^ s.charCodeAt(i), 2246822519); }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}
function stable(v: any): string {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  return JSON.stringify(v) ?? 'null';
}
const iso = (v: unknown): string | null => {
  const t = typeof v === 'string' || typeof v === 'number' ? new Date(v).getTime() : NaN;
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};
const safeName = (k: string) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
const entries = (o: unknown): [string, any][] => (o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o).filter(([k]) => safeName(k)) : []);
/** Long names are shortened so that an ID never exceeds what the database accepts. */
const short = (s: string) => (s.length > 200 ? s.slice(0, 150) + '~' + hash(s) : s);

export const itemKey = (r: Rec): string | null =>
  r.kind === 'note' ? `note:${r.body.note_key}` : r.kind === 'collection_change' ? `col:${r.body.name}:${r.body.question_id}`
    : r.kind === 'state' ? `state:${r.body.store}:${r.body.item}` : r.kind === 'card_review' ? `review:${r.body.id}` : null;
const version = (key: string, at: string, h: string) => `${short(key)}#${at}#${h}`;

export const storageKeys = (subjectKeys: string[], present: string[]) => [...new Set([
  TRACKER, ...HISTORIES, EXAM_KEYS.attempts, RECALL_KEYS.events, ...MAPS.map(m => m[0]), ...subjectKeys, ...present.filter(k => DIAGNOSTIC.test(k)),
])];
const mapsFor = (subjectKeys: string[], present: string[]): [string, string | null][] =>
  [...MAPS, ...[...subjectKeys, ...present.filter(k => DIAGNOSTIC.test(k))].map(k => [k, null] as [string, null])];

/**
 * Everything not yet recorded in `seen`, which is updated. `first` is the first look at a browser: items with
 * no edit time of their own then lose to any dated version already in the account.
 */
export function scan(store: KeyValue, seen: Record<string, Seen>, subjectKeys: string[], present: string[], now: string, first: boolean, events: Record<string, any>[]): Scan {
  const out: Rec[] = [], unreadable: string[] = [];
  const read = (key: string): any => {
    try { return readKey<any>(store, key, null); } catch { unreadable.push(key); return undefined; }
  };
  const once = (kind: string, id: string, body: Record<string, any>) => {
    const k = `${kind}:${id}`;
    if (seen[k]) return;
    seen[k] = { h: '', at: '', id };
    out.push({ kind, id, body });
  };
  const item = (kind: string, key: string, value: unknown, ownTime: unknown, body: (at: string) => Record<string, any>) => {
    const h = hash(value), had = seen[key];
    if (had && had.h === h) return;
    let at = iso(ownTime) ?? (first ? EPOCH : now);
    // An edit made here is later than the version it replaces, even if this clock is behind.
    if (had && at <= had.at) at = new Date(Date.parse(had.at) + 1).toISOString();
    const id = version(key, at, h);
    seen[key] = { h, at, id };
    out.push({ kind, id, body: body(at) });
  };
  const present_: Set<string> = new Set();

  for (const e of events) once('event', String(e.id), { ...e, session_id: e.sessionId, question_id: e.questionId ?? null, at: iso(e.at) });

  const tracker = read(TRACKER);
  if (tracker) {
    for (const [qid, list] of entries(tracker.attemptHistory)) if (Array.isArray(list)) for (const a of list)
      once('answer', short(`${qid}@${a?.ts ?? ''}@${a?.picked ?? ''}`), { question_id: qid, picked: a?.picked ?? null, correct: typeof a?.correct === 'boolean' ? a.correct : null, source: String(a?.source ?? 'prelims'), at: iso(a?.ts), ts: a?.ts });
    for (const [qid, n] of entries(tracker.questionNotes)) {
      const text = typeof n === 'string' ? n : String(n?.text ?? '');
      present_.add(`note:${qid}`);
      item('note', `note:${qid}`, text, n?.updatedAt, at => ({ note_key: qid, text, edited_at: at }));
    }
    if (tracker.quickNotes || seen['note:quick']) {
      present_.add('note:quick');
      const text = String(tracker.quickNotes ?? '');
      item('note', 'note:quick', text, tracker.quickNotesUpdatedAt, at => ({ note_key: 'quick', text, edited_at: at }));
    }
    for (const [qid, c] of entries(tracker.collections)) for (const [name, on] of entries(c)) {
      const key = `col:${name}:${qid}`;
      present_.add(key);
      item('collection_change', key, !!on, null, at => ({ question_id: qid, name, on: !!on, at }));
    }
  }

  for (const [storeKey, property] of mapsFor(subjectKeys, present)) {
    const all = read(storeKey);
    if (all === undefined) continue;
    for (const [name, value] of entries(property ? all?.[property] : all)) {
      const key = `state:${storeKey}:${property ? property + '/' : ''}${name}`;
      present_.add(key);
      const itemName = (property ? property + '/' : '') + name;
      item('state', key, value, value?.updatedAt ?? value?.lastUpdated ?? value?.at, at => ({ store: storeKey, item: itemName, edited_at: at, value }));
    }
  }
  // Removed bookmarks and entries are versions too, or the next pull would bring them back.
  for (const key of Object.keys(seen)) {
    if (!key.startsWith('state:') || present_.has(key)) continue;
    const storeKey = key.slice(6, key.indexOf(':', 6)), itemName = key.slice(key.indexOf(':', 6) + 1);
    if (unreadable.includes(storeKey)) continue;
    item('state', key, null, null, at => ({ store: storeKey, item: itemName, edited_at: at, value: null }));
  }

  for (const storeKey of HISTORIES) {
    const list = read(storeKey);
    if (Array.isArray(list)) for (const record of list) once('test_result', short(`${storeKey}:${hash(record)}`), { store: storeKey, record, iso: iso(record?.iso ?? record?.date ?? record?.ts) });
  }
  const exams = read(EXAM_KEYS.attempts);
  if (Array.isArray(exams)) for (const a of exams) once('exam_attempt', short(String(a.id)), a);
  const recall = read(RECALL_KEYS.events);
  for (const [, e] of entries(recall?.events))
    item('card_review', `review:${e.id}`, e, e.updatedAt, () => e);
  return { out, unreadable };
}

/**
 * Puts account records into the browser. Applying the same record again changes nothing.
 * Returns earlier values of notes that a newer version replaced.
 */
export function apply(store: KeyValue, seen: Record<string, Seen>, records: Rec[], subjectKeys: string[]): { key: string; text: string; at: string }[] {
  const cache = new Map<string, any>(), dirty = new Set<string>(), replaced: { key: string; text: string; at: string }[] = [];
  const open = (key: string, empty: any) => {
    if (!cache.has(key)) cache.set(key, readKey<any>(store, key, empty));
    return cache.get(key);
  };
  const tracker = () => {
    const t = open(TRACKER, { version: 1, migratedPreQuiz: false, collections: {}, attemptHistory: {}, lastAttempted: {}, revisionHistory: {}, questionNotes: {}, quickNotes: '', quickNotesUpdatedAt: null });
    t.attemptHistory ??= {}; t.lastAttempted ??= {}; t.collections ??= {}; t.questionNotes ??= {};
    return t;
  };
  const allowed = (storeKey: string) => storeKey === TRACKER || MAPS.some(m => m[0] === storeKey) || subjectKeys.includes(storeKey) || DIAGNOSTIC.test(storeKey);
  /** True if this version is newer than what the browser holds; records that it now holds it. */
  const newer = (r: Rec, at: string, value: unknown) => {
    const key = itemKey(r)!, had = seen[key];
    if (had && (at < had.at || (at === had.at && r.id <= had.id))) return false;
    seen[key] = { h: hash(value), at, id: r.id };
    return true;
  };

  for (const r of records) {
    const b = r.body;
    if (r.kind === 'event') { seen[`event:${r.id}`] = { h: '', at: '', id: r.id }; continue; } // the database holds these
    if (r.kind === 'answer') {
      seen[`answer:${r.id}`] = { h: '', at: '', id: r.id };
      if (!safeName(b.question_id)) continue;
      const t = tracker(), list: any[] = (t.attemptHistory[b.question_id] ??= []);
      const entry = { ...(b.ts != null ? { ts: b.ts } : {}), picked: b.picked, correct: b.correct, source: b.source };
      if (list.some(a => short(`${b.question_id}@${a?.ts ?? ''}@${a?.picked ?? ''}`) === r.id)) continue;
      list.push(entry);
      list.sort((x, y) => String(x.ts ?? '').localeCompare(String(y.ts ?? '')));
      t.lastAttempted[b.question_id] = list[list.length - 1];
      dirty.add(TRACKER);
    } else if (r.kind === 'note') {
      if (!safeName(b.note_key)) continue;
      const t = tracker(), quick = b.note_key === 'quick', old = quick ? t.quickNotes : t.questionNotes[b.note_key];
      const oldText = typeof old === 'string' ? old : old?.text ?? '', oldAt = seen[itemKey(r)!]?.at ?? EPOCH;
      if (!newer(r, b.edited_at, b.text)) continue;
      if (oldText && oldText !== b.text) replaced.push({ key: b.note_key, text: oldText, at: oldAt });
      if (quick) { t.quickNotes = b.text; t.quickNotesUpdatedAt = b.edited_at; }
      else t.questionNotes[b.note_key] = { ...(typeof old === 'object' ? old : {}), text: b.text, updatedAt: b.edited_at };
      dirty.add(TRACKER);
    } else if (r.kind === 'collection_change') {
      if (!safeName(b.question_id) || !safeName(b.name) || !newer(r, b.at, !!b.on)) continue;
      const t = tracker();
      (t.collections[b.question_id] ??= { revise: false, critical: false, wrong: false })[b.name] = !!b.on;
      dirty.add(TRACKER);
    } else if (r.kind === 'state') {
      const slash = b.item.indexOf('/'), mapped = MAPS.some(m => m[0] === b.store && m[1] && b.item.startsWith(m[1] + '/'));
      const property = mapped ? b.item.slice(0, slash) : null, name = mapped ? b.item.slice(slash + 1) : b.item;
      if (!allowed(b.store) || !safeName(name) || !newer(r, b.edited_at, b.value)) continue;
      const all = open(b.store, b.store === 'sukapha_flashcards_v1' || b.store === RECALL_KEYS.bookmarks ? { version: 1 } : {});
      const target = property ? (all[property] ??= {}) : all;
      if (b.value === null) delete target[name]; else target[name] = b.value;
      dirty.add(b.store);
    } else if (r.kind === 'test_result') {
      seen[`test_result:${r.id}`] = { h: '', at: '', id: r.id };
      if (!HISTORIES.includes(b.store)) continue;
      const list = open(b.store, []);
      if (!Array.isArray(list) || list.some(x => short(`${b.store}:${hash(x)}`) === r.id)) continue;
      const when = (x: any) => iso(x?.iso ?? x?.date ?? x?.ts) ?? '';
      const at = list.findIndex(x => when(x) < when(b.record));
      list.splice(at < 0 ? list.length : at, 0, b.record);
      dirty.add(b.store);
    } else if (r.kind === 'exam_attempt') {
      seen[`exam_attempt:${r.id}`] = { h: '', at: '', id: r.id };
      const list = open(EXAM_KEYS.attempts, []);
      if (list.some((a: any) => a.id === b.id)) continue;
      list.push(b);
      list.sort((x: any, y: any) => y.submittedAt - x.submittedAt);
      dirty.add(EXAM_KEYS.attempts);
    } else if (r.kind === 'card_review') {
      if (!safeName(b.id) || !newer(r, iso(b.updatedAt) ?? EPOCH, b)) continue;
      const all = open(RECALL_KEYS.events, { version: 1, events: {} });
      (all.events ??= {})[b.id] = b;
      dirty.add(RECALL_KEYS.events);
    }
  }
  for (const key of dirty) store.setItem(key, JSON.stringify(cache.get(key)));
  return replaced;
}
