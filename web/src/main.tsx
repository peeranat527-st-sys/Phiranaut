import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { useApp } from './store/store';
import './styles.css';

// test hook for automated UI tests (read-only use by Playwright)
(window as unknown as { __civilverse: typeof useApp }).__civilverse = useApp;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
