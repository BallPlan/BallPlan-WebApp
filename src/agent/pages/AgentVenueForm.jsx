import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BackButton, useGoBack } from '../../shared/navigation';
import { motion } from 'framer-motion';
import { Plus, Trash2, ImagePlus, Save, Eye, Loader2, ImageOff } from 'lucide-react';
import { getVenueById, getVenues, addVenue, updateVenue, getCategories, useVenuesStore } from '../lib/agentData';
import { useToast } from '../../context/ToastContext';
import { integerInputProps } from '../../utils/integerInput';
import { formatNaira, parseFeeAmount } from '../../utils/currency';
import NigeriaPhoneInput from '../../components/NigeriaPhoneInput';
import { NIGERIA_STATES, splitLocation, joinLocation } from '../../utils/nigeriaStates';
import { to24Hour, to12Hour } from '../../utils/timeFormat';
import MediaInput from '../../admin/components/MediaInput';
import { supabase } from '../lib/supabaseClient';
import { rankSections, mergeSuggestions } from '../../utils/itemSections';
import SectionInput from '../../components/SectionInput';
import { useActiveUploads } from '../../utils/uploadMedia';
import { useVenueDraft } from '../../utils/useVenueDraft';
import { useLostMedia } from '../../utils/lostMedia';
import { AutosaveStatus, DraftBanners, DraftLoading } from '../../components/VenueDraftNotices';
import ConfirmDialog from '../../admin/components/ConfirmDialog';
import { useAgentAuth } from '../context/AgentAuthContext';
import { validateVenue, arrangeMedia, sectionTooLong, SECTION_TOO_LONG_MSG, LOST_PHOTO_MSG } from '../../admin/lib/venueValidation';
import { itemLabels } from '../../utils/itemLabels';
import { celebrateStreak } from '../lib/streakData';
import SwapOrder from '../../components/SwapOrder';
import AiFillPanel from '../../components/AiFillPanel';
import FindPhotoButton from '../../components/PhotoPicker';
import { cheapestItemPrice as cheapestPrice } from '../../utils/fromPrice';

// Which portal this form runs in; drafts are kept separately per portal.
const PORTAL = 'agent';

const emptyVenue = {
  name: '',
  tab: '',
  category: '',
  location: '',
  state: 'Lagos',
  address: '',
  phone: '',
  rating: '4.5',
  openTime: '9:00 AM',
  closeTime: '10:00 PM',
  description: '',
  fromPrice: '',
  hero: '',
  gallery: [],
  hasVideo: false,
  hasMenu: true,
  hasActivities: false,
  menu: [],
  activities: [],
  hiddenFees: [],
  published: true,
};

// Red note under a field that failed the required-field check on Save.
function FieldError({ msg }) {
  return msg ? <p className="mt-1 text-xs font-semibold text-red-500">{msg}</p> : null;
}

function Field({ label, children, error, required = false }) {
  return (
    <label className="block" data-invalid={error ? '' : undefined}>
      <span className="mb-1.5 block text-xs font-semibold text-ink/50 dark:text-white/50">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </span>
      {children}
      <FieldError msg={error} />
    </label>
  );
}

const inputCls =
  'w-full rounded-xl border border-ink/12 bg-white px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20 dark:border-white/10 dark:bg-[#111217] dark:text-white';

// Red outline for an input that failed the required-field check.
const inv = (error) => (error ? ' border-red-400 ring-2 ring-red-400/20 dark:border-red-500' : '');

