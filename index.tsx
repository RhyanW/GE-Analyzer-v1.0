import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { runMigrations } from './services/storage';

// Bring saved data up to the current shape before anything reads it
runMigrations();

// Installable and usable offline in production (the dev server rebuilds too often to cache)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(err => console.warn('Service worker failed to register:', err));
  });
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);