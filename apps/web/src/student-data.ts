/** Reads what the student has done, from the keys both apps share. */
import { KEYS, readKey } from '../../../packages/data/student/legacy-keys';
import type { Student } from '../../../packages/domain/selection/browse';
import { shared } from './solver/bank';

export function readStudent(): Student {
  try {
    const t = readKey<any>(shared.SukaphaStore, KEYS.tracker, {});
    return { lastAttempted: t.lastAttempted ?? {}, collections: t.collections ?? {} };
  } catch { return { lastAttempted: {}, collections: {} }; } // Unreadable progress is left as it is.
}
export function readHistory(): Record<string, any>[] {
  try { const h = readKey<any>(shared.SukaphaStore, KEYS.testHistory, []); return Array.isArray(h) ? h : []; }
  catch { return []; }
}