function ItemRows({
  title,
  items,
  onChange,
  priceLabel = 'Price',
  suggestedSections = [],
  pastSections = [],
  addLabel = 'Add',
  errors = {},
  listError,
  sectionOptional = false,
  freeAllowed = false,
  venue,
}) {
  // `onChange` takes an updater (list => new list) applied to the *latest*
  // list. Photo uploads finish seconds later; updating a snapshot captured
  // when the upload started would wipe out every row added or edited (and
  // every other upload that finished) in the meantime.
  const sameRow = (item, i) => (it, idx) => (item.id ? it.id === item.id : idx === i);
  const update = (item, i, patch) =>
    onChange((list) => list.map((it, idx) => (sameRow(item, i)(it, idx) ? { ...it, ...patch } : it)));
  const remove = (item, i) => onChange((list) => list.filter((it, idx) => !sameRow(item, i)(it, idx)));
  // Category suggestions, best first: what this list already uses, then
  // what this person used on their other venues, then general defaults.
  const sectionOptions = useMemo(
    () => mergeSuggestions(rankSections([items]), pastSections, suggestedSections),
    [items, pastSections, suggestedSections],
  );
  const add = () =>
    onChange((list) => [
      ...list,
      {
        id: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: '',
        image: '',
        price: '',
        desc: '',
        section: list[list.length - 1]?.section || '',
      },
    ]);

  return (
    <div>
      <h3 className="text-sm font-bold text-ink dark:text-white">{title}</h3>
      <div className="mt-3 space-y-3">
        {items.length === 0 && <p className="text-xs text-ink/35 dark:text-white/35">Nothing added yet.</p>}
        {items.map((item, i) => {
          const e = errors[i] || {};
          return (
            <div
              key={item.id || i}
              data-invalid={Object.keys(e).length ? '' : undefined}
              className={`rounded-xl border p-3 ${
                Object.keys(e).length
                  ? 'border-red-300 bg-red-50/40 dark:border-red-500/50 dark:bg-red-500/5'
                  : 'border-ink/10 dark:border-white/10'
              }`}
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1.5fr_1fr]">
                <input
                  value={item.name}
                  onChange={(e) => update(item, i, { name: e.target.value })}
                  placeholder="Name *"
                  className={`${inputCls}${inv(e.name)}`}
                />
                <input
                  {...integerInputProps(String(item.price ?? ''), (v) => update(item, i, { price: v }))}
                  placeholder={freeAllowed ? `${priceLabel} (₦) * 0 if free` : `${priceLabel} (₦) *`}
                  className={`${inputCls}${inv(e.price)}`}
                />
              </div>
              <FieldError msg={[e.name, e.price].filter(Boolean).join(' · ')} />
              <div className="mt-2">
                <SectionInput
                  value={item.section || ''}
                  onChange={(v) => update(item, i, { section: v })}
                  suggestions={sectionOptions}
                  placeholder={
                    sectionOptional
                      ? 'Category (optional) 1–2 words (e.g. Rides, Tours)'
                      : 'Category * 1–2 words (e.g. Food, Drinks, Rides)'
                  }
                  maxLength={30}
                  aria-label="Category"
                  className={`${inputCls}${inv(e.section || (sectionTooLong(item.section) ? SECTION_TOO_LONG_MSG : ''))}`}
                />
                <FieldError msg={e.section || (sectionTooLong(item.section) ? SECTION_TOO_LONG_MSG : '')} />
              </div>
              <div className="mt-2">
                <MediaInput
                  client={supabase}
                  value={item.image}
                  onChange={(v) => update(item, i, { image: v, photoAuto: false })}
                  placeholder="Image URL *"
                  accept="image/*"
                  invalid={!!e.image}
                />
                <FieldError msg={e.image} />
                <FindPhotoButton client={supabase} item={item} venue={venue} onPick={(url) => update(item, i, { image: url, photoAuto: false })} />
              </div>
              <textarea
                value={item.desc || ''}
                onChange={(e) => update(item, i, { desc: e.target.value })}
                placeholder="Short description (optional)"
                rows={2}
                className={`${inputCls} mt-2 resize-none`}
              />
              {item.cartAddCount != null && (
                <p className="mt-2 text-[11px] text-ink/40 dark:text-white/40">
                  Added to cart {item.cartAddCount} time{item.cartAddCount === 1 ? '' : 's'}
                </p>
              )}
              <button
                type="button"
                onClick={() => remove(item, i)}
                className="mt-2 flex items-center gap-1 text-xs font-semibold text-red-500 hover:underline"
              >
                <Trash2 size={12} /> Remove
              </button>
            </div>
          );
        })}
      </div>
      {listError && (
        <p data-invalid="" className="mt-2 text-xs font-semibold text-red-500">
          {listError}
        </p>
      )}
      <button
        type="button"
        onClick={add}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-brand/30 py-2.5 text-sm font-bold text-brand transition hover:border-brand hover:bg-brand/5 dark:border-brand/40 dark:hover:bg-brand/10"
      >
        <Plus size={15} /> {addLabel}
      </button>
    </div>
  );
}

