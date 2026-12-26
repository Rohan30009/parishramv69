/** Opt-in React island: absent roots are intentionally ignored. */
import { createRoot } from 'react-dom/client';
import FlashcardDashboard from './FlashcardDashboard';

const root = document.getElementById('react-flashcard-dashboard-root');
if (root) createRoot(root).render(<FlashcardDashboard />);
