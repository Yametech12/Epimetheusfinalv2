import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { Toaster } from 'sonner';
import { registerSW } from 'virtual:pwa-register';
import './index.css';

const updateSW = registerSW({
  onNeedRefresh() {
    // Automatically update the service worker without blocking the UI
    updateSW(true);
  },
  onOfflineReady() {
    console.log('App ready to work offline');
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      <Toaster theme="dark" position="top-center" toastOptions={{
        style: {
          background: 'rgba(15, 23, 42, 0.9)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          backdropFilter: 'blur(10px)',
          color: '#fff',
        }
      }} />
    </ErrorBoundary>
  </StrictMode>,
);
