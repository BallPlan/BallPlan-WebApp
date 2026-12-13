import { useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import { Wallet, X } from 'lucide-react';
import CategoryTabs from '../components/CategoryTabs';
import VenueCard from '../components/VenueCard';
import VenueCardSkeleton from '../components/VenueCardSkeleton';
import { useVenuesStore, useVenuesLoadedStore, getPublishedVenues } from '../lib/venuesData';
import { formatNaira } from '../utils/currency';
import { useBudget } from '../context/BudgetContext';
import { useCart } from '../context/CartContext';
import { STICKY_BAR_CLASS, scrollToListStart } from '../utils/stickyBar';
import { useUrlState } from '../shared/navigation';

export default function Home() {
  // Kept in the address (/?category=Restaurants) so going back from a venue
  // shows the same category, scrolled to where you were.
  const [tab, setTab] = useUrlState('category', 'All');
  const { budget, budgetActive, clearBudget } = useBudget();
  const { totalPrice } = useCart();
  const barRef = useRef(null);
  const listRef = useRef(null);

  // The category bar stays on screen while scrolling; picking a category
  // from further down shows that category's list from the start.
  const pickTab = (next) => {
    setTab(next);
    scrollToListStart(listRef.current, barRef.current);
  };

  const venuesSnapshot = useVenuesStore(); // subscribe so publish/edit/delete in admin re-renders this page live
  const loaded = useVenuesLoadedStore();
  const allVenues = useMemo(() => getPublishedVenues(), [venuesSnapshot]);

  const venues = useMemo(() => {
    if (tab === 'All') return allVenues;
    return allVenues.filter((v) => v.tab === tab);
  }, [allVenues, tab]);

  const remaining = budget != null ? budget - totalPrice : null;

  return (
    <div>
      {budgetActive && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand px-5 py-4 text-white"
        >
          <div className="flex items-center gap-3">
            <Wallet size={20} className="text-white" />
            <div>
              <p className="text-xs text-white/60">Planning with a budget of {formatNaira(budget)}</p>
              <p className="text-sm font-semibold">
                {remaining >= 0 ? `${formatNaira(remaining)} remaining` : `${formatNaira(Math.abs(remaining))} over budget`}
              </p>
            </div>
          </div>
          <button
            onClick={clearBudget}
            className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold transition hover:bg-white/20"
          >
            <X size={13} /> Clear budget
          </button>
        </motion.div>
      )}

      <div ref={barRef} data-tour="categories" className={`${STICKY_BAR_CLASS} -mt-2`}>
        <CategoryTabs active={tab} onChange={pickTab} />
      </div>

      <div ref={listRef} className="mt-4 mb-6">
        <p className="text-sm font-semibold text-brand">Curated for you</p>
        <h1 className="font-display mt-1 text-2xl font-extrabold text-ink dark:text-white sm:text-3xl">What are you in the mood for?</h1>
      </div>

      {!loaded ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <VenueCardSkeleton key={i} compact />
          ))}
        </div>
      ) : venues.length === 0 ? (
        <p className="py-16 text-center text-ink/50 dark:text-white/50">No places found in this category yet.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {venues.map((venue, i) => (
            <div key={venue.id} data-tour={i === 0 ? 'venue' : undefined} className="grid min-w-0">
              <VenueCard venue={venue} index={i} compact />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
