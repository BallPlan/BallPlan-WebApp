import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wrench, Loader2, CheckCircle2, AlertTriangle, ImageOff, ChevronRight, BellRing } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { useVenuesStore, refreshVenues } from '../lib/venuesData';
import { useLostMedia, loadLostMedia, isLostPhoto } from '../../utils/lostMedia';
import ConfirmDialog from './ConfirmDialog';

// Settings > Storage (admin only). Photos deleted from Cloudinary on
// 2026-12-08 (no backup) can't come back. "Mark lost photos" (the
// cloudinary-cleanup Edge Function):
//   * puts photos from the earlier "Move to Cloudinary" back to their
//     originals in Supabase Storage ("Move to Cloudinary" then copies them
//     again);
//   * records every other lost photo, so the venue form outlines it in red
//     and won't save until it's replaced;
//   * removes the Pixabay photos a stopped repair put on items.
// Afterwards each agent gets a notification for every venue of theirs with
// lost photos (notify_agents_lost_photos; skips venues they already have an
// unread one for). "Notify agents" sends them again on its own.
// Below: the venues that still need new photos.

async function notifyAgents() {
  const { data, error } = await supabase.rpc('notify_agents_lost_photos');
  if (error) throw new Error(error.message);
  return data || 0;
}
const notifiedLine = (n) =>
  n
    ? `Sent ${n} notification${n === 1 ? '' : 's'} to agents about their venues’ lost photos.`
    : 'Agents already have a notification for every venue with lost photos.';

async function callCleanup(body) {
  const { data, error } = await supabase.functions.invoke('cloudinary-cleanup', { body });
  if (error) {
    let message = error.message;
    try {
      message = (await error.context?.json())?.error || message;
    } catch {
      /* keep message */
    }
    throw new Error(message);
  }
  return data;
}

