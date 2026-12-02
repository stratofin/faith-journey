import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import './tablet.css';
import { watchLayout } from './ui/layout';
import { localizeShared } from './i18n/shared';

localizeShared();
watchLayout();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
