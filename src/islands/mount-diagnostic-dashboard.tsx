/** Optional React island: no mount point means no behavior change. */
import { createRoot } from 'react-dom/client';
import DiagnosticDashboard from './DiagnosticDashboard';

const root = document.getElementById('react-diagnostic-dashboard-root');
if (root) createRoot(root).render(<DiagnosticDashboard />);
