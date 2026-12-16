import { useEffect, useState } from 'react';

function readIsDark(): boolean {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement;
  return root.dataset.theme === 'dark' || root.classList.contains('dark');
}

/** Tracks the active DevPulse theme applied to <html data-theme="..."> . */
export function useIsDarkTheme(): boolean {
  const [isDark, setIsDark] = useState<boolean>(readIsDark);

  useEffect(() => {
    const root = document.documentElement;
    const update = () => setIsDark(readIsDark());
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['data-theme', 'class'],
    });
    return () => observer.disconnect();
  }, []);

  return isDark;
}
