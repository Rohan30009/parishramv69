/** Explains one saved result. Works from the record the old and new screens both write. */
type Q = Record<string, any>;
export type Outcome = 'correct' | 'wrong' | 'skipped' | 'unscored';
export interface Row { id: string; q: Q | null; options: Record<string, string>; stem: string; explanation: string; picked?: string; correct: string; marked: boolean; outcome: Outcome }

const letters = ['A', 'B', 'C', 'D'];

/** `records` are the bank's questions. A paper's result also says how its options were ordered. */
export function rows(record: Q, records: Map<string, Q>): Row[] {
  return ((record.questionIds ?? []) as string[]).map((id, i) => {
    const q = records.get(id) ?? null, order: string[] | undefined = record.paperOptionOrders?.[i], variant = record.paperVariants?.[i];
    const options = Object.fromEntries(letters.map((l, j) => [l, String(variant ? variant.optionText[j] : q?.options[order?.[j] ?? l] ?? '')]));
    const correct = record.correctAnswers?.[i] ?? q?.answer ?? '', picked: string | undefined = record.answers?.[i];
    const outcome: Outcome = record.paperUnscored?.[i] ? 'unscored' : !picked ? 'skipped' : picked === correct ? 'correct' : 'wrong';
    return { id, q, options, stem: variant?.stemText ?? q?.stem ?? '', explanation: (variant ? variant.explanation : q?.expl) ?? '', picked, correct, marked: !!record.marked?.[i], outcome };
  });
}

export interface Group { name: string; total: number; correct: number; wrong: number; skipped: number }
/** Unscored questions are left out, as they are from the score. */
export function breakdown(list: Row[], nameOf: (r: Row) => string): Group[] {
  const out = new Map<string, Group>();
  for (const r of list) {
    if (r.outcome === 'unscored') continue;
    const name = nameOf(r), g = out.get(name) ?? { name, total: 0, correct: 0, wrong: 0, skipped: 0 };
    g.total++; g[r.outcome]++;
    out.set(name, g);
  }
  return [...out.values()];
}

export interface Module { id: string; title: string; body: Q }
export interface Card { id: string; front: string; back: string; questionIds: string[]; recallModuleId?: string }
export type Step =
  | { kind: 'recall'; title: string; text: string }
  | { kind: 'card'; front: string; back: string }
  | { kind: 'practise'; topic: string; subject: string };

/** The one thing to do next about a wrong answer: the recall note, else a flashcard, else more of the topic. */
export function nextStep(id: string, item: { module: string; topic: string; subjectId: string }, modules: Module[], cards: Card[]): Step {
  const module = modules.find(m => m.id === item.module), quick = module?.body.reading_levels?.quick_recall;
  if (module && typeof quick === 'string' && quick.trim()) return { kind: 'recall', title: module.title, text: quick };
  const card = cards.find(c => c.questionIds.includes(id));
  if (card) return { kind: 'card', front: card.front, back: card.back };
  return { kind: 'practise', topic: item.topic, subject: item.subjectId };
}
export const relatedCards = (id: string, module: string, cards: Card[]) => cards.filter(c => c.questionIds.includes(id) || (!!module && c.recallModuleId === module));
