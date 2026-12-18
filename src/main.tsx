import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { setServiceWorkerReady } from './services/offlineStorage';

const updateSW = registerSW({
  immediate: true,
  onOfflineReady() {
    setServiceWorkerReady(true);
  },
  onNeedRefresh() {
    void updateSW(true);
  },
  onRegisteredSW(_swUrl, registration) {
    if (registration?.active) {
      setServiceWorkerReady(true);
    }
  },
});

createRoot(document.getElementById('root')!).render(<App />);
