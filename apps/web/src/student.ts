import { dueCards, safely } from './flashcards/data';
/** Reads the progress the old pages save. This file never writes: until batch B09 the old pages own it. */
interface OldStore { getItem(key: string): string | null; parseBackup(raw: string): unknown; fetchJSON(url: string): Promise<unknown> }
interface OldScheduler { getStats(): { total: number; dueToday: number } }
const shared = window as unknown as { SukaphaStore: OldStore; FlashcardScheduler: OldScheduler };

export interface UnfinishedTest { title: string; answered: number; total: number; secondsLeft: number }
export interface Progress { answeredQuestions: number; finishedTests: number; cards: number; cardsDue: number; unfinished: UnfinishedTest | null }

function read(key: string): any {
  try {
    const raw = shared.SukaphaStore.getItem(key);
    return raw === null ? null : shared.SukaphaStore.parseBackup(raw);
  } catch { return null; } // Unreadable data counts as none here; the old pages decide what to do with it.
}

const names: Record<string, string> = { apsc_mode: 'APSC Prelims mock', upsc_mode: 'UPSC Prelims mock', cds_mode: 'CDSE GK mock' };

function unfinished(now: number): UnfinishedTest | null {
  const s = read('sukapha_active_mock_v1');
  if (s?.version !== 1 || !Array.isArray(s.questionIds) || !s.questionIds.length || !s.answers || !Number.isFinite(s.startedAt)) return null;
  return {
    title: s.title || names[s.mode] || 'Mock test', answered: Object.keys(s.answers).length, total: s.questionIds.length,
    secondsLeft: Math.max(0, s.durationSec - Math.floor((now - s.startedAt) / 1000)),
  };
}

export function readProgress(now = Date.now()): Progress {
  const attempts = read('apsc_upsc_tracker_meta_v1')?.attemptHistory, tests = read('apsc_mock_full_history_v1'), exams = read('sukapha_exam_attempts_v1');
  const cards = shared.FlashcardScheduler.getStats();
  return {
    answeredQuestions: attempts && typeof attempts === 'object' ? Object.values(attempts).filter(a => Array.isArray(a) && a.length).length : 0,
    finishedTests: (Array.isArray(tests) ? tests.length : 0) + (Array.isArray(exams) ? exams.length : 0),
    cards: cards.total, cardsDue: safely(() => dueCards().length, cards.dueToday), unfinished: unfinished(now),
  };
}

export interface PaperEntry { paperId: string; authority: string; exam: string; year: number; status: string }

export async function loadStartablePapers(): Promise<PaperEntry[]> {
  const index = await shared.SukaphaStore.fetchJSON('../data/papers/index.json') as { papers: PaperEntry[] };
  return index.papers.filter(p => p.status === 'pilot' || p.status === 'ready');
}
