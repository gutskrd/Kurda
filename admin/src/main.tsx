import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Backdrop } from './backdrop/Backdrop';
import { installTrustedTypes } from './trusted-types';
import './styles.css';
import './backdrop/backdrop.css';
import './brand/mark.css';
import './ui/kit.css';
import './shell/shell.css';
import './pages/pages.css';
import './pages/moderation.css';
import './pages/progress.css';

installTrustedTypes();

// The picture behind the page, in a root of its own so nothing the pages do redraws it.
createRoot(document.getElementById('backdrop')!).render(<Backdrop />);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
