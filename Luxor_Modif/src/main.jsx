import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { BrowserRouter } from 'react-router-dom'

// A lazily imported page chunk can fail to download when the web server is
// restarting (deploy / dev server reboot). Vite reports that via
// `vite:preloadError`; reload once so the user lands on the fresh page
// instead of being left on the ErrorBoundary fallback.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const key = 'luxorChunkReloadAt';
    const last = Number(sessionStorage.getItem(key) || 0);
    if (Date.now() - last > 10000) {
      sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

// Render the React application
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)
