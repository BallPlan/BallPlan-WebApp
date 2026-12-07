import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Star,
  Download,
  ShoppingBag,
  UtensilsCrossed,
  Ticket,
  MapPin,
  Sparkles,
  Play,
  Loader2,
  Info,
  Users,
  Wallet,
  LayoutGrid,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Navigation,
  ExternalLink,
  SearchX,
} from 'lucide-react';
import { getPublishedVenues, useVenuesStore, useVenuesLoadedStore } from '../lib/venuesData';
import ImageWithFallback from '../components/ImageWithFallback';
import Lightbox from '../components/Lightbox';
import QuantityStepper from '../components/QuantityStepper';
import BackButton from '../components/BackButton';
import { formatNaira, formatItemPrice, formatFromPrice } from '../utils/currency';
import { openDirections } from '../utils/maps';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { downloadPlanPdf } from '../utils/generatePlanPdf';
import { reportPlanDownloaded } from '../lib/analytics';
import { itemLabels } from '../utils/itemLabels';
import SwapOrder from '../components/SwapOrder';
import { coverImage } from '../utils/coverImage';
import { fitPlan, closestPlan, percentFees, feeAmount } from '../utils/planBudget';

// Picks up to `limit` venues from `list`, cycling through `categories` one
// at a time (Restaurant, then Beach, then Restaurant, ...) instead of just
// taking the first `limit` in list order. venues is sorted newest-first, so
// with multiple categories selected, whichever one had the most *recent*
// venues could fill the whole slice before an older category ever got a
// turn — e.g. selecting Restaurants alongside a newer category would come
// back with only that other category, never a restaurant, even though
// plenty matched. A category with a single-element `categories` just
// returns the first `limit` as before.
function distributeAcrossCategories(list, categories, limit) {
  if (categories.length <= 1) return list.slice(0, limit);

  const byCategory = new Map(categories.map((c) => [c, []]));
  list.forEach((v) => byCategory.get(v.tab)?.push(v));

  const result = [];
  let addedThisPass = true;
  while (result.length < limit && addedThisPass) {
    addedThisPass = false;
    for (const cat of categories) {
      const bucket = byCategory.get(cat);
      if (bucket.length) {
        result.push(bucket.shift());
        addedThisPass = true;
        if (result.length >= limit) break;
      }
    }
  }
  return result;
}

// Returns { matches, plans, tier }. tier tells the UI whether these
// results actually satisfy what the user asked for, or are a fallback, so
// the page can be honest about it instead of always claiming a "match".
// An exact match is a venue whose starting plan for the group (fees like
// VAT included) fits the budget; plans holds that plan per venue id. When
// nothing fits, category/location take priority over price: we fall back
// to venues that still match what was picked, ranked by how close their
// price is to the stated budget (not just the cheapest ones).
function pickMatches({ max, location, category, people }, venues) {
  const categories = [].concat(category || []).filter(Boolean);
  const locations = [].concat(location || []).filter(Boolean);

  const matchesPreferences = (v) => {
    if (categories.length && !categories.includes(v.tab)) return false;
    if (locations.length && !locations.some((loc) => v.location.toLowerCase().includes(loc.toLowerCase()))) return false;
    return true;
  };
  const byClosenessToBudget = (a, b) => Math.abs(a.fromPrice - max) - Math.abs(b.fromPrice - max);
  const byRatingDesc = (a, b) => (b.rating || 0) - (a.rating || 0);

  const plans = {};
  const exactAll = venues
    .filter((v) => v.fromPrice <= max && matchesPreferences(v))
    .filter((v) => {
      const plan = fitPlan(v, people, max);
      if (plan) plans[v.id] = plan;
      return Boolean(plan);
    })
    .sort(byRatingDesc);
  const exact = distributeAcrossCategories(exactAll, categories, 6);
  if (exact.length) return { matches: exact, plans, tier: 'exact' };

  const withClosestPlans = (list) => {
    list.forEach((v) => {
      plans[v.id] = closestPlan(v, people, max);
    });
    return list;
  };

  const preferenceOnlyAll = venues.filter(matchesPreferences).sort(byClosenessToBudget);
  const preferenceOnly = distributeAcrossCategories(preferenceOnlyAll, categories, 6);
  if (preferenceOnly.length) return { matches: withClosestPlans(preferenceOnly), plans, tier: 'preference' };

  const closest = [...venues].sort(byClosenessToBudget).slice(0, 4);
  return { matches: withClosestPlans(closest), plans, tier: 'suggestions' };
}

