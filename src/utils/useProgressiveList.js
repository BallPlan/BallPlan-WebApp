import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Shows a long list a page at a time: the first `step` items right away and
 * `step` more each time the end of the list comes near the screen. A venue
 * can have 200+ menu items; drawing them all at once froze phones for
 * seconds when a venue was opened (and the Back button waited on it).
 * `resetKey` (venue, tab, category) starts again from the first page.
 * Returns the items to draw and a ref for an element placed after them.
 */
export function useProgressiveList(items, resetKey, step = 24) {
  const [count, setCount] = useState(step);
  const [lastKey, setLastKey] = useState(resetKey);
  if (lastKey !== resetKey) {
    setLastKey(resetKey);
    setCount(step);
  }

  const observer = useRef(null);
  const more = items.length > count;
  const sentinelRef = useCallback(
    (el) => {
      observer.current?.disconnect();
      observer.current = null;
      if (!el || !more) return;
      observer.current = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) setCount((c) => c + step);
        },
        { rootMargin: '1200px 0px' },
      );
      observer.current.observe(el);
    },
    [more, step, count], // re-observe after each page so a still-visible end loads the next one
  );
  useEffect(() => () => observer.current?.disconnect(), []);

  return [more ? items.slice(0, count) : items, sentinelRef];
}
