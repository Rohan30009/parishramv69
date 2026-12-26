/**
 * Loads exam packs. Answers live in their own file and are fetched only for review, scoring after
 * submission and practice, never while a test is being taken.
 */
import type { Key, Mapping, Pack, PackQuestion, Paper, Stimulus } from '../../../../packages/domain/exam/types';
import { scoredKey } from '../../../../packages/domain/exam/types';
import type { Item } from '../../../../packages/domain/selection';
import { shared } from '../solver/store';

const safe = (id: string) => /^[A-Za-z0-9_-]+$/.test(id);
const cache = new Map<string, Promise<any>>();
function file<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    cache.set(path, shared.SukaphaStore.fetchJSON(`../content/packs/${path}?v=${shared.SukaphaDataLoader.DATA_VERSION}`)
      .catch(e => { cache.delete(path); throw e; }));
  }
  return cache.get(path)!;
}

export async function loadPacks(): Promise<Pack[]> {
  const index = await file<{ packs: string[] }>('index.json');
  const all = await Promise.allSettled(index.packs.filter(safe).map(id => file<Pack>(`${id}/pack.json`)));
  return all.flatMap(r => (r.status === 'fulfilled' && r.value.schema === 1 ? [r.value] : []));
}
export const packItems = (id: string) => file<(Item & { pack: string; paper: string; competencyId: string | null })[]>(`${id}/items.json`);

export async function findPaper(packId: string, paperId: string): Promise<{ pack: Pack; paper: Paper }> {
  const pack = (await loadPacks()).find(p => p.id === packId), paper = pack?.papers.find(p => p.id === paperId);
  if (!pack || !paper || !safe(paperId)) throw new Error('This paper is not available.');
  return { pack, paper };
}
export interface Content { questions: PackQuestion[]; stimuli: Map<string, Stimulus> }
export async function loadContent(packId: string, paperId: string): Promise<Content> {
  const [questions, stimuli] = await Promise.all([
    file<PackQuestion[]>(`${packId}/papers/${paperId}/questions.json`), file<Stimulus[]>(`${packId}/papers/${paperId}/stimuli.json`),
  ]);
  return { questions, stimuli: new Map(stimuli.map(s => [s.id, s])) };
}
export const loadKeys = (packId: string, paperId: string) =>
  file<Key[]>(`${packId}/papers/${paperId}/key.json`).then(keys => new Map(keys.map(k => [k.id, k])));
export const loadMapping = (packId: string) => file<Record<string, Mapping>>(`${packId}/competencies.json`).catch(() => ({} as Record<string, Mapping>));

/** Names of competencies and topics from the canonical taxonomy, for the subjects asked for. */
export async function loadNames(subjectIds: string[]): Promise<Map<string, string>> {
  const files: Record<string, string> = { mathematics: 'mathematics', aptitude: 'mathematics', english: 'english', reasoning: 'dilr' };
  const wanted = new Set(subjectIds.flatMap(s => (s === 'aptitude' ? ['mathematics', 'dilr'] : files[s] ? [files[s]] : [])));
  const out = new Map<string, string>();
  await Promise.all([...wanted].map(async name => {
    const t: any = await shared.SukaphaStore.fetchJSON(`../data/taxonomy-v2/${name}.json?v=${shared.SukaphaDataLoader.DATA_VERSION}`);
    for (const c of t.tier2_competencies) out.set(c.competency_id, c.name);
    for (const c of t.topics) out.set(c.topic_id, c.name);
  }));
  return out;
}

/**
 * A pack question in the shape the question screens already use. Without a key it carries no answer
 * at all, which is how it is used during a test.
 */
export function toRecord(pack: Pack, paper: Paper, content: Content, q: PackQuestion, key?: Key) {
  const stimulus = q.stimulusId ? content.stimuli.get(q.stimulusId) : undefined;
  const subjectId = pack.sections.find(s => s.id === q.section)?.subjectId ?? q.section;
  return {
    id: q.id, pack: pack.id, stem: q.stem, blocks: q.blocks, stimulus: stimulus?.blocks,
    options: Object.fromEntries(q.options.map(o => [o.key, o.text])) as Record<string, string>,
    optionKeys: q.options.map(o => o.key), canonicalOptionOrder: q.options.map(o => o.key),
    answer: scoredKey(key) ? key.answer : null, answerStatus: 'unverified', expl: key?.solution ?? '',
    exam: paper.title, subjectId, topic: q.topic, paperPosition: q.number, paperUnscored: key ? !scoredKey(key) : false,
  };
}
