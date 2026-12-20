import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { attemptChunkErrorReload } from '@/utils/chunkRecovery';

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  attemptChunkErrorReload();
});

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
