// Category bars that stay on screen while scrolling (Home categories, a
// venue's menu/activity categories), so a category can be changed from
// anywhere on the page without scrolling back up.

// Sticks right under the app header (Header.jsx shares its height as
// --app-header-h) and stretches edge to edge over the page's side padding.
export const STICKY_BAR_CLASS =
  'sticky top-[var(--app-header-h,61px)] z-30 -mx-4 bg-cream/90 px-4 py-2 backdrop-blur-md dark:bg-[#121212]/90 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8';

/**
 * After picking a category further down the page: bring the start of the
 * list back into view, just under the header and the bar. Does nothing when
 * the start of the list is already visible.
 */
export function scrollToListStart(listEl, barEl) {
  if (!listEl) return;
  const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-header-h')) || 61;
  const bar = barEl?.offsetHeight || 0;
  const target = listEl.getBoundingClientRect().top + window.scrollY - header - bar - 12;
  if (window.scrollY > target) window.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
}
