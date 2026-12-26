export interface Marking { positive: number; negative: number }
export interface ScoredItem { picked?: string; correct: string; unscored?: boolean }
export interface Tally { correct: number; wrong: number; skipped: number; unscored: number; total: number; score: number }

/** Unscored questions count for nothing, whether answered or not. */
export function tally(items: ScoredItem[], marking: Marking): Tally {
  let correct = 0, wrong = 0, skipped = 0, unscored = 0;
  for (const i of items) {
    if (i.unscored) unscored++;
    else if (!i.picked) skipped++;
    else if (i.picked === i.correct) correct++;
    else wrong++;
  }
  return { correct, wrong, skipped, unscored, total: items.length, score: correct * marking.positive - wrong * marking.negative };
}