export default function AgentVenueForm() {
  const { id } = useParams();
  const isEdit = !!id;
  const goBack = useGoBack('/venues');
  const { notify } = useToast();
  const [categories, setCategories] = useState([]);

  const [venue, setVenue] = useState(emptyVenue);
  const labels = itemLabels(venue);
  // Turned on by a Save attempt with required fields missing; each
  // highlight clears as soon as that field is filled in.
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    getCategories().then(setCategories);
  }, []);

  const [saving, setSaving] = useState(false);
  const uploadsInProgress = useActiveUploads();

  // ---- Autosave (utils/useVenueDraft): every change is kept in this
  // browser at once and in the database within ~3 seconds, until the venue
  // is saved. Reloading, closing the tab or signing out loses nothing.
  const { user: authUser } = useAgentAuth();
  const venuesSnapshot = useVenuesStore();
  // The venue as last saved, in form shape (null while still loading).
  // loadedItemIds = the items this form was opened with: saving only ever
  // deletes items from that list that the user removed.
  const saved = useMemo(() => {
    if (!isEdit) return { ...emptyVenue, loadedItemIds: [] };
    const existing = getVenueById(id);
    if (!existing) return null;
    const { area, state } = splitLocation(existing.location);
    return {
      ...emptyVenue,
      ...existing,
      location: area,
      state,
      rating: String(existing.rating),
      fromPrice: String(existing.fromPrice),
      loadedItemIds: [...existing.menu, ...existing.activities].map((i) => i.id),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, id, venuesSnapshot]);
  // Categories this person used on their other venues (menu and
  // activities kept apart), most-used first, then everyone else's.
  const pastSections = useMemo(() => {
    const others = getVenues().filter((v) => v.id !== id);
    const isMine = () => true;
    const mine = others.filter(isMine);
    const rest = others.filter((v) => !isMine(v));
    const pick = (key) =>
      mergeSuggestions(rankSections(mine.map((v) => v[key])), rankSections(rest.map((v) => v[key])));
    return { menu: pick('menu'), activities: pick('activities') };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venuesSnapshot, authUser?.id, id]);
  const draft = useVenueDraft({ client: supabase, userId: authUser?.id, portal: PORTAL, venueId: id, saved, venue, setVenue });
  const [confirmStartOver, setConfirmStartOver] = useState(false);
  const [slowLoad, setSlowLoad] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlowLoad(true), 10000);
    return () => clearTimeout(t);
  }, []);

  const set = (patch) => setVenue((v) => ({ ...v, ...patch }));

  // "From price" is always the cheapest menu/activity item, computed live —
  // never hand-typed, so it can't drift from what's actually on the menu.
  const cheapestItemPrice = useMemo(() => cheapestPrice(venue), [venue]);

  const handleCategoryChange = (name) => {
    const cat = categories.find((c) => c.name === name);
    set({ tab: name, category: cat?.singular || name });
  };

  const handleGalleryChange = (index, value) =>
    setVenue((v) => ({ ...v, gallery: v.gallery.map((g, idx) => (idx === index ? value : g)) }));
  const addGalleryUrl = () => setVenue((v) => ({ ...v, gallery: [...v.gallery, ''] }));
  const removeGalleryUrl = (i) => setVenue((v) => ({ ...v, gallery: v.gallery.filter((_, idx) => idx !== i) }));

  const updateFee = (i, patch) =>
    setVenue((v) => ({ ...v, hiddenFees: v.hiddenFees.map((f, idx) => (idx === i ? { ...f, ...patch } : f)) }));
  const addFee = () => setVenue((v) => ({ ...v, hiddenFees: [...v.hiddenFees, { label: '', amount: '' }] }));
  const removeFee = (i) => setVenue((v) => ({ ...v, hiddenFees: v.hiddenFees.filter((_, idx) => idx !== i) }));

  // Lost photos (deleted from storage) are outlined in red as soon as the
  // form opens. Lost menu/activity photos block saving; lost main/gallery
  // photos are only flagged.
  const lost = useLostMedia(supabase);
  const validation = useMemo(
    () =>
      validateVenue(venue, {
        lost,
        photosToAdd: saved?.photos_missing || 0,
        savedMedia: saved ? [saved.hero, ...(saved.gallery || [])] : [],
      }),
    [venue, lost, saved],
  );
  const err = showErrors ? validation.errors : validation.photoErrors;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving || !draft.ready) return;
    if (uploadsInProgress > 0) {
      notify(
        `Please wait — ${uploadsInProgress} photo/video upload${uploadsInProgress > 1 ? 's are' : ' is'} still in progress.`,
        'warning',
      );
      return;
    }
    if (isEdit && lost === null) {
      notify('Still checking this venue’s photos. Try again in a moment.', 'warning');
      return;
    }
    if (!validation.valid) {
      setShowErrors(true);
      const { summary } = validation;
      const shown = summary.slice(0, 5).join('; ');
      notify(
        `Please complete the highlighted fields: ${shown}${summary.length > 5 ? ` and ${summary.length - 5} more` : ''}.`,
        'warning',
        7000,
      );
      requestAnimationFrame(() =>
        document.querySelector('[data-invalid]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      );
      return;
    }

    const payload = {
      ...venue,
      location: joinLocation(venue.location, venue.state),
      rating: Number(venue.rating) || 0,
      fromPrice: Number(venue.fromPrice) || 0,
      // Main picture is always a photo; a video there moves to the gallery.
      ...arrangeMedia(venue.hero, venue.gallery),
      menu: venue.menu.map((m) => ({ ...m, price: Number(m.price) || 0 })),
      activities: venue.activities.map((a) => ({ ...a, price: Number(a.price) || 0 })),
      hiddenFees: venue.hiddenFees.filter((f) => f.label).map((f) => ({ label: f.label, amount: parseFeeAmount(f.amount) })),
    };

    setSaving(true);
    try {
      if (isEdit) {
        await updateVenue(id, payload);
        notify(`${payload.name} updated.`, 'success');
      } else {
        await addVenue(payload);
        notify(`${payload.name} added.`, 'success');
      }
      draft.clear(); // saved for real: the autosaved copies can go
      celebrateStreak(isEdit ? 'edited' : 'added', payload.name);
      goBack(); // to wherever the form was opened from
    } catch (error) {
      console.error('[VenueForm] save failed', error);
      notify(
        `Could not save this venue${error?.message ? `: ${error.message}` : ''}. Your changes are kept — please try again.`,
        'warning',
        8000,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="mb-6 flex items-center gap-3">
        <BackButton fallback="/venues" />
        <h1 className="text-2xl font-extrabold text-ink dark:text-white">{isEdit ? 'Edit Venue' : 'Add Venue'}</h1>
        {draft.ready && (
          <span className="ml-auto">
            <AutosaveStatus draft={draft} />
          </span>
        )}
      </div>

      <DraftBanners draft={draft} isEdit={isEdit} onStartOver={() => setConfirmStartOver(true)} />
      {(validation.itemPhotoProblems > 0 || validation.venuePhotoProblems > 0) && (
        <div className="mb-5 flex items-start gap-2.5 rounded-2xl bg-red-50 px-4 py-3.5 text-sm text-red-700 ring-1 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/30">
          <ImageOff size={17} className="mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p>Some photos on this venue were lost from our storage. They’re outlined in red below.</p>
            {validation.itemPhotoProblems > 0 && (
              <p>
                <span className="font-bold">
                  {validation.itemPhotoProblems} {labels.menuItem}/{labels.activityItem} photo
                  {validation.itemPhotoProblems === 1 ? ' needs' : 's need'} replacing.
                </span>{' '}
                You can’t save until each one has a new photo.
              </p>
            )}
            {validation.venuePhotoProblems > 0 && (
              <p>
                <span className="font-bold">
                  {validation.venuePhotoProblems} venue photo{validation.venuePhotoProblems === 1 ? '' : 's'} (main or gallery)
                  {validation.venuePhotoProblems === 1 ? ' needs' : ' need'} replacing.
                </span>{' '}
                Please add new ones when you can. This doesn’t stop you saving.
              </p>
            )}
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirmStartOver}
        title={isEdit ? 'Use the last saved version?' : 'Start from scratch?'}
        description={
          isEdit
            ? 'The form will show the venue as it was last saved. What is on screen now is kept as a backup you can bring back with "Restore changes".'
            : 'The form will be cleared. What is on screen now is kept as a backup you can bring back with "Restore changes".'
        }
        confirmLabel={isEdit ? 'Use saved version' : 'Start from scratch'}
        danger={false}
        onConfirm={() => {
          draft.startOver();
          setConfirmStartOver(false);
        }}
        onCancel={() => setConfirmStartOver(false)}
      />

      {!draft.ready ? (
        <DraftLoading slow={slowLoad} />
      ) : (
        <>
          <div className="space-y-5">
            {isEdit && (
              <div className="flex items-center gap-2 rounded-2xl bg-white p-4 text-sm shadow-card dark:bg-[#1a1b20]">
                <Eye size={16} className="text-brand" />
                <span className="text-ink/70 dark:text-white/70">
                  <strong className="text-ink dark:text-white">{venue.viewsCount ?? 0}</strong> total views · posted{' '}
                  {venue.createdAt
                    ? new Date(venue.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                    : '—'}
                </span>
              </div>
            )}

            <section className="rounded-2xl bg-white p-5 shadow-card dark:bg-[#1a1b20]">
              <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-ink/40 dark:text-white/40">Basic info</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Venue name" required error={err.name}>
                  <input
                    value={venue.name}
                    onChange={(e) => set({ name: e.target.value })}
                    className={`${inputCls}${inv(err.name)}`}
                  />
                </Field>
                <Field label="Category" required error={err.tab}>
                  <select
                    value={venue.tab}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className={`${inputCls}${inv(err.tab)}`}
                  >
                    <option value="">Select a category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="From price (₦)">
                  <div className={`${inputCls} flex cursor-not-allowed items-center opacity-70`}>
                    {cheapestItemPrice != null ? formatNaira(cheapestItemPrice) : 'Add a menu/activity item below'}
                  </div>
                </Field>
                <Field label="Rating (0–5)" required error={err.rating}>
                  <input
                    type="number"
                    min="0"
                    max="5"
                    step="0.1"
                    value={venue.rating}
                    onChange={(e) => set({ rating: e.target.value })}
                    className={`${inputCls}${inv(err.rating)}`}
                  />
                </Field>
                <Field label="Open time" required error={err.openTime}>
                  <input
                    type="time"
                    value={to24Hour(venue.openTime)}
                    onChange={(e) => set({ openTime: to12Hour(e.target.value) })}
                    className={`${inputCls}${inv(err.openTime)}`}
                  />
                </Field>
                <Field label="Close time" required error={err.closeTime}>
                  <input
                    type="time"
                    value={to24Hour(venue.closeTime)}
                    onChange={(e) => set({ closeTime: to12Hour(e.target.value) })}
                    className={`${inputCls}${inv(err.closeTime)}`}
                  />
                </Field>
              </div>
              <div className="mt-4" />
              <Field label="Description" required error={err.description}>
                <textarea
                  value={venue.description || ''}
                  onChange={(e) => set({ description: e.target.value })}
                  rows={3}
                  className={`${inputCls} resize-none${inv(err.description)}`}
                />
              </Field>
              <div className="mt-4 flex flex-wrap gap-5">
                {[
                  ...(labels.activitiesFirst
                    ? [
                        ['hasActivities', `Has ${labels.activities.toLowerCase()}`],
                        ['hasMenu', `Has ${labels.menu.toLowerCase()}`],
                      ]
                    : [
                        ['hasMenu', `Has ${labels.menu.toLowerCase()}`],
                        ['hasActivities', `Has ${labels.activities.toLowerCase()}`],
                      ]),
                  ['hasVideo', 'Has video'],
                ].map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 text-sm font-medium text-ink/70 dark:text-white/70">
                    <input
                      type="checkbox"
                      checked={venue[key]}
                      onChange={(e) => set({ [key]: e.target.checked })}
                      className="h-4 w-4 accent-brand"
                    />
                    {label}
                  </label>
                ))}
              </div>
              {err.kinds && (
                <p data-invalid="" className="mt-2 text-xs font-semibold text-red-500">
                  {err.kinds}
                </p>
              )}
            </section>

            <section className="rounded-2xl bg-white p-5 shadow-card dark:bg-[#1a1b20]">
              <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-ink/40 dark:text-white/40">Location</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Area" required error={err.location}>
                  <input
                    value={venue.location}
                    onChange={(e) => set({ location: e.target.value })}
                    className={`${inputCls}${inv(err.location)}`}
                    placeholder="Ikeja"
                  />
                </Field>
                <Field label="State" required>
                  <select value={venue.state} onChange={(e) => set({ state: e.target.value })} className={inputCls}>
                    {NIGERIA_STATES.map((s) => (
                      <option key={s} value={s}>
                        {s === 'Abuja' ? 'FCT (Abuja)' : s}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Full address" required error={err.address}>
                  <input
                    value={venue.address}
                    onChange={(e) => set({ address: e.target.value })}
                    className={`${inputCls}${inv(err.address)}`}
                  />
                </Field>
                <Field label="Phone" required error={err.phone}>
                  <div className={err.phone ? 'rounded-xl ring-2 ring-red-400/60' : ''}>
                    <NigeriaPhoneInput value={venue.phone} onChange={(v) => set({ phone: v })} />
                  </div>
                </Field>
              </div>
            </section>

            <section className="rounded-2xl bg-white p-5 shadow-card dark:bg-[#1a1b20]">
              <h2 className="text-sm font-bold uppercase tracking-wide text-ink/40 dark:text-white/40">Media</h2>
              <Field label="Main photo (shown on the home page)" required>
                <div className="mt-1">
                  <div data-invalid={err.hero && err.hero !== LOST_PHOTO_MSG ? '' : undefined}>
                    <MediaInput
                      client={supabase}
                      value={venue.hero}
                      onChange={(v) => set({ hero: v })}
                      placeholder="Main photo URL (a photo, not a video)"
                      accept="image/*"
                      invalid={!!err.hero}
                    />
                    <FieldError msg={err.hero} />
                  </div>
                </div>
              </Field>
              <div className="mt-3 space-y-2">
                {venue.gallery.map((url, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div className="flex-1">
                      <div data-invalid={err.gallery[i] && err.gallery[i] !== LOST_PHOTO_MSG ? '' : undefined}>
                        <MediaInput
                          client={supabase}
                          value={url}
                          onChange={(v) => handleGalleryChange(i, v)}
                          placeholder="Gallery image or video URL"
                          invalid={!!err.gallery[i]}
                        />
                        <FieldError msg={err.gallery[i]} />
                      </div>
                    </div>
                    <button type="button" onClick={() => removeGalleryUrl(i)} className="shrink-0 text-red-500">
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={addGalleryUrl}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-brand/30 py-2.5 text-sm font-bold text-brand transition hover:border-brand hover:bg-brand/5 dark:border-brand/40 dark:hover:bg-brand/10"
              >
                <ImagePlus size={15} /> Add photo/video
              </button>
              {err.photosToAdd && (
                <div className="mt-2 rounded-xl border-2 border-red-400 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 dark:bg-red-500/10 dark:text-red-300">
                  {err.photosToAdd}
                </div>
              )}
            </section>

            <AiFillPanel client={supabase} venue={venue} setVenue={setVenue} labels={labels} />

            <SwapOrder swap={labels.activitiesFirst}>
              <section className="rounded-2xl bg-white p-5 shadow-card dark:bg-[#1a1b20]">
                <ItemRows
                  venue={venue}
                  title={labels.menu === 'Menu' ? 'Menu items' : labels.menu}
                  items={venue.menu}
                  onChange={(fn) => setVenue((v) => ({ ...v, menu: fn(v.menu) }))}
                  suggestedSections={['Food', 'Drinks']}
                  addLabel={`Add ${labels.menuItem}`}
                  errors={err.menu}
                  pastSections={pastSections.menu}
                  sectionOptional={labels.sectionOptional}
                  freeAllowed={labels.freeAllowed}
                />
              </section>

              <section className="rounded-2xl bg-white p-5 shadow-card dark:bg-[#1a1b20]">
                <ItemRows
                  venue={venue}
                  title={labels.activities}
                  items={venue.activities}
                  onChange={(fn) => setVenue((v) => ({ ...v, activities: fn(v.activities) }))}
                  priceLabel="Price"
                  addLabel={`Add ${labels.activityItem}`}
                  errors={err.activities}
                  pastSections={pastSections.activities}
                  listError={err.activitiesList}
                  sectionOptional={labels.sectionOptional}
                  freeAllowed={labels.freeAllowed}
                />
              </section>
            </SwapOrder>

            <section className="rounded-2xl bg-white p-5 shadow-card dark:bg-[#1a1b20]">
              <h2 className="text-sm font-bold uppercase tracking-wide text-ink/40 dark:text-white/40">Hidden fees</h2>
              <div className="mt-3 space-y-2">
                {venue.hiddenFees.map((fee, i) => {
                  const fe = err.fees[i] || {};
                  return (
                    <div key={i} data-invalid={fe.label || fe.amount ? '' : undefined}>
                      <div className="flex items-center gap-2">
                        <input
                          value={fee.label}
                          onChange={(e) => updateFee(i, { label: e.target.value })}
                          placeholder="Fee label *"
                          className={`${inputCls}${inv(fe.label)}`}
                        />
                        <input
                          value={String(fee.amount ?? '')}
                          onChange={(e) => updateFee(i, { amount: e.target.value })}
                          placeholder="Amount * (e.g. 2000 or 7.5%)"
                          className={`${inputCls} max-w-[200px]${inv(fe.amount)}`}
                        />
                        <button type="button" onClick={() => removeFee(i)} className="shrink-0 text-red-500">
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <FieldError msg={[fe.label, fe.amount].filter(Boolean).join(' · ')} />
                    </div>
                  );
                })}
                {venue.hiddenFees.length === 0 && <p className="text-xs text-ink/35 dark:text-white/35">No hidden fees added.</p>}
              </div>
              <button
                type="button"
                onClick={addFee}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-brand/30 py-2.5 text-sm font-bold text-brand transition hover:border-brand hover:bg-brand/5 dark:border-brand/40 dark:hover:bg-brand/10"
              >
                <Plus size={15} /> Add fee
              </button>
            </section>
          </div>

          <div className="sticky bottom-0 mt-6 flex justify-end gap-3 rounded-2xl bg-white/90 p-4 shadow-card-hover backdrop-blur dark:bg-[#1a1b20]/90">
            <button
              type="button"
              onClick={goBack}
              className="rounded-full border border-ink/15 px-5 py-2.5 text-sm font-semibold text-ink/70 transition hover:bg-ink/5 dark:border-white/15 dark:text-white/70"
            >
              Cancel
            </button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 rounded-full bg-brand px-6 py-2.5 text-sm font-bold text-white shadow-soft transition hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
            >
              {saving ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Saving…
                </>
              ) : uploadsInProgress > 0 ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Uploading {uploadsInProgress}…
                </>
              ) : (
                <>
                  <Save size={16} /> {isEdit ? 'Save changes' : 'Add venue'}
                </>
              )}
            </motion.button>
          </div>
        </>
      )}
    </form>
  );
}
