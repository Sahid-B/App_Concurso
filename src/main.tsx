import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import App from './App';
import './styles.css';

function MotionInputMode() {
  window.addEventListener('keydown', () => document.documentElement.dataset.input = 'keyboard', { capture: true });
  window.addEventListener('pointerdown', () => document.documentElement.dataset.input = 'pointer', { capture: true });
  return null;
}
createRoot(document.getElementById('root')!).render(<><MotionInputMode /><App /><Toaster richColors closeButton position="bottom-right" /></>);
