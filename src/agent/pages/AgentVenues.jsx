import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Plus, Star, Eye, FileText, Pencil, EyeOff, Store, ImageOff, ChevronRight } from 'lucide-react';
import ImageWithFallback from '../../components/ImageWithFallback';
import ActionMenu from '../../admin/components/ActionMenu';
import StatCard from '../../admin/components/StatCard';
import { useVenuesStore, getVenues, setVenuePublished } from '../lib/agentData';
import { formatNaira, formatFromPrice } from '../../utils/currency';
import { useToast } from '../../context/ToastContext';
import { useUrlState } from '../../shared/navigation';
import { supabase } from '../lib/supabaseClient';
import { useLostMedia, isLostPhoto } from '../../utils/lostMedia';

export default function AgentVenues() {
  const navigate = useNavigate();
  // Kept in the page address, so going back to this list keeps them.
  const [query, setQuery] = useUrlState('q', '');
  const [status, setStatus] = useUrlState('status', 'All'); // All | Active | Inactive
  const { notify } = useToast();

  const venuesSnapshot = useVenuesStore();
  const venues = useMemo(() => getVenues(), [venuesSnapshot]);
  // Venues with photos lost from storage (utils/lostMedia). Lost menu/
  // activity photos block saving; lost main/gallery photos are only flagged.
  const lost = useLostMedia(supabase);
  const needPhotos = useMemo(
    () =>
      lost
        ? venues
            .map((v) => ({
              ...v,
              lostCount:
                (v.photos_missing || 0) +
                [v.hero, ...(v.gallery || []), ...[...(v.menu || []), ...(v.activities || [])].map((i) => i.image)].filter((u) =>
                  isLostPhoto(lost, u),
                ).length,
            }))
            .filter((v) => v.lostCount > 0)
        : [],
    [venues, lost],
  );

  const filtered = useMemo(
    () =>
      venues.filter(
        (v) =>
          (!query || `${v.name} ${v.location}`.toLowerCase().includes(query.toLowerCase())) &&
          (status === 'All' || (v.published === false ? 'Inactive' : 'Active') === status),
      ),
    [venues, query, status],
  );

  const handleTogglePublish = async (venue) => {
    try {
      await setVenuePublished(venue.id, venue.published === false);
      notify(`${venue.name} is now ${venue.published === false ? 'published' : 'unpublished'}.`, 'success');
    } catch {
      notify('Could not update this venue.', 'warning');
    }
  };

  const activeCount = venues.filter((v) => v.published !== false).length;
  const totalViews = venues.reduce((sum, v) => sum + (v.viewsCount || 0), 0);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink dark:text-white">Your Venues</h1>
          <p className="mt-1 text-sm text-ink/50 dark:text-white/50">
            {venues.length} venue{venues.length === 1 ? '' : 's'} posted by you.
          </p>
        </div>
        <Link
          to="/venues/new"
          className="flex items-center gap-2 rounded-full bg-brand px-4 py-2.5 text-sm font-bold text-white shadow-soft transition hover:bg-brand-dark"
        >
          <Plus size={16} /> Add Venue
        </Link>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-4 sm:max-w-lg">
        <StatCard label="Total" value={venues.length} icon={Store} tone="brand" />
        <StatCard label="Active" value={activeCount} icon={Eye} tone="emerald" />
        <StatCard label="Total Views" value={totalViews.toLocaleString()} icon={Eye} tone="sky" />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search
            size={15}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/35 dark:text-white/35"
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your venues..."
            className="w-full rounded-full bg-white py-2.5 pl-9 pr-4 text-sm shadow-card outline-none transition focus:ring-2 focus:ring-brand/20 dark:bg-[#1a1b20] dark:text-white"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter by status"
          className="rounded-full bg-white px-4 py-2.5 text-sm shadow-card outline-none dark:bg-[#1a1b20] dark:text-white"
        >
          <option value="All">All statuses</option>
          <option value="Active">Active (published)</option>
          <option value="Inactive">Inactive (unpublished)</option>
        </select>
      </div>

      {/* Venues whose photos were lost (deleted from storage) and need new ones. */}
      {needPhotos.length > 0 && (
        <div className="mt-5 rounded-2xl bg-red-50 p-4 ring-1 ring-red-100 dark:bg-red-500/10 dark:ring-red-500/20">
          <p className="flex items-center gap-2 text-sm font-bold text-red-700 dark:text-red-300">
            <ImageOff size={16} /> {needPhotos.length} of your venue{needPhotos.length === 1 ? ' needs' : 's need'} new photos
          </p>
          <p className="mt-1 text-xs text-red-700/80 dark:text-red-300/80">
            Some photos were lost from our storage. Open each venue: the lost photos are outlined in red. Menu/activity photos
            must be replaced before you can save; please replace main/gallery photos too when you can.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {needPhotos.map((v) => (
              <button
                key={v.id}
                onClick={() => navigate(`/venues/${v.id}/edit`)}
                className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-ink shadow-sm transition hover:bg-brand hover:text-white dark:bg-white/10 dark:text-white"
              >
                {v.name} · {v.lostCount} <ChevronRight size={12} />
              </button>
            ))}
          </div>
        </div>
      )}

      {filtered.length === 0 && (
        <p className="py-16 text-center text-sm text-ink/40 dark:text-white/40">
          {venues.length === 0 ? "You haven't posted any venues yet." : 'No venues match your search or filter.'}
        </p>
      )}

      {filtered.length > 0 && (
        <div className="mt-5 overflow-hidden rounded-2xl bg-white shadow-card dark:bg-[#1a1b20]">
          <div className="hidden grid-cols-[2.2fr_0.9fr_0.7fr_0.9fr_0.8fr_0.6fr] gap-3 border-b border-ink/8 px-4 py-3 text-xs font-bold uppercase tracking-wide text-ink/40 dark:border-white/10 dark:text-white/40 lg:grid">
            <span>Name</span>
            <span>From Price</span>
            <span>Views</span>
            <span>Date Posted</span>
            <span>Status</span>
            <span className="text-right">Actions</span>
          </div>
          <div className="divide-y divide-ink/5 dark:divide-white/5">
            {filtered.map((venue) => (
              <div
                key={venue.id}
                className="grid grid-cols-1 gap-3 px-4 py-3.5 lg:grid-cols-[2.2fr_0.9fr_0.7fr_0.9fr_0.8fr_0.6fr] lg:items-center"
              >
                <button
                  onClick={() => navigate(`/venues/${venue.id}/edit`)}
                  className="flex min-w-0 items-center gap-3 text-left"
                >
                  <ImageWithFallback
                    src={venue.hero}
                    seed={venue.id}
                    alt={venue.name}
                    className="h-11 w-11 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink hover:text-brand dark:text-white">{venue.name}</p>
                    <p className="flex items-center gap-1 truncate text-xs text-ink/40 dark:text-white/40">
                      <Star size={11} className="fill-amber-400 text-amber-400" /> {venue.rating.toFixed(1)} · {venue.location}
                    </p>
                  </div>
                </button>
                <span className="text-sm font-bold text-brand">{formatFromPrice(venue)}</span>
                <span className="flex items-center gap-1 text-sm text-ink/60 dark:text-white/60">
                  <Eye size={13} className="text-ink/35 dark:text-white/35" /> {venue.viewsCount ?? 0}
                </span>
                <span className="text-sm text-ink/60 dark:text-white/60">
                  {venue.createdAt
                    ? new Date(venue.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                    : '—'}
                </span>
                <span
                  className={`w-fit rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    venue.published === false
                      ? 'bg-ink/8 text-ink/50 dark:bg-white/10 dark:text-white/50'
                      : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                  }`}
                >
                  {venue.published === false ? 'Inactive' : 'Active'}
                </span>
                <div className="flex justify-end">
                  <ActionMenu
                    items={[
                      { label: 'View details', icon: FileText, onClick: () => navigate(`/venues/${venue.id}`) },
                      { label: 'Edit', icon: Pencil, onClick: () => navigate(`/venues/${venue.id}/edit`) },
                      {
                        label: venue.published === false ? 'Publish' : 'Unpublish',
                        icon: venue.published === false ? Eye : EyeOff,
                        onClick: () => handleTogglePublish(venue),
                      },
                    ]}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