export default function PhotoRepairSection() {
  const venues = useVenuesStore();
  const [lostVersion, setLostVersion] = useState(0);
  const lost = useLostMedia(supabase, lostVersion);

  // Lost photos per venue: main/gallery photos already taken out
  // (photos_missing) plus lost links still on the venue and its items.
  const needPhotos = useMemo(() => {
    if (!lost) return [];
    return venues
      .map((v) => {
        const media = [v.hero, ...(v.gallery || [])].filter((u) => isLostPhoto(lost, u)).length;
        const items = [...(v.menu || []), ...(v.activities || [])].filter((i) => isLostPhoto(lost, i.image)).length;
        return { v, venuePhotos: (v.photos_missing || 0) + media, items };
      })
      .filter((x) => x.venuePhotos + x.items > 0)
      .sort((a, b) => b.venuePhotos + b.items - (a.venuePhotos + a.items));
  }, [venues, lost]);

  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notifying, setNotifying] = useState(false);

  const notify = async () => {
    setNotifying(true);
    setResult(null);
    try {
      setResult({ ok: true, lines: [notifiedLine(await notifyAgents())] });
    } catch (err) {
      setResult({ ok: false, lines: [`Couldn’t notify agents: ${err.message}`] });
    } finally {
      setNotifying(false);
    }
  };

  const mark = async () => {
    setConfirmOpen(false);
    setBusy(true);
    setResult(null);
    try {
      const out = await callCleanup({ mode: 'repair-links' });
      const lines = [];
      if (out.removedAuto)
        lines.push(`Removed ${out.removedAuto} automatic Pixabay photo${out.removedAuto === 1 ? '' : 's'} from items.`);
      const movedBack = out.migrated?.files || 0;
      if (movedBack) {
        lines.push(
          `${movedBack} photo${movedBack === 1 ? ' was' : 's were'} put back to the original copy in Supabase Storage. Press “Move to Cloudinary” above to copy ${movedBack === 1 ? 'it' : 'them'} again.`,
        );
      }
      lines.push(
        out.missing
          ? `${out.missing} lost photo${out.missing === 1 ? ' is' : 's are'} marked. The venue form outlines them in red; it won’t save until lost menu/activity photos are replaced.`
          : 'No lost photos found.',
      );
      if (out.missing) {
        try {
          lines.push(notifiedLine(await notifyAgents()));
        } catch (err) {
          lines.push(`Couldn’t notify agents: ${err.message}`);
        }
      }
      setResult({ ok: true, lines });
      await loadLostMedia(supabase, true);
      setLostVersion((n) => n + 1);
    } catch (err) {
      setResult({ ok: false, lines: [`Couldn’t finish: ${err.message}`] });
    } finally {
      setBusy(false);
      refreshVenues();
    }
  };

  return (
    <div className="mt-5 rounded-2xl bg-white p-5 shadow-card dark:bg-[#1a1b20]">
      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink/40 dark:text-white/40">
        <Wrench size={15} className="text-brand" /> Lost photos
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink/60 dark:text-white/60">
        Finds photos that are gone from Cloudinary and marks them. Photos that still have an original copy are put back.
        Every other lost photo is outlined in red on the venue’s edit page. A venue can’t be saved until each lost
        menu/activity photo has a new one; lost main/gallery photos are only flagged. Customers see a plain “no photo”
        tile meanwhile.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          disabled={busy}
          className="flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-soft transition hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Wrench size={16} />}
          {busy ? 'Checking…' : 'Mark lost photos'}
        </button>
        {needPhotos.length > 0 && (
          <button
            type="button"
            onClick={notify}
            disabled={busy || notifying}
            className="flex items-center gap-2 rounded-full border border-ink/12 px-5 py-2.5 text-sm font-bold text-ink/70 transition hover:bg-ink/5 disabled:cursor-wait disabled:opacity-70 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10"
          >
            {notifying ? <Loader2 size={16} className="animate-spin" /> : <BellRing size={16} />}
            {notifying ? 'Sending…' : 'Notify agents'}
          </button>
        )}
      </div>

      {result && (
        <div
          className={`mt-4 flex items-start gap-2 rounded-xl p-3 text-sm ${
            result.ok
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
              : 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300'
          }`}
        >
          {result.ok ? (
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          ) : (
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          )}
          <div className="space-y-1">
            {result.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </div>
      )}

      {needPhotos.length > 0 && (
        <div className="mt-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink dark:text-white">
            <ImageOff size={15} className="text-red-500" /> {needPhotos.length} venue
            {needPhotos.length === 1 ? ' needs' : 's need'} new photos
          </h3>
          <p className="mt-1 text-xs text-ink/50 dark:text-white/50">
            Their agents see the same list. A venue leaves the list once every lost photo is replaced and saved.
          </p>
          <div className="mt-3 max-h-96 divide-y divide-ink/5 overflow-y-auto rounded-xl ring-1 ring-ink/5 dark:divide-white/5 dark:ring-white/10">
            {needPhotos.map(({ v, venuePhotos, items }) => (
              <Link
                key={v.id}
                to={`/venues/${v.id}/edit`}
                className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm transition hover:bg-ink/[0.03] dark:hover:bg-white/5"
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-ink dark:text-white">{v.name}</span>
                  <span className="block truncate text-xs text-ink/45 dark:text-white/45">
                    {v.postedBy?.name ? `${v.postedBy.name} · ` : ''}
                    {[
                      venuePhotos ? `${venuePhotos} venue photo${venuePhotos === 1 ? '' : 's'}` : '',
                      items ? `${items} item photo${items === 1 ? '' : 's'}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <ChevronRight size={16} className="shrink-0 text-ink/30 dark:text-white/30" />
              </Link>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Mark lost photos?"
        description="Lost photos are marked so they must be replaced before a venue can be saved. Photos that still work aren’t touched."
        confirmLabel="Mark lost photos"
        onConfirm={mark}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
