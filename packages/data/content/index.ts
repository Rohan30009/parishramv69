/** Reads content/ and checks every record on the way in. `readJson` is supplied by the caller. */
import { read, Flashcard, Question, RecallModule, SourcePaper, type Schema } from '../../contracts/src';

export type ReadJson = (path: string) => Promise<unknown>;
async function records<T>(readJson: ReadJson, path: string, schema: Schema<T>): Promise<T[]> {
  const rows = await readJson(path);
  if (!Array.isArray(rows)) throw new Error('Expected a list in ' + path);
  return rows.map((r, i) => read(schema, r, `${path}[${i}]`));
}
export const loadQuestions = (readJson: ReadJson, subjectId: string) => records(readJson, `questions/${subjectId}.json`, Question);
export const loadFlashcards = (readJson: ReadJson, subjectId: string) => records(readJson, `flashcards/${subjectId}.json`, Flashcard);
export const loadRecall = (readJson: ReadJson, subjectId: string) => records(readJson, `recall/${subjectId}.json`, RecallModule);
export const loadPapers = (readJson: ReadJson) => records(readJson, 'papers/papers.json', SourcePaper);
