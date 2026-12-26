/**
 * Builds a mock from a blueprint, a source policy and a level.
 * The same seed, questions and history give the same paper. Whatever cannot be met is listed, never hidden.
 */
import type { Blueprint, GeneratedMock, SourcePolicy } from '../../contracts/src';
import { matches, select, type Item } from '../selection';

export type Level = 'easy' | 'medium' | 'hard';
const LEVELS: Level[] = ['easy', 'medium', 'hard'];

/** A small seeded random number generator (mulberry32), seeded from the text of the seed. */
export function seeded(seed: string): () => number {
  let a = 2166136261;
  for (let i = 0; i < seed.length; i++) a = Math.imul(a ^ seed.charCodeAt(i), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function mixed<T>(input: T[], random: () => number): T[] {
  const a = input.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** Splits `total` in the given proportions, in whole numbers that add up to `total`. */
export function share(total: number, weights: Record<string, number>): Record<string, number> {
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  if (!sum) return {};
  const exact = Object.entries(weights).map(([k, w]) => [k, (total * w) / sum] as const);
  const out = Object.fromEntries(exact.map(([k, v]) => [k, Math.floor(v + 1e-9)]));
  let left = total - Object.values(out).reduce((a, b) => a + b, 0);
  for (const [k] of [...exact].sort((a, b) => (b[1] % 1) - (a[1] % 1) || a[0].localeCompare(b[0]))) if (left-- > 0) out[k]++;
  return out;
}

/** Everything a blueprint may draw from under a policy. */
export const scoredPool = (blueprint: Blueprint, policy: SourcePolicy, items: Item[]) =>
  select(policy, items).filter(q => q.scored && blueprint.minVerification.includes(q.verification as never) && !blueprint.excludeSubjectIds?.includes(q.subjectId));

/** Takes `n` questions, keeping to the difficulty mix first and the subject balance second. */
function take(pool: Item[], n: number, mix: Record<Level, number>, random: () => number, seen: Set<string>) {
  const order = [...mixed(pool.filter(q => !seen.has(q.id)), random), ...mixed(pool.filter(q => seen.has(q.id)), random)];
  const levels = share(n, mix);
  const bySubject: Record<string, number> = {};
  for (const q of pool) bySubject[q.subjectId] = (bySubject[q.subjectId] ?? 0) + 1;
  const subjects = share(Math.min(n, pool.length), bySubject);
  const picked: Item[] = [], used = new Set<string>();
  const pass = (ok: (q: Item) => boolean) => {
    for (const q of order) {
      if (picked.length >= n) return;
      if (used.has(q.id) || !ok(q)) continue;
      picked.push(q); used.add(q.id);
      levels[q.difficulty.level]--; subjects[q.subjectId]--;
    }
  };
  pass(q => levels[q.difficulty.level] > 0 && subjects[q.subjectId] > 0);
  pass(q => levels[q.difficulty.level] > 0);
  pass(() => true);
  return picked;
}

export interface Generated extends GeneratedMock {
  /** True when the paper has the blueprint's full number of questions. */
  complete: boolean;
  poolSize: number;
  /** How many of the chosen difficulty levels are the owner's own labels; the rest are guesses. */
  labelled: number;
}

export function generate(blueprint: Blueprint, policy: SourcePolicy, items: Item[], level: Level, seed: string, seen = new Set<string>()): Generated {
  const random = seeded(`${blueprint.id}.${blueprint.version}|${policy.id}.${policy.version}|${level}|${seed}`);
  const pool = scoredPool(blueprint, policy, items), total = blueprint.totalQuestions, mix = blueprint.difficultyMix[level];
  const shortfalls: GeneratedMock['shortfalls'] = [];

  // Each quota takes its share first; the other places go to questions outside every quota.
  const groups: { rule: string; pool: Item[]; want: number }[] = blueprint.quotas.map(z => ({
    rule: z.filter.regions?.join(', ') ?? 'quota', pool: pool.filter(q => matches(z.filter, q)), want: Math.round(z.share * total),
  }));
  const rest = pool.filter(q => !blueprint.quotas.some(z => matches(z.filter, q)));
  let picked: Item[] = [];
  for (const g of groups) {
    const got = take(g.pool.filter(q => !picked.includes(q)), g.want, mix, random, seen);
    if (got.length < g.want) shortfalls.push({ rule: `quota:${g.rule}`, wanted: g.want, found: got.length, relaxedTo: 'other questions' });
    picked = picked.concat(got);
  }
  picked = picked.concat(take(rest, total - picked.length, mix, random, seen));
  if (picked.length < total) {
    // Only quota questions are left: use them rather than shorten the paper, and say so.
    const used = new Set(picked.map(q => q.id));
    const extra = take(pool.filter(q => !used.has(q.id)), total - picked.length, mix, random, seen);
    if (extra.length && blueprint.quotas.length) {
      shortfalls.push({ rule: 'quota:others', wanted: total - groups.reduce((n, g) => n + g.want, 0), found: rest.length, relaxedTo: 'more quota questions' });
    }
    picked = picked.concat(extra);
  }
  if (picked.length < total) shortfalls.push({ rule: 'questions', wanted: total, found: picked.length, relaxedTo: 'none' });

  const wanted = share(picked.length, mix);
  for (const l of LEVELS) {
    const found = picked.filter(q => q.difficulty.level === l).length;
    // Rounding the mix separately for each quota can differ by one question per group; that is not a shortfall.
    if (wanted[l] - found > blueprint.quotas.length) shortfalls.push({ rule: `difficulty:${l}`, wanted: wanted[l], found, relaxedTo: 'other levels' });
  }
  return {
    seed, blueprintId: blueprint.id, blueprintVersion: blueprint.version, policyId: policy.id, policyVersion: policy.version, level,
    questionIds: mixed(picked, random).map(q => q.id), shortfalls, complete: picked.length === total, poolSize: pool.length,
    labelled: picked.filter(q => q.difficulty.method === 'expert').length,
  };
}
