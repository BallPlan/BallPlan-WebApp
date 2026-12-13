import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Reorder, useDragControls } from 'framer-motion';
import { GripVertical, ChevronUp, ChevronDown, ArrowUpToLine, ArrowDownToLine, Save, RotateCcw, Loader2, ListOrdered } from 'lucide-react';
import ImageWithFallback from '../../components/ImageWithFallback';
import { coverImage } from '../../utils/coverImage';
import {
  useVenuesStore,
  getVenues,
  useCategoriesStore,
  getActiveCategoryNames,
  homeOrdered,
  saveHomeOrder,
} from '../lib/venuesData';
import { useToast } from '../../context/ToastContext';
import { useUrlState } from '../../shared/navigation';

// "Venue order" (admin and support): the order of published venues on the
// customer Home page. Drag a venue by its handle (mouse or finger), use the
// arrows, or type a position; then Save. With a category picked, only that
// category's venues move, among the places they already hold, so the other
// categories keep their order (Home's category tabs show the same order).

// Puts `subset` (a reordered slice of `order`) back into the places those
// venues held in the full order.
function mergeSubset(order, subset) {
  const inSubset = new Set(subset);
  let k = 0;
  return order.map((id) => (inSubset.has(id) ? subset[k++] : id));
}

function moveTo(list, from, to) {
  const next = [...list];
  const [id] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, id);
  return next;
}

function PositionInput({ position, max, onMove }) {
  const [value, setValue] = useState(String(position));
  useEffect(() => setValue(String(position)), [position]);
  const commit = () => {
    const n = Math.round(Number(value));
    if (Number.isFinite(n) && n >= 1 && n <= max && n !== position) onMove(n - 1);
    else setValue(String(position));
  };
  return (
    <input
      value={value}
      onChange={(e) => setValue(e.target.value.replace(/[^0-9]/g, ''))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setValue(String(position));
          e.currentTarget.blur();
        }
      }}
      onFocus={(e) => e.currentTarget.select()}
      inputMode="numeric"
      aria-label={`Position (1 to ${max})`}
      title="Type a position and press Enter"
      className="h-8 w-11 shrink-0 rounded-lg border border-ink/12 bg-white text-center text-sm font-bold text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 dark:border-white/15 dark:bg-[#111217] dark:text-white"
    />
  );
}

const iconBtn =
  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink/50 transition hover:bg-ink/5 hover:text-ink disabled:pointer-events-none disabled:opacity-25 dark:text-white/50 dark:hover:bg-white/10 dark:hover:text-white';

function VenueRow({ venue, index, count, moved, onMove }) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={venue.id}
      dragListener={false}
      dragControls={controls}
      className="relative list-none"
      whileDrag={{ scale: 1.02, zIndex: 20, boxShadow: '0 12px 30px rgba(0,0,0,0.18)' }}
    >
      <div
        className={`flex items-center gap-2 rounded-2xl bg-white p-2 pr-2.5 shadow-card ring-1 transition-colors dark:bg-[#1a1b20] sm:gap-3 sm:p-2.5 ${
          moved ? 'ring-brand/40' : 'ring-transparent'
        }`}
      >
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            controls.start(e);
          }}
          style={{ touchAction: 'none' }}
          className="flex h-10 w-7 shrink-0 cursor-grab items-center justify-center rounded-lg text-ink/35 hover:bg-ink/5 active:cursor-grabbing dark:text-white/35 dark:hover:bg-white/10"
          aria-label={`Drag ${venue.name}`}
          title="Drag to move"
        >
          <GripVertical size={18} />
        </button>

        <PositionInput position={index + 1} max={count} onMove={(to) => onMove(index, to)} />

        <ImageWithFallback
          src={coverImage(venue)}
          alt=""
          draggable={false}
          className="h-11 w-14 shrink-0 rounded-lg object-cover sm:h-12 sm:w-16"
        />

        <div className="min-w-0 flex-1">
          <Link
            to={`/venues/${venue.id}`}
            className="block truncate text-sm font-bold text-ink hover:text-brand dark:text-white"
            draggable={false}
          >
            {venue.name}
          </Link>
          <p className="truncate text-xs text-ink/45 dark:text-white/45">
            {venue.tab} · {venue.location}
          </p>
        </div>

        <div className="flex shrink-0 items-center">
          <button type="button" className={`${iconBtn} hidden sm:flex`} onClick={() => onMove(index, 0)} disabled={index === 0} aria-label={`Move ${venue.name} to the top`} title="Move to top">
            <ArrowUpToLine size={16} />
          </button>
          <button type="button" className={iconBtn} onClick={() => onMove(index, index - 1)} disabled={index === 0} aria-label={`Move ${venue.name} up`} title="Move up">
            <ChevronUp size={18} />
          </button>
          <button type="button" className={iconBtn} onClick={() => onMove(index, index + 1)} disabled={index === count - 1} aria-label={`Move ${venue.name} down`} title="Move down">
            <ChevronDown size={18} />
          </button>
          <button type="button" className={`${iconBtn} hidden sm:flex`} onClick={() => onMove(index, count - 1)} disabled={index === count - 1} aria-label={`Move ${venue.name} to the bottom`} title="Move to bottom">
            <ArrowDownToLine size={16} />
          </button>
        </div>
      </div>
    </Reorder.Item>
  );
}

