import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import '@apvhs/ui-tokens/themes.css';
import './app.css';
import { App } from './App';

createRoot(document.getElementById('goc')!).render(<StrictMode><App /></StrictMode>);
