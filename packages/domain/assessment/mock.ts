/** The three mock formats as the old pages name them. The rules themselves are in content/blueprints/. */
export const presets = {
  apsc_mode: { label: 'APSC Prelims', pool: 'all_both', marking: 'apsc' },
  upsc_mode: { label: 'UPSC Prelims', pool: 'upsc_cds', marking: 'upsc' },
  cds_mode: { label: 'CDSE GK', pool: 'upsc_cds', marking: 'cds' },
} as const;
export type Mode = keyof typeof presets;
export const modeOfBlueprint: Record<string, Mode> = { 'apsc-prelims': 'apsc_mode', 'upsc-prelims': 'upsc_mode', 'cds-gk': 'cds_mode' };

export function shuffle<T>(input: T[], random = Math.random): T[] {
  const a = input.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

