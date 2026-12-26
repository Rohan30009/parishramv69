/** Opt-in React island: absent roots are intentionally ignored. */
import { createRoot } from 'react-dom/client';
import RevisionDashboard from './RevisionDashboard';

const root = document.getElementById('react-revision-dashboard-root');
if (root) createRoot(root).render(<RevisionDashboard />);
