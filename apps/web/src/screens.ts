/**
 * The switch between old and new screens.
 * A screen is opened in the old pages until its replacement is ready. To switch it, give it a
 * `render` in App.tsx and change `owner` to 'new'. To undo that, change it back to 'old'.
 */
export interface Screen {
  path: string;
  label: string;
  note: string;
  owner: 'old' | 'new';
  /** Where the old version lives, relative to the site root. */
  old: string;
  group: 'Practise' | 'Review' | 'Learn';
  /** Reached from other screens, so not listed in the menus. */
  hidden?: boolean;
  /** Shown in the bar at the bottom of a phone. */
  phone?: boolean;
}

export const screens: Screen[] = [
  { path: '/solve', label: 'Solve', note: 'The question you are working on', owner: 'new', old: 'index.html', group: 'Practise', hidden: true },
  { path: '/bank', label: 'Question bank', note: 'Practise by source, exam, subject or topic', owner: 'new', old: 'index.html#view=prelims', group: 'Practise', phone: true },
  { path: '/mocks', label: 'Mock tests', note: 'Timed mocks and previous-year papers', owner: 'new', old: 'index.html#view=mock', group: 'Practise', phone: true },
  { path: '/daily-quiz', label: 'Daily Quiz', note: 'A short set of questions for today', owner: 'old', old: 'index.html#view=daily-quiz', group: 'Practise' },
  { path: '/diagnostics', label: 'Diagnostics', note: 'Find weak areas with a longer test', owner: 'old', old: 'diagnostic.html', group: 'Practise' },
  { path: '/revision', label: 'Revision', note: 'Mistakes, saved questions and recall notes', owner: 'new', old: 'index.html#view=revision-bank', group: 'Review', phone: true },
  { path: '/flashcards', label: 'Flashcards', note: 'Cards due for review', owner: 'new', old: 'index.html#view=flashcards', group: 'Review' },
  { path: '/results', label: 'Results', note: 'Each finished test, question by question', owner: 'new', old: 'index.html#view=performance', group: 'Review' },
  { path: '/performance', label: 'Performance', note: 'Accuracy, recall and what to do next', owner: 'new', old: 'index.html#view=performance', group: 'Review' },
  { path: '/study', label: 'Study material', note: 'Recall notes, Assam history and the atlas', owner: 'old', old: 'index.html#view=study-material', group: 'Learn' },
  { path: '/mains/apsc', label: 'APSC Mains', note: 'Topics and past questions', owner: 'old', old: 'index.html#view=apsc-mains', group: 'Learn' },
  { path: '/mains/upsc', label: 'UPSC Mains', note: 'Past questions by paper', owner: 'old', old: 'index.html#view=upsc-mains', group: 'Learn' },
];

/** The new app lives in /app/, one level below the old pages. */
export const oldAddress = (s: Screen) => '../' + s.old;
export const hrefOf = (s: Screen) => (s.owner === 'new' ? '#' + s.path : oldAddress(s));
