/**
 * Copies what the old pages have saved into the database. Old keys are only read.
 * Every row has an ID worked out from its content, so running this again adds nothing twice,
 * and the whole copy is written in one step, so an interrupted run leaves nothing half done.
 */
import { problems, ImportedAttempt, CardReview } from '../../contracts/src';
import { survivingId } from '../../domain/questions/aliases';
import type { Db, Op, Row } from './db';

export interface ImportReport { attempts: number; cardReviews: number; notes: number; collections: number; history: number; unreadable: string[]; rejected: number }

const isObject = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);
const utc = (v: unknown) => { const t = typeof v === 'string' || typeof v === 'number' ? new Date(v).getTime() : NaN; return Number.isFinite(t) ? new Date(t).toISOString() : null; };
const letter = (v: unknown) => (typeof v === 'string' && /^[A-E]$/.test(v) ? (v as 'A') : null);
const addDays = (day: string, n: number) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

export async function importLegacy(db: Db, snapshot: Record<string, string>, now = new Date()): Promise<ImportReport> {
  const report: ImportReport = { attempts: 0, cardReviews: 0, notes: 0, collections: 0, history: 0, unreadable: [], rejected: 0 };
  const rows = new Map<string, Op>();
  const put = (store: Parameters<Db['all']>[0], row: Row) => rows.set(`${store}\n${row.id}`, { store, put: row });
  const read = (key: string): any => {
    if (snapshot[key] === undefined) return null;
    try { return JSON.parse(snapshot[key]); } catch { report.unreadable.push(key); return null; }
  };
  // The raw text of every key is kept too, so nothing is left behind even if it cannot be read here.
  for (const [id, value] of Object.entries(snapshot)) put('legacy', { id, value });

  const attempt = (qid: string, rowId: string, answer: unknown, correct: unknown, at: unknown, source: string) => {
    // The old migration stamped its own run time on answers that never had one.
    const when = source === 'prelims_migrated' ? null : utc(at);
    const row = { id: rowId, questionId: survivingId(qid), originalQuestionId: qid, answer: letter(answer), correct: typeof correct === 'boolean' ? correct : null, at: when, timeKnown: when !== null, source, imported: true as const };
    if (problems(ImportedAttempt, row).length) { report.rejected++; return; }
    put('attempts', row);
  };
  const tracker = read('apsc_upsc_tracker_meta_v1');
  const history: Record<string, any> = isObject(tracker?.attemptHistory) ? tracker.attemptHistory : {};
  for (const [qid, list] of Object.entries(history)) if (Array.isArray(list))
    list.forEach((a, i) => isObject(a) ? attempt(qid, `tracker:${qid}:${i}`, a.picked, a.correct, a.ts, String(a.source || 'prelims')) : report.rejected++);
  // Practice answers the tracker never saw.
  const practice = read('apsc_pre_quiz_attempts_v2');
  if (isObject(practice)) for (const [qid, p] of Object.entries(practice)) {
    if (history[qid] || !isObject(p)) continue;
    for (const w of Array.isArray(p.wrongs) ? p.wrongs : []) attempt(qid, `practice:${qid}:${w}`, w, false, null, 'practice');
    if (p.solved) attempt(qid, `practice:${qid}:solved`, p.picked, true, null, 'practice');
  }

  const merged = new Map<string, Row>();
  for (const [qid, c] of Object.entries<any>(isObject(tracker?.collections) ? tracker.collections : {})) {
    const id = survivingId(qid), old = merged.get(id);
    merged.set(id, { id, revise: !!(c?.revise || old?.revise), critical: !!(c?.critical || old?.critical), wrong: !!(c?.wrong || old?.wrong) });
  }
  const bookmarks = read('apsc_study_material_ah_v1')?.bookmarks;
  if (isObject(bookmarks)) for (const [id, on] of Object.entries(bookmarks)) if (on) merged.set(id, { ...merged.get(id), id, bookmarked: true });
  merged.forEach(r => put('collections', r));

  const notes = new Map<string, string[]>();
  for (const [qid, n] of Object.entries<any>(isObject(tracker?.questionNotes) ? tracker.questionNotes : {})) {
    const text = typeof n === 'string' ? n : n?.text;
    if (text) notes.set(survivingId(qid), [...(notes.get(survivingId(qid)) ?? []), String(text)]);
  }
  if (tracker?.quickNotes) notes.set('quick', [String(tracker.quickNotes)]);
  notes.forEach((t, id) => put('notes', { id, text: t.join('\n\n') }));

  const cards = read('sukapha_flashcards_v1')?.cards;
  if (isObject(cards)) for (const [cardId, card] of Object.entries<any>(cards)) {
    (Array.isArray(card?.history) ? card.history : []).forEach((h: any, i: number) => {
      const day = String(h?.date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isInteger(h.interval)) { report.rejected++; return; }
      const row = { id: `card:${cardId}:${day}:${i}`, cardId, userId: 'local', tenantId: null, rating: h.rating, intervalDays: h.interval, dueOn: addDays(day, h.interval), at: `${day}T00:00:00Z` };
      if (problems(CardReview, row).length) report.rejected++; else put('cardReviews', row);
    });
    if (card?.personalNote) put('notes', { id: `card:${cardId}`, text: String(card.personalNote) });
  }

  for (const key of ['apsc_mock_full_history_v1', 'apsc_mock_history_v1', 'apsc_daily_quiz_history_v1']) {
    const list = read(key);
    if (Array.isArray(list)) list.forEach((r, i) => put('history', { id: `${key}:${r?.id ?? i}`, source: key, record: r }));
    else if (isObject(list)) for (const [k, r] of Object.entries(list)) put('history', { id: `${key}:${k}`, source: key, record: r });
  }

  for (const op of rows.values()) {
    if (op.store === 'attempts') report.attempts++;
    if (op.store === 'cardReviews') report.cardReviews++;
    if (op.store === 'notes') report.notes++;
    if (op.store === 'collections') report.collections++;
    if (op.store === 'history') report.history++;
  }
  await db.write([...rows.values(), { store: 'meta', put: { id: 'import', at: now.toISOString(), timeKnown: false, report } }]);
  return report;
}
