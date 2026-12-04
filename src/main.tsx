/* eslint-disable react-refresh/only-export-components -- The Vite entrypoint intentionally renders Root without exporting it. */
import { StrictMode, useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { SplashScreen } from './components/pwa/SplashScreen.tsx';
import { STORAGE_KEY } from './store/defaults.ts';
import './index.css';
import './theme.css';

function safeSessionGet(key: string) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSessionSet(key: string, value: string) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    /* storage may be blocked */
  }
}

function applyInitialStoredTheme() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { theme?: string; accessibility?: { reducedMotion?: boolean } };
    if (parsed?.theme) {
      document.documentElement.setAttribute('data-theme', parsed.theme);
      document.body.setAttribute('data-theme', parsed.theme);
    }
    if (parsed?.accessibility?.reducedMotion) {
      document.documentElement.setAttribute('data-reduced-motion', 'true');
    }
  } catch {
    /* ignore malformed stored state */
  }
}

applyInitialStoredTheme();

function Root() {
  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1') {
      return false;
    }
    return safeSessionGet('splash-seen') !== 'true';
  });

  useEffect(() => {
    if (safeSessionGet('splash-seen')) setShowSplash(false);
  }, []);

  const handleSplashComplete = () => {
    safeSessionSet('splash-seen', 'true');
    setShowSplash(false);
  };

  if (showSplash) return <SplashScreen onComplete={handleSplashComplete} />;

  return (
    <StrictMode>
      <App />
    </StrictMode>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<Root />);
