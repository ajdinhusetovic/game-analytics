import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Shared styles first, so page-specific stylesheets imported by components can refine them.
import './styles/app.css';
import './styles/theme.css';
import './styles/accounts.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
