import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Recover automatically once when a cached page references a stale lazy chunk hash.
window.addEventListener('vite:preloadError', (event) => {
  try {
    const key = 'oyi_chunk_retry_v1';
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, '1');
      event.preventDefault();
      const url = new URL(window.location.href);
      url.searchParams.set('_r', String(Date.now()));
      window.location.replace(url.toString());
    }
  } catch {
    // ignore storage errors
  }
});

// Clear one-shot retry flag once the app boots cleanly
try {
  window.setTimeout(() => {
    sessionStorage.removeItem('oyi_chunk_retry_v1');
  }, 5000);
} catch {
  // ignore storage errors
}

createRoot(document.getElementById('root')!).render(<App />);
