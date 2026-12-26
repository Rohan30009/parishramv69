/** Related cards, from the mappings already in the data. Nothing is guessed from wording. */
import { POLICY } from './config';

export interface PoolCard { card_id: string; front: string; back: string; recall_module_id?: string; parent_topic_id?: string; competency_ids?: string[] }
export interface Relationship { core_concepts?: string[]; commonly_confused?: string[]; exceptions?: string[]; application_concepts?: string[]; institutional_comparisons?: string[]; adjacent_concepts?: string[]; prerequisites?: string[] }
export interface Related<C> { card: C; relation: 'Linked' | 'Same microtopic' | 'Same topic' | 'Same competency' | 'Adjacent concept' | 'Prerequisite' }

const usable = (c: PoolCard | undefined): c is PoolCard => !!c && !!c.front?.trim() && !!c.back?.trim();
const wording = (c: PoolCard) => c.front.toLowerCase().replace(/\s+/g, ' ').trim();

export function relatedCards<C extends PoolCard>(current: C, pool: C[], relationships: Record<string, Relationship>, linked: string[] = [], limit = POLICY.maxRelated): Related<C>[] {
  const byId = new Map(pool.map(c => [c.card_id, c])), mid = current.recall_module_id ?? '', rel = relationships[mid] ?? {};
  const out: Related<C>[] = [], ids = new Set([current.card_id]), fronts = new Set([wording(current)]);
  const add = (card: C | undefined, relation: Related<C>['relation']) => {
    if (out.length >= limit || !usable(card) || ids.has(card.card_id) || fronts.has(wording(card))) return;
    ids.add(card.card_id); fronts.add(wording(card)); out.push({ card, relation });
  };
  // 1. Explicit links: the question's own mapping, then the module's named comparisons and exceptions.
  for (const id of [...linked, ...(rel.commonly_confused ?? []), ...(rel.exceptions ?? []), ...(rel.institutional_comparisons ?? [])]) add(byId.get(id), 'Linked');
  // 2. Same microtopic. 3. Same topic.
  for (const c of pool) if (mid && c.recall_module_id === mid) add(c, 'Same microtopic');
  const topicRoom = Math.max(0, limit - out.length - 4); // keep room for neighbouring ideas
  let added = 0;
  for (const c of pool) if (added < topicRoom && current.parent_topic_id && c.parent_topic_id === current.parent_topic_id && c.recall_module_id !== mid && c.card_id.endsWith('-001')) { const n = out.length; add(c, 'Same topic'); added += out.length - n; }
  // 4. Shared competencies.
  const comps = new Set(current.competency_ids ?? []);
  if (comps.size) for (const c of pool) if (c.competency_ids?.some(x => comps.has(x))) add(c, 'Same competency');
  // 5. Recorded prerequisite and adjacent microtopics.
  const first = (m: string) => pool.filter(c => c.recall_module_id === m).slice(0, 2);
  for (const m of rel.prerequisites ?? []) for (const c of first(m)) add(c, 'Prerequisite');
  for (const m of rel.adjacent_concepts ?? []) for (const c of first(m)) add(c, 'Adjacent concept');
  return out;
}
