// Going back in the admin, support and agent portals.
//
//  * BackButton / useGoBack: the arrow at the top of a page goes back to the
//    page you actually came from (Dashboard, an agent's profile, a filtered
//    venue list...), like the browser's Back button. Only when there's
//    nothing to go back to (link opened in a new tab, page reloaded first)
//    does it go to a sensible default page instead.
//  * useUrlState: filters, searches and tabs are kept in the page address
//    (#/venues?category=Beaches), so going back to a list shows it exactly
//    as it was left, and the address can be shared or bookmarked.
//  * useScrollMemory: going back also returns to where the page was scrolled.
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export function useGoBack(fallback) {
  const navigate = useNavigate();
  const location = useLocation();
  // 'default' is the very first page of this visit: there's no earlier
  // page of the portal to go back to.
  const canGoBack = location.key !== 'default';
  return useCallback(() => {
    if (canGoBack) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [canGoBack, navigate, fallback]);
}

export function BackButton({ fallback, label = 'Back', className = '' }) {
  const goBack = useGoBack(fallback);
  return (
    <button
      type="button"
      onClick={goBack}
      aria-label={label}
      title={label}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-card transition hover:bg-brand hover:text-white dark:bg-[#1a1b20] ${className}`}
    >
      <ArrowLeft size={16} />
    </button>
  );
}

/**
 * Like useState, but the value lives in the page address (?key=value).
 * The default value is left out of the address to keep it short.
 * Changing it replaces the current history entry, so Back still goes to
 * the previous page rather than stepping through every filter change.
 */
export function useUrlState(key, defaultValue) {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.get(key);
  const isNumber = typeof defaultValue === 'number';
  let value = defaultValue;
  if (raw !== null) value = isNumber ? (Number.isFinite(Number(raw)) ? Number(raw) : defaultValue) : raw;

  const setValue = useCallback(
    (next) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          const current = params.has(key) ? (isNumber ? Number(params.get(key)) : params.get(key)) : defaultValue;
          const resolved = typeof next === 'function' ? next(current) : next;
          if (resolved === defaultValue || resolved === '' || resolved == null) params.delete(key);
          else params.set(key, String(resolved));
          return params;
        },
        { replace: true },
      );
    },
    [key, defaultValue, isNumber, setSearchParams],
  );

  return [value, setValue];
}

// Scroll position of every page visited in this tab, by history entry.
const scrollPositions = new Map();
const RESTORE_DELAY_MS = 220; // the page change animation (0.2s) runs first
const RESTORE_GIVE_UP_MS = 2500; // lists still loading get this long

/**
 * For the portal layouts. Back/Forward: the page comes back scrolled to
 * where it was left. Opening a page: it starts at the top. Filter changes
 * (same page): the scroll is left alone.
 */
export function useScrollMemory() {
  const location = useLocation();
  const navType = useNavigationType();
  const lastY = useRef(typeof window === 'undefined' ? 0 : window.scrollY);
  const prevKey = useRef(location.key);

  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    const onScroll = () => {
      lastY.current = window.scrollY;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useLayoutEffect(() => {
    if (prevKey.current === location.key) return undefined;
    // Remember where the page being left was scrolled to.
    scrollPositions.set(prevKey.current, lastY.current);
    prevKey.current = location.key;

    if (navType === 'REPLACE') {
      // Same page, new filters: keep the position, under the new entry.
      scrollPositions.set(location.key, lastY.current);
      return undefined;
    }
    if (navType !== 'POP') {
      window.scrollTo(0, 0);
      lastY.current = 0;
      return undefined;
    }

    const target = scrollPositions.get(location.key) || 0;
    const started = Date.now();
    let timer;
    const attempt = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max >= target || Date.now() - started > RESTORE_GIVE_UP_MS) {
        window.scrollTo(0, Math.min(target, Math.max(0, max)));
        lastY.current = window.scrollY;
        return;
      }
      timer = setTimeout(attempt, 50);
    };
    timer = setTimeout(attempt, RESTORE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [location.key, navType]);
}
