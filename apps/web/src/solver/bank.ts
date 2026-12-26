/** The one place the new screens touch the old scripts and the content files. */
import type { KeyOf } from '../../../../packages/domain/assessment/session';
import { verificationOf } from '../../../../packages/domain/questions/legacy';
import type { Topic } from '../../../../packages/domain/assessment/history';
import type { Item } from '../../../../packages/domain/selection';
import type { Blueprint, SourcePaper, SourcePolicy } from '../../../../packages/contracts/src';

import { shared, type Q } from './store';
import { loadContent, loadKeys, loadPacks, packItems, toRecord } from '../exam/packs';
import { readAttempts } from '../../../../packages/data/student/exam-store';
import type { Pack } from '../../../../packages/domain/exam/types';

export { shared, type Q };

export interface Bank {
  /** One light record per question, for counting and choosing. */
  items: Item[]; itemById: Map<string, Item>;
  /** Full records, for the subjects loaded so far. See need(). */
  byId: Map<string, Q>;
  topics: Topic[]; papers: Q[]; paperDetails: Map<string, SourcePaper>;
  policies: SourcePolicy[]; blueprints: (Blueprint & { marking: string })[];
  /** Exams added by content packs. */
  packs: Pack[];
}
export const json = (path: string) => shared.SukaphaStore.fetchJSON(`../${path}?v=${shared.SukaphaDataLoader.DATA_VERSION}`);

let pending: Promise<Bank> | null = null;
/** Forget the index, so that it is read again with a newly taken exam in it. */
export const reloadBank = () => { pending = null; };
export function loadBank(): Promise<Bank> {
  pending ??= Promise.all([
    json('content/app/bank-index.json'), json('data/taxonomy/prelims.json'), json('data/papers/index.json'),
    json('content/papers/papers.json'), json('content/policies/policies.json'), json('content/blueprints/blueprints.json'),
    loadExtra(),
  ])
    .then(([items, taxonomy, index, details, policies, blueprints, extra]) => ({
      // A pack's questions can always be looked up by ID (revision, performance). Only a pack that asks
      // for it joins the Question bank and the mock pools.
      items: [...(items as Item[]), ...extra.inBank], itemById: new Map([...(items as Item[]), ...extra.all].map(q => [q.id, q])),
      byId: new Map<string, Q>(), topics: taxonomy.PRELIMS_TOPICS, packs: extra.packs,
      papers: index.papers.filter((p: Q) => p.status === 'pilot' || p.status === 'ready'),
      paperDetails: new Map((details as SourcePaper[]).map(p => [p.id, p])), policies, blueprints,
    }))
    .catch(e => { pending = null; throw e; });
  return pending;
}
/** A pack that fails to load is left out; the rest of the app carries on. */
async function loadExtra() {
  const none = { packs: [] as Pack[], all: [] as Item[], inBank: [] as Item[] };
  try {
    // A pack's question list is fetched only if it is part of the bank or the student has taken it.
    let taken: Set<string>;
    try { taken = new Set(readAttempts(shared.SukaphaStore).map(a => a.packId)); } catch { taken = new Set(); }
    const packs = await loadPacks();
    const lists = await Promise.allSettled(packs.map(p => (p.bank || taken.has(p.id) ? packItems(p.id) : Promise.resolve([]))));
    packs.forEach((p, i) => {
      const list = lists[i];
      if (list.status !== 'fulfilled') return;
      none.packs.push(p); none.all.push(...list.value);
      if (p.bank) none.inBank.push(...list.value);
    });
  } catch (e) { console.warn('Extra exams could not be loaded', e); }
  return none;
}
/** Full records of pack questions, one paper at a time. */
async function needPacks(bank: Bank, ids: string[]) {
  const wanted = new Map<string, { pack: string; paper: string }>();
  for (const id of ids) {
    const item = bank.itemById.get(id) as (Item & { pack?: string; paper?: string }) | undefined;
    if (item?.pack && item.paper && !bank.byId.has(id)) wanted.set(item.paper, { pack: item.pack, paper: item.paper });
  }
  await Promise.all([...wanted.values()].map(async w => {
    const pack = bank.packs.find(p => p.id === w.pack)!, paper = pack.papers.find(p => p.id === w.paper)!;
    const [content, keys] = await Promise.all([loadContent(w.pack, w.paper), loadKeys(w.pack, w.paper)]);
    for (const q of content.questions) bank.byId.set(q.id, toRecord(pack, paper, content, q, keys.get(q.id)));
  }));
}

const subjects = new Map<string, Promise<Q[]>>();
/** Loads the full records of these questions, one file per subject. */
export async function need(bank: Bank, ids: string[]): Promise<Q[]> {
  await needPacks(bank, ids);
  const bankOnly = ids.map(id => bank.itemById.get(id)).filter(i => i && !(i as Item & { pack?: string }).pack);
  const wanted = new Set(bankOnly.map(i => i!.subjectId));
  await Promise.all([...wanted].map(async s => {
    if (!subjects.has(s)) subjects.set(s, json(`content/app/${s}.json`).catch(e => { subjects.delete(s); throw e; }));
    for (const q of await subjects.get(s)!) bank.byId.set(q.id, q);
  }));
  return ids.map(id => bank.byId.get(id)!);
}
export async function loadPaper(bank: Bank, paperId: string) {
  const entry = bank.papers.find(p => p.paperId === paperId);
  if (!entry || !/^data\/papers\/[\w/-]+\.json$/.test(entry.path)) throw new Error('This paper is not available.');
  const paper = await json(entry.path);
  if (paper.paperId !== paperId) throw new Error('Paper identity mismatch');
  const records = (await need(bank, paper.questions.map((r: Q) => r.questionId))).filter(Boolean);
  return { paper, questions: shared.SukaphaPapers.resolve(paper, records, shared.SukaphaEligibility.eligible) };
}
export const keyOf = (questions: Q[]): KeyOf => {
  const byId = new Map(questions.map(q => [q.id, q]));
  return id => { const q = byId.get(id)!; return { correct: /^[A-E]$/.test(q.answer ?? '') ? q.answer : null, verification: verificationOf(q.answerStatus) }; };
};
