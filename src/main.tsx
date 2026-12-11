import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

try {
  sessionStorage.removeItem('warga_ampel_chunk_reload');
} catch {
  // ignore storage errors
}

const rootEl = document.getElementById('root');
if (rootEl) {
  try {
    createRoot(rootEl).render(<App />);
  } catch (err) {
    console.error('WARGA AMPEL boot error:', err);
    rootEl.textContent = 'Gagal memuat halaman WARGA AMPEL. Silakan muat ulang browser (Ctrl+Shift+R).';
  }
}
