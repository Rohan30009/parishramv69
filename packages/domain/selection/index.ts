/** Which questions a source policy allows. Pure: no React, no storage. */
import type { SourceFilter, SourcePolicy } from '../../contracts/src';

/** One line of content/app/bank-index.json: what is needed to choose a question, without its text. */
export interface Item {
  id: string; examId?: string; group: string; family: string; year: number | null; origin: 'pyq' | 'non_pyq' | 'unknown';
  regions: string[]; subjectId: string; topic: string; module: string; verification: string;
  difficulty: { level: 'easy' | 'medium' | 'hard'; method: 'expert' | 'heuristic' | 'statistical' };
  eligible: boolean; scored: boolean;
  /** Set on the second copy of a duplicated question. */
  survivor?: string;
}

const any = <T>(wanted: T[] | undefined, has: (v: T) => boolean) => !wanted || wanted.some(has);

export function matches(f: SourceFilter, q: Item): boolean {
  // No question carries competencies or a syllabus yet, so a filter asking for them matches nothing.
  if (f.competencyIds || f.syllabusIds) return false;
  return any(f.examFamilies, v => v === q.family) && any(f.examIds, v => v === q.examId) && any(f.years, v => v === q.year)
    && any(f.origin, v => v === q.origin) && any(f.regions, v => q.regions.includes(v)) && any(f.subjectIds, v => v === q.subjectId)
    && any(f.topicIds, v => v === q.topic);
}

export const allows = (p: SourcePolicy, q: Item) => p.include.some(f => matches(f, q)) && !p.exclude.some(f => matches(f, q));

/** The questions a policy allows, with each duplicated question counted once: the surviving ID if it is allowed. */
export function select(policy: SourcePolicy, items: Item[]): Item[] {
  const allowed = items.filter(q => allows(policy, q));
  const present = new Set(allowed.map(q => q.id)), taken = new Set<string>();
  return allowed.filter(q => {
    if (!q.survivor) return true;
    if (present.has(q.survivor) || taken.has(q.survivor)) return false;
    taken.add(q.survivor);
    return true;
  });
}
