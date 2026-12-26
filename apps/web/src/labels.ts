export const examNames: Record<string, string> = { cce: 'APSC CCE', allied: 'APSC allied exams', upsc: 'UPSC CSE', cds: 'CDS', capf: 'CAPF', nda: 'NDA GAT' };
export const keyNames: Record<string, string> = {
  official: 'Official key', owner_verified: 'Verified by you', provisional: 'Provisional key', secondary: 'Coaching key', unrecorded: 'Source of key not recorded',
  estimated: 'Best estimate, not a key', disputed: 'Disputed', dropped: 'Dropped', unknown: 'No reliable answer',
};
export const subjectNames: Record<string, string> = {
  current: 'Current Events', history: 'History', geography: 'Geography', polity: 'Polity', economy: 'Economy', environment: 'Environment', science: 'General Science', aptitude: 'Aptitude', mathematics: 'Mathematics', english: 'English Language', reasoning: 'Reasoning',
};
export const field = 'min-h-11 w-full rounded-lg border border-line bg-white px-3 text-[15px]';
export const n = (x: number) => x.toLocaleString('en-IN');