export default function PlanResult() {
  const location = useLocation();
  const navigate = useNavigate();
  const { addItem } = useCart();
  const { user } = useAuth();
  const { notify } = useToast();
  const [downloading, setDownloading] = useState(false);
  const venuesSnapshot = useVenuesStore();
  const venuesLoaded = useVenuesLoadedStore();

  const params = location.state;

  const { matches, plans, tier } = useMemo(
    () => (params ? pickMatches(params, getPublishedVenues()) : { matches: [], plans: {}, tier: 'exact' }),
    [params, venuesSnapshot],
  );
  const [pageIndex, setPageIndex] = useState(0);
  const [selections, setSelections] = useState({});
  const [lightboxIndex, setLightboxIndex] = useState(null);

  useEffect(() => {
    if (!params) {
      navigate('/plan-outing/ballplan', { replace: true });
    }
  }, [params, navigate]);

  useEffect(() => {
    setSelections(plans);
    setPageIndex(0);
  }, [plans]);

  useEffect(() => {
    setLightboxIndex(null);
  }, [pageIndex]);

  if (!params) return null;


  if (!venuesLoaded) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="h-40 animate-pulse rounded-3xl bg-ink/5 dark:bg-white/5" />
        <div className="h-16 animate-pulse rounded-2xl bg-ink/5 dark:bg-white/5" />
        <div className="h-96 animate-pulse rounded-3xl bg-ink/5 dark:bg-white/5" />
      </div>
    );
  }

  if (matches.length === 0) {
    return (
      <div className="mx-auto max-w-md py-20 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand/10 text-brand">
          <SearchX size={28} />
        </span>
        <p className="font-display mt-5 text-2xl font-bold text-ink dark:text-white">No places fit this plan</p>
        <p className="mt-2 text-sm text-ink/55 dark:text-white/55">Try a bigger budget, fewer people, or another location.</p>
        <button
          onClick={() => navigate('/plan-outing/ballplan')}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-bold text-white shadow-soft transition hover:bg-brand-dark"
        >
          <SlidersHorizontal size={15} /> Change my plan
        </button>
      </div>
    );
  }

  const venue = matches[pageIndex] || matches[0];
  const labels = itemLabels(venue);
  // plans covers the first render, before the effect copies them in.
  const selectionFor = (v) => selections[v.id] || plans[v.id] || { menu: [], activities: [] };
  const venueSelection = selectionFor(venue);

  const updateQty = (kind, itemId, qty) => {
    setSelections((prev) => ({
      ...prev,
      [venue.id]: {
        ...venueSelection,
        [kind]: venueSelection[kind].map((s) => (s.itemId === itemId ? { ...s, qty } : s)),
      },
    }));
  };

  const { selectedMenu, selectedActivities, allSelected, subtotal, fees, fee, total } = planCost(venue, venueSelection);
  const totalItemsCount = allSelected.reduce((sum, i) => sum + i.qty, 0);
  const savings = params.max - total;
  const feesNote = fee > 0 ? fees.map((f) => `${f.label} ${f.percent}%`).join(' + ') : undefined;
  const people = Number(params.people) || 0;
  const locations = [].concat(params.location || []).filter(Boolean);
  const categories = [].concat(params.category || []).filter(Boolean);
  const goTo = (i) => setPageIndex((i + matches.length) % matches.length);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const sections = [
        {
          key: venue.name,
          items: allSelected.map((item) => ({
            name: item.name,
            venueId: venue.id,
            venueName: venue.name,
            location: venue.location,
            address: venue.address,
            phone: venue.phone,
            image: item.image,
            unitPrice: item.price,
            qty: item.qty,
            kind: item.kind,
          })),
          subtotal,
          count: totalItemsCount,
        },
      ];
      await downloadPlanPdf({
        sections,
        groupLabel: 'Venue',
        totalItems: totalItemsCount,
        totalPrice: total,
        preparedFor: user?.email,
        budget: params.max,
        feesNote,
      });
      console.log('[plan-result] downloaded PDF plan for', venue.name);
      reportPlanDownloaded({ venues: 1, items: totalItemsCount, total });
      notify('Your plan has been downloaded.', 'success');
    } catch (err) {
      console.error('[plan-result] failed to generate PDF', err);
      notify('Could not generate your PDF. Please try again.', 'warning');
    } finally {
      setDownloading(false);
    }
  };

  const handleAddToCart = () => {
    allSelected.forEach((item) => {
      for (let i = 0; i < item.qty; i += 1) addItem(venue, item, item.kind === 'menu' ? 'menu' : 'activity');
    });
    notify(`Added ${venue.name} to your plan.`, 'success');
  };

  const headline =
    tier === 'exact' ? (
      <>
        We found <span className="text-brand-light">{matches.length}</span> place{matches.length > 1 ? 's' : ''} within your budget
      </>
    ) : (
      "We couldn't find an exact match"
    );

  return (
    <div className="mx-auto max-w-2xl pb-6">
      {/* Summary */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-ink via-[#2a1a10] to-brand-dark p-5 text-white shadow-card-hover sm:p-6"
      >
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-10 h-48 w-48 rounded-full bg-brand-light/20 blur-3xl" />

        <div className="relative flex items-center justify-between gap-3">
          <BackButton className="!bg-white/10 !text-white backdrop-blur hover:!bg-white/20" />
          <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white/85 backdrop-blur">
            <Sparkles size={13} className="text-brand-light" /> BallPlan AI
          </span>
        </div>

        <h1 className="font-display relative mt-5 text-2xl font-extrabold leading-tight sm:text-3xl">{headline}</h1>
        <p className="relative mt-1.5 text-sm text-white/60">
          {tier === 'exact'
            ? `Each plan below${matches.some((m) => percentFees(m).length) ? ', taxes included,' : ''} comes to ${formatNaira(params.max)} or less.`
            : 'Here are the closest options to what you asked for.'}
        </p>

        <div className="relative mt-4 flex flex-wrap gap-2">
          <SummaryChip icon={Wallet}>{formatNaira(params.max)}</SummaryChip>
          {people > 0 && (
            <SummaryChip icon={Users}>
              {people} {people === 1 ? 'person' : 'people'}
            </SummaryChip>
          )}
          {locations.length > 0 && <SummaryChip icon={MapPin}>{locations.join(', ')}</SummaryChip>}
          {categories.length > 0 && <SummaryChip icon={LayoutGrid}>{categories.join(', ')}</SummaryChip>}
          <button
            onClick={() => navigate('/plan-outing/ballplan')}
            className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-ink transition hover:bg-cream"
          >
            <SlidersHorizontal size={13} /> Edit
          </button>
        </div>
      </motion.div>

      {tier !== 'exact' && (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-amber-50 px-4 py-3.5 text-sm text-amber-800 ring-1 ring-amber-200/60 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20">
          <Info size={16} className="mt-0.5 shrink-0" />
          <p>
            {tier === 'preference'
              ? 'Nothing fits your budget exactly, so here are places in your chosen category and location closest to it instead.'
              : 'Nothing matched your budget or preferences, so here are our closest suggestions instead. They may not fit what you asked for.'}
          </p>
        </div>
      )}

      {/* Venue switcher */}
      {matches.length > 1 && (
        <div className="scrollbar-none -mx-4 mt-5 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          {matches.map((m, i) => {
            const active = i === pageIndex;
            const mTotal = planCost(m, selectionFor(m)).total;
            return (
              <button
                key={m.id}
                onClick={() => setPageIndex(i)}
                className={`flex shrink-0 snap-start items-center gap-2.5 rounded-2xl p-1.5 pr-4 text-left transition ${
                  active
                    ? 'bg-white shadow-card ring-2 ring-brand dark:bg-[#1c1c1e]'
                    : 'bg-white/70 ring-1 ring-ink/5 hover:bg-white dark:bg-white/5 dark:ring-white/10 dark:hover:bg-white/10'
                }`}
              >
                <ImageWithFallback src={coverImage(m)} seed={m.id} alt="" className="h-11 w-11 rounded-xl object-cover" />
                <span className="min-w-0">
                  <span className={`block max-w-[9rem] truncate text-sm font-bold ${active ? 'text-ink dark:text-white' : 'text-ink/70 dark:text-white/70'}`}>
                    {m.name}
                  </span>
                  <span className={`block text-xs font-semibold ${active ? 'text-brand' : 'text-ink/45 dark:text-white/45'}`}>{formatNaira(mTotal)}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={venue.id}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.25 }}
          className="mt-5 overflow-hidden rounded-3xl bg-white shadow-card-hover ring-1 ring-ink/5 dark:bg-[#1c1c1e] dark:ring-white/10"
        >
          {/* Cover */}
          <div className="relative">
            <div className="aspect-[16/10] cursor-pointer sm:aspect-[16/9]" onClick={() => setLightboxIndex(0)}>
              <ImageWithFallback src={coverImage(venue)} seed={venue.id} alt={venue.name} className="h-full w-full object-cover" />
            </div>
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/20" />

            {venue.hasVideo && (
              <button
                onClick={() => notify(`Playing a walkthrough video of ${venue.name}...`, 'info')}
                className="absolute left-1/2 top-[42%] flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/25 text-white backdrop-blur-md transition hover:scale-110 hover:bg-white/35"
                aria-label="Play video"
              >
                <span className="absolute inset-0 animate-pulse-ring rounded-full bg-white/40" />
                <Play size={22} className="relative fill-white" />
              </button>
            )}

            <div className="absolute inset-x-4 top-4 flex items-center justify-between gap-2">
              <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-ink shadow backdrop-blur">{venue.category}</span>
              <div className="flex items-center gap-2">
                {matches.length > 1 && (
                  <span className="rounded-full bg-black/40 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">
                    {pageIndex + 1} / {matches.length}
                  </span>
                )}
                <span className="flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-ink shadow backdrop-blur">
                  <Star size={13} className="fill-amber-400 text-amber-400" /> {(venue.rating || 0).toFixed(1)}
                </span>
              </div>
            </div>

            {matches.length > 1 && (
              <>
                <button
                  onClick={() => goTo(pageIndex - 1)}
                  aria-label="Previous place"
                  className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-ink shadow backdrop-blur transition hover:bg-white"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  onClick={() => goTo(pageIndex + 1)}
                  aria-label="Next place"
                  className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-ink shadow backdrop-blur transition hover:bg-white"
                >
                  <ChevronRight size={18} />
                </button>
              </>
            )}

            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 sm:p-5">
              <div className="pointer-events-none min-w-0">
                <h2 className="font-display truncate text-2xl font-extrabold text-white drop-shadow-sm sm:text-3xl">{venue.name}</h2>
                <p className="mt-0.5 flex items-center gap-1 text-sm text-white/85">
                  <MapPin size={13} className="shrink-0" /> <span className="truncate">{venue.location}</span>
                </p>
              </div>
              {venue.gallery.length > 1 && (
                <div className="flex shrink-0 gap-1.5">
                  {venue.gallery.slice(0, 3).map((src, i) => (
                    <button
                      key={i}
                      onClick={() => setLightboxIndex(i)}
                      className="relative h-10 w-10 overflow-hidden rounded-lg border-2 border-white/80 shadow transition hover:scale-110"
                    >
                      <ImageWithFallback src={src} seed={`${venue.id}-${i}`} alt="" className="h-full w-full object-cover" />
                      {i === 2 && venue.gallery.length > 3 && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-[10px] font-bold text-white">
                          +{venue.gallery.length - 2}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="p-5 sm:p-6">
            {venue.description && (
              <p className="line-clamp-3 text-sm leading-relaxed text-ink/60 dark:text-white/60">{venue.description}</p>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={() => openDirections(venue.address)}
                className="flex items-center gap-1.5 rounded-full bg-brand/10 px-3.5 py-2 text-xs font-bold text-brand transition hover:bg-brand hover:text-white"
              >
                <Navigation size={13} /> Directions
              </button>
              <button
                onClick={() => navigate(`/details/${venue.id}`)}
                className="flex items-center gap-1.5 rounded-full bg-ink/5 px-3.5 py-2 text-xs font-bold text-ink transition hover:bg-ink hover:text-white dark:bg-white/10 dark:text-white dark:hover:bg-white dark:hover:text-ink"
              >
                <ExternalLink size={13} /> View place
              </button>
              <span className="flex items-center rounded-full px-1 text-xs text-ink/45 dark:text-white/45">
                from&nbsp;<span className="font-bold text-ink/70 dark:text-white/70">{formatFromPrice(venue)}</span>
              </span>
            </div>

            {/* Plan */}
            <div className="mt-6 flex items-center justify-between gap-3">
              <h3 className="font-display text-xl font-bold text-ink dark:text-white">Your plan</h3>
              {people > 0 && allSelected.length > 0 && (
                <span className="flex items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1 text-xs font-bold text-brand">
                  <Users size={13} /> For {people} {people === 1 ? 'person' : 'people'}
                </span>
              )}
            </div>
            {people > 0 && allSelected.length > 0 && (
              <p className="mt-1 text-xs text-ink/45 dark:text-white/45">One of each per person. Change the quantities to suit you.</p>
            )}

            <SwapOrder swap={labels.activitiesFirst}>
              {selectedMenu.length > 0 && (
                <PlanGroup icon={UtensilsCrossed} tone="bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400" title={labels.menu}>
                  {selectedMenu.map((item) => (
                    <ItemRow key={item.id} item={item} onChangeQty={(qty) => updateQty('menu', item.id, qty)} />
                  ))}
                </PlanGroup>
              )}
              {selectedActivities.length > 0 && (
                <PlanGroup icon={Ticket} tone="bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400" title={labels.activities}>
                  {selectedActivities.map((item) => (
                    <ItemRow key={item.id} item={item} onChangeQty={(qty) => updateQty('activities', item.id, qty)} />
                  ))}
                </PlanGroup>
              )}
            </SwapOrder>

            {/* Budget */}
            <div className="mt-6 rounded-2xl bg-cream p-4 dark:bg-white/5 sm:p-5">
              <div className="space-y-1.5 text-sm">
                <Row label={`Subtotal · ${totalItemsCount} item${totalItemsCount === 1 ? '' : 's'}`} value={formatNaira(subtotal)} />
                {fee > 0 &&
                  fees.map((f) => (
                    <Row key={f.label} label={`${f.label} (${f.percent}%)`} value={formatNaira(Math.round((subtotal * f.percent) / 100))} />
                  ))}
              </div>
              <div className="mt-3 flex items-end justify-between border-t border-ink/10 pt-3 dark:border-white/10">
                <span className="text-sm font-semibold text-ink/60 dark:text-white/60">Total</span>
                <motion.span
                  key={total}
                  initial={{ scale: 0.92, opacity: 0.6 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="font-display text-2xl font-extrabold text-ink dark:text-white"
                >
                  {formatNaira(total)}
                </motion.span>
              </div>
              <BudgetMeter total={total} budget={params.max} />
              <div className="mt-2 flex items-center justify-between text-xs">
                <span className="text-ink/45 dark:text-white/45">Budget {formatNaira(params.max)}</span>
                <span className={`font-bold ${savings >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
                  {savings >= 0 ? `${formatNaira(savings)} left` : `${formatNaira(-savings)} over budget`}
                </span>
              </div>
            </div>
            <p className="mt-2 text-center text-[11px] text-ink/35 dark:text-white/35">Prices are 98% accurate and may change at the venue.</p>

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <motion.button
                whileTap={{ scale: 0.98 }}
                onClick={handleAddToCart}
                disabled={allSelected.length === 0}
                className="flex flex-1 items-center justify-center gap-2 rounded-full border-2 border-brand py-3.5 text-sm font-bold text-brand transition hover:bg-brand hover:text-white disabled:opacity-50"
              >
                <ShoppingBag size={16} /> Add to My Plan
              </motion.button>
              <motion.button
                whileTap={{ scale: downloading ? 1 : 0.98 }}
                onClick={handleDownload}
                disabled={downloading || allSelected.length === 0}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-brand to-brand-dark py-3.5 text-sm font-bold text-white shadow-soft transition hover:brightness-105 disabled:opacity-70"
              >
                {downloading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Preparing...
                  </>
                ) : (
                  <>
                    <Download size={16} /> Download plan
                  </>
                )}
              </motion.button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      <Lightbox images={venue.gallery} index={lightboxIndex} onClose={() => setLightboxIndex(null)} onChange={setLightboxIndex} />
    </div>
  );
}

// The chosen items for a venue and what they cost, fees included.
function planCost(venue, selection) {
  const resolve = (kind) => {
    const pool = kind === 'menu' ? venue.menu : venue.activities;
    return (selection[kind] || [])
      .map((s) => {
        const found = pool.find((p) => p.id === s.itemId);
        return found ? { ...found, qty: s.qty, kind } : null;
      })
      .filter((i) => i && i.qty > 0);
  };
  const selectedMenu = resolve('menu');
  const selectedActivities = resolve('activities');
  const allSelected = [...selectedMenu, ...selectedActivities];
  const subtotal = allSelected.reduce((sum, i) => sum + (Number(i.price) || 0) * i.qty, 0);
  const fees = percentFees(venue);
  const fee = feeAmount(subtotal, fees);
  return { selectedMenu, selectedActivities, allSelected, subtotal, fees, fee, total: subtotal + fee };
}

function SummaryChip({ icon: Icon, children }) {
  return (
    <span className="flex max-w-full items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/90 ring-1 ring-white/10 backdrop-blur">
      <Icon size={13} className="shrink-0 text-brand-light" />
      <span className="truncate">{children}</span>
    </span>
  );
}

function PlanGroup({ icon: Icon, tone, title, children }) {
  return (
    <div className="mt-5">
      <div className="mb-2.5 flex items-center gap-2">
        <span className={`flex h-6 w-6 items-center justify-center rounded-full ${tone}`}>
          <Icon size={12} />
        </span>
        <h4 className="text-xs font-bold uppercase tracking-wider text-ink/45 dark:text-white/45">{title}</h4>
      </div>
      <div className="space-y-2.5">{children}</div>
    </div>
  );
}

function ItemRow({ item, onChangeQty }) {
  return (
    <motion.div
      layout
      className="flex items-center gap-3 rounded-2xl bg-white p-2.5 ring-1 ring-ink/[0.07] transition-shadow hover:shadow-card dark:bg-white/[0.03] dark:ring-white/10 sm:gap-4 sm:p-3"
    >
      <ImageWithFallback src={item.image} seed={item.id} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-ink dark:text-white">{item.name}</p>
        {item.desc ? (
          <p className="truncate text-xs text-ink/45 dark:text-white/45">{item.desc}</p>
        ) : (
          <p className="text-xs text-ink/45 dark:text-white/45">{formatItemPrice(item.price)} each</p>
        )}
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <QuantityStepper value={item.qty} onChange={onChangeQty} min={0} size="sm" />
          <span className="shrink-0 text-sm font-extrabold text-brand">{formatItemPrice(item.price * item.qty)}</span>
        </div>
      </div>
    </motion.div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3 text-ink/60 dark:text-white/60">
      <span className="truncate">{label}</span>
      <span className="font-semibold text-ink/80 dark:text-white/80">{value}</span>
    </div>
  );
}

function BudgetMeter({ total, budget }) {
  const pct = budget > 0 ? Math.min(100, (total / budget) * 100) : 0;
  const over = total > budget;
  return (
    <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-ink/10 dark:bg-white/10">
      <motion.div
        initial={false}
        animate={{ width: `${pct}%` }}
        transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        className={`h-full rounded-full ${over ? 'bg-gradient-to-r from-red-400 to-red-500' : 'bg-gradient-to-r from-emerald-400 to-emerald-500'}`}
      />
    </div>
  );
}
