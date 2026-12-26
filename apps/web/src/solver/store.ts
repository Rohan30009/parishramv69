/** The old scripts that the new screens use, typed. */
import type { KeyValue, Subject } from '../../../../packages/data/student/legacy-keys';
import type { Marking } from '../../../../packages/domain/assessment/scoring';

export type Q = Record<string, any>;
interface Shared {
  SukaphaStore: KeyValue & { fetchJSON(url: string): Promise<any>; exportSnapshot(): Record<string, string> };
  SukaphaSubjects: { list: Subject[] };
  SukaphaDataLoader: { DATA_VERSION: string; loadDataset(key: string): Promise<any> };
  SukaphaEligibility: { eligible(q: Q): boolean; scored(q: Q): boolean };
  SukaphaExamConfig: { modes: Record<string, { questionCount: number; durationSec: number; assamTarget: number }>; scoring: Record<string, Marking> };
  SukaphaPapers: { resolve(paper: Q, bank: Q[], eligible: (q: Q) => boolean): Q[]; canonicalPick(q: Q, letter: string): string | null };
}
export const shared = window as unknown as Shared;
