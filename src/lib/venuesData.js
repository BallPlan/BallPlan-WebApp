// Read-only venues/categories data layer backed by Supabase, replacing the
// old localStorage mock in shared/store.js. Exposes the same function names
// and camelCase venue shape (fromPrice, openTime, menu, activities, ...) the
// consumer pages already use, so only import paths needed to change there —
// not every field reference across Home/Search/Details/PlanResult/etc.
import { useSyncExternalStore } from 'react';
import { supabase } from './supabaseClient';
import { fetchAllRows } from '../utils/fetchAllRows';

let venues = [];
let categories = [];
let loaded = false;
const listeners = new Set();

function emit() {
  listeners.forEach((l) => l());
}
function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function toFormItem(i) {
  return { id: i.id, name: i.name, image: i.image, price: i.price, desc: i.description, section: i.section || '' };
}

function normalizeVenue(v, itemsByVenue) {
  const items = itemsByVenue[v.id] || [];
  const menu = items.filter((i) => i.kind === 'menu').map(toFormItem);
  const activities = items.filter((i) => i.kind === 'activity').map(toFormItem);
  return {
    ...v,
    fromPrice: v.from_price,
    openTime: v.open_time,
    closeTime: v.close_time,
    hasVideo: v.has_video,
    // Show a Menu/Activities tab whenever it actually has items, whatever
    // the venue's "Has menu"/"Has activities" ticks say. (A venue ticked
    // "Has menu" whose items were all entered as activities used to show
    // neither tab, while admin showed the items fine.)
    hasMenu: menu.length > 0,
    hasActivities: activities.length > 0,
    hiddenFees: v.hidden_fees || [],
    menu,
    activities,
  };
}

// Home order (admin/support "Venue order" page): ranked venues first, then
// the rest newest first. Falls back to newest first if the database doesn't
// have home_rank yet (migration 20261213000000 not run).
async function fetchPublishedVenues() {
  const base = () => supabase.from('venues').select('*').eq('published', true);
  const ranked = await base()
    .order('home_rank', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (!ranked.error || !/home_rank/.test(ranked.error.message || '')) return ranked;
  return base().order('created_at', { ascending: false });
}

async function fetchAll() {
  const [{ data: cats, error: catErr }, { data: vs, error: vErr }, { data: items, error: iErr }] = await Promise.all([
    supabase.from('categories').select('*').eq('status', 'active').order('name'),
    fetchPublishedVenues(),
    fetchAllRows(() => supabase.from('venue_items').select('*').order('venue_id').order('sort_order').order('id')),
  ]);
  if (catErr || vErr || iErr) {
    console.error('[venuesData] fetch failed', catErr || vErr || iErr);
    // Still flip loaded + emit — otherwise a real fetch error (bad network,
    // Supabase hiccup) leaves Home's skeleton grid spinning forever instead
    // of settling on the empty state.
    loaded = true;
    emit();
    return;
  }
  const itemsByVenue = {};
  (items || []).forEach((i) => {
    (itemsByVenue[i.venue_id] ||= []).push(i);
  });
  venues = (vs || []).map((v) => normalizeVenue(v, itemsByVenue));
  categories = sortCategories(cats || []);
  loaded = true;
  emit();
}

fetchAll();

// Mobile browsers (and some desktop ones) can restore a page from the
// back/forward cache instead of re-running the app — pressing Back after
// leaving Home very soon after it first mounted could freeze it mid-fetch,
// with venues still empty, and bfcache would then keep handing back that
// same empty snapshot on every later Back press, since nothing normally
// re-renders a bfcached page. Forcing a refetch on restore (which calls
// emit(), waking up every useSyncExternalStore subscriber) fixes that.
if (typeof window !== 'undefined') {
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) fetchAll();
  });
}

export function getVenues() {
  return venues;
}
export function getPublishedVenues() {
  return venues;
}
export function getVenueById(id) {
  return venues.find((v) => v.id === id);
}
// Order of the category tabs in the nav. Anything not listed (a category
// added later) comes after these, alphabetically.
const CATEGORY_ORDER = [/^restaurant/i, /^lounge/i, /^beach/i, /^cinema/i, /^experience/i, /^hotel/i];
function categoryRank(name) {
  const i = CATEGORY_ORDER.findIndex((re) => re.test(String(name || '').trim()));
  return i === -1 ? CATEGORY_ORDER.length : i;
}
function sortCategories(list) {
  return [...list].sort((a, b) => categoryRank(a.name) - categoryRank(b.name) || String(a.name).localeCompare(String(b.name)));
}

export function getCategories() {
  return categories;
}
export function getActiveCategoryNames() {
  return ['All', ...categories.map((c) => c.name)];
}
export function isVenuesLoaded() {
  return loaded;
}
export function filterVenues({ tab = 'All', query = '', location = '', maxBudget = null } = {}) {
  return venues.filter((v) => {
    if (tab !== 'All' && v.tab !== tab) return false;
    if (query) {
      const q = query.toLowerCase();
      const hay = `${v.name} ${v.category} ${v.location} ${v.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (location && !v.location.toLowerCase().includes(location.toLowerCase())) return false;
    if (maxBudget && v.fromPrice > maxBudget) return false;
    return true;
  });
}

function useStoreValue(getter) {
  return useSyncExternalStore(subscribe, getter, getter);
}
export const useVenuesStore = () => useStoreValue(getVenues);
export const useCategoriesStore = () => useStoreValue(getCategories);
export const useVenuesLoadedStore = () => useStoreValue(isVenuesLoaded);
