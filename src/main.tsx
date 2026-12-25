import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { CustomStickerProvider } from './lib/customStickerStore.ts';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <CustomStickerProvider>
      <App />
    </CustomStickerProvider>
  </ErrorBoundary>,
);
