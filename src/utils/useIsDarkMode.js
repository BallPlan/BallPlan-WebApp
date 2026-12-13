import { useSyncExternalStore } from 'react';

// Whether <html> has the `.dark` class. Works in every bundle (the consumer
// app's ThemeContext and the portals' ThemeSync all toggle that same class),
// so shared components like ImageWithFallback don't depend on a specific
// theme provider. One MutationObserver is shared by every component using
// this (a venue page can show hundreds of photos).
const listeners = new Set();
let observer = null;

function subscribe(listener) {
  listeners.add(listener);
  if (!observer && typeof document !== 'undefined') {
    observer = new MutationObserver(() => listeners.forEach((l) => l()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size && observer) {
      observer.disconnect();
      observer = null;
    }
  };
}

const isDark = () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

export function useIsDarkMode() {
  return useSyncExternalStore(subscribe, isDark, () => false);
}
