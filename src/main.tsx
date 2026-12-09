import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Demo-key quota defense: catch both Maps JS auth failures and console-logged OverQuotaMapError
const win = window as unknown as { gm_authFailure?: () => void };
win.gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  const joined = args.map((a) => String(a ?? '')).join(' ');
  if (/OverQuotaMapError|QuotaExceeded|RESOURCE_EXHAUSTED/i.test(joined)) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
  origConsoleError(...args);
};

createRoot(document.getElementById('root')!).render(<App />);