export default function VenueOrder() {
  const venuesSnapshot = useVenuesStore();
  const catSnapshot = useCategoriesStore();
  const categories = useMemo(() => getActiveCategoryNames(), [catSnapshot]);
  const [category, setCategory] = useUrlState('category', 'All');
  const { notify } = useToast();

  // The saved order (as customers see it) and the order being edited.
  const saved = useMemo(() => homeOrdered(getVenues()).map((v) => v.id), [venuesSnapshot]);
  const byId = useMemo(() => new Map(getVenues().map((v) => [v.id, v])), [venuesSnapshot]);
  const [order, setOrder] = useState(saved);
  const [saving, setSaving] = useState(false);

  // Venues published/unpublished elsewhere meanwhile: keep the edits, add
  // new ones at the end, drop ones no longer published.
  useEffect(() => {
    setOrder((prev) => {
      const live = new Set(saved);
      const kept = prev.filter((id) => live.has(id));
      const keptSet = new Set(kept);
      return [...kept, ...saved.filter((id) => !keptSet.has(id))];
    });
  }, [saved]);

  const dirty = order.length !== saved.length || order.some((id, i) => id !== saved[i]);
  const savedIndex = useMemo(() => new Map(saved.map((id, i) => [id, i])), [saved]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const visible = useMemo(
    () => (category === 'All' ? order : order.filter((id) => byId.get(id)?.tab === category)),
    [order, category, byId],
  );

  const reorderVisible = (next) => setOrder((prev) => mergeSubset(prev, next));
  const move = (from, to) => reorderVisible(moveTo(visible, from, to));

  const save = async () => {
    setSaving(true);
    try {
      const changed = await saveHomeOrder(order);
      notify(changed ? 'Saved. Home now shows venues in this order.' : 'Saved. Nothing had changed.', 'success');
    } catch (err) {
      notify(`Couldn’t save the order: ${err.message}`, 'warning', 7000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl pb-6">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold text-ink dark:text-white">
        <ListOrdered size={22} className="text-brand" /> Venue order
      </h1>
      <p className="mt-1 max-w-2xl text-sm text-ink/50 dark:text-white/50">
        The order customers see published venues on the Home page: number 1 comes first. Drag a venue by{' '}
        <GripVertical size={13} className="inline align-[-2px]" />, use the arrows, or type a new number. Then press{' '}
        <span className="font-semibold text-ink/70 dark:text-white/70">Save order</span>.
      </p>

      <div className="scrollbar-none -mx-1 mt-5 flex gap-2 overflow-x-auto px-1 pb-1">
        {categories.map((c) => {
          const n = c === 'All' ? order.length : order.filter((id) => byId.get(id)?.tab === c).length;
          const active = c === category;
          return (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
                active
                  ? 'bg-brand text-white shadow-sm'
                  : 'bg-white text-ink/60 shadow-card hover:text-ink dark:bg-[#1a1b20] dark:text-white/60 dark:hover:text-white'
              }`}
            >
              {c} <span className={active ? 'text-white/70' : 'text-ink/35 dark:text-white/35'}>({n})</span>
            </button>
          );
        })}
      </div>
      {category !== 'All' && (
        <p className="mt-2 text-xs text-ink/45 dark:text-white/45">
          Only {category} move here; other categories keep their places. Numbers are the order within {category}.
        </p>
      )}

      {visible.length === 0 ? (
        <p className="py-16 text-center text-sm text-ink/45 dark:text-white/45">No published venues here.</p>
      ) : (
        <Reorder.Group axis="y" values={visible} onReorder={reorderVisible} className="mt-4 space-y-2">
          {visible.map((id, i) => {
            const venue = byId.get(id);
            if (!venue) return null;
            const fullIndex = order.indexOf(id);
            return (
              <VenueRow
                key={id}
                venue={venue}
                index={i}
                count={visible.length}
                moved={savedIndex.get(id) !== fullIndex}
                onMove={move}
              />
            );
          })}
        </Reorder.Group>
      )}

      {dirty && (
        <div className="sticky bottom-3 z-30 mt-4 rounded-2xl bg-white/95 p-3 shadow-card-hover ring-1 ring-brand/20 backdrop-blur dark:bg-[#1e1f24]/95">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <p className="mr-auto text-sm font-semibold text-ink/70 dark:text-white/70">You have unsaved changes to the order.</p>
            <button
              type="button"
              onClick={() => setOrder(saved)}
              disabled={saving}
              className="flex items-center gap-1.5 rounded-full border border-ink/12 px-4 py-2 text-sm font-bold text-ink/70 transition hover:bg-ink/5 disabled:opacity-60 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10"
            >
              <RotateCcw size={15} /> Undo changes
            </button>
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-sm font-bold text-white shadow-soft transition hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              {saving ? 'Saving…' : 'Save order'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
