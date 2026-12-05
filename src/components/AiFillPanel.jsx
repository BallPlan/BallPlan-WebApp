import { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Copy, Check, ExternalLink, ClipboardPaste, CheckCircle2, AlertTriangle, ImageIcon, Loader2, Square } from 'lucide-react';
import { claudeInstructions, parseClaudeItems, autoPhoto, CLAUDE_URL } from '../utils/venueAi';

// "Fill with Claude" on the Add/Edit Venue form (free: each staff member
// uses their own Claude account on claude.ai, free plan is fine; no API costs).
//  1. Copy the instructions, open Claude, attach the menu photos / PDF (or
//     paste the website link), paste the instructions, send.
//  2. Paste Claude's reply here -> every item is added to the form for
//     checking. Autosave keeps it; nothing goes live until Save.
//  3. Photos are then found automatically for every item without one (free
//     photo library). Each auto-picked photo is flagged on its row so the
//     person can check it and use "Change photo" where it's wrong.
const PHOTO_CONCURRENCY = 3;
const plural = (n, w, many) => `${n} ${n === 1 ? w : many || `${w}s`}`;

const newId = () => `new-ai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// Empty rows left over from "Add item" get replaced.
const isBlankRow = (it) => !String(it.name || '').trim() && !String(it.price ?? '').trim() && !String(it.image || '').trim();

// The form with the pasted items added (anything already on it is skipped).
function mergeItems(v, items) {
  const next = { ...v, menu: [...v.menu], activities: [...v.activities] };
  const counts = { menu: 0, activities: 0 };
  let skipped = 0;
  let described = 0;
  if (items.some((it) => it.list === 'menu')) next.menu = next.menu.filter((it) => !isBlankRow(it));
  if (items.some((it) => it.list === 'activities')) next.activities = next.activities.filter((it) => !isBlankRow(it));
  items.forEach((it) => {
    const list = it.list === 'activities' ? 'activities' : 'menu';
    const price = it.price == null ? '' : String(it.price);
    const dupAt = next[list].findIndex(
      (x) => String(x.name || '').trim().toLowerCase() === it.name.toLowerCase() && String(x.price ?? '') === price,
    );
    if (dupAt !== -1) {
      // Already on the form: only fill in a missing short description.
      const x = next[list][dupAt];
      if (it.desc && !String(x.desc || '').trim()) {
        next[list][dupAt] = { ...x, desc: it.desc };
        described += 1;
      }
      skipped += 1;
      return;
    }
    next[list].push({ id: it.id, name: it.name, price, section: it.section, desc: it.desc, image: '' });
    counts[list] += 1;
  });
  return { venue: next, counts, skipped, described, added: counts.menu + counts.activities };
}

function Step({ n, children }) {
  return (
    <div className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">{n}</span>
      <div className="min-w-0 flex-1 text-sm text-ink/75 dark:text-white/75">{children}</div>
    </div>
  );
}

const hasName = (it) => String(it.name || '').trim();
const needsPhoto = (it) => hasName(it) && !String(it.image || '').trim();

export default function AiFillPanel({ client, venue, setVenue, labels }) {
  const [copied, setCopied] = useState(false);
  const [reply, setReply] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [photos, setPhotos] = useState(null); // { done, total, found, missing, running, stopped, error }
  const stopRef = useRef(false);
  const venueRef = useRef(venue);
  venueRef.current = venue;
  const category = venue.tab || venue.category;
  const noPhoto = useMemo(() => [...venue.menu, ...venue.activities].filter(needsPhoto), [venue.menu, venue.activities]);

  // Stop fetching photos if the form closes.
  useEffect(() => () => (stopRef.current = true), []);

  // Finds a photo for each item (by id) that still has none.
  const runPhotos = async (targets) => {
    const todo = targets.filter(needsPhoto);
    if (!todo.length) return;
    stopRef.current = false;
    const t = { done: 0, total: todo.length, found: 0, missing: 0, running: true, error: '' };
    setPhotos({ ...t });
    let next = 0;
    const worker = async () => {
      while (next < todo.length && !stopRef.current) {
        const item = todo[next++];
        try {
          const url = await autoPhoto(client, item, venueRef.current);
          if (url) {
            const put = (list) =>
              list.map((it) => (it.id === item.id && !String(it.image || '').trim() ? { ...it, image: url, photoAuto: true } : it));
            setVenue((v) => ({ ...v, menu: put(v.menu), activities: put(v.activities) }));
            t.found += 1;
          } else t.missing += 1;
        } catch (err) {
          t.missing += 1;
          t.error = err.message;
          // Not set up / not signed in: no point trying the rest.
          if (/set up|not authori|authenticated/i.test(err.message)) stopRef.current = true;
        }
        t.done += 1;
        setPhotos({ ...t });
      }
    };
    await Promise.all(Array.from({ length: Math.min(PHOTO_CONCURRENCY, todo.length) }, worker));
    setPhotos({ ...t, running: false, stopped: t.done < t.total });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(claudeInstructions(venue, labels));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Couldn’t copy. Your browser blocked the clipboard.');
    }
  };

  const fill = () => {
    setError('');
    setResult(null);
    let items;
    try {
      items = parseClaudeItems(reply);
    } catch (err) {
      setError(err.message);
      return;
    }
    items = items.map((it) => ({ ...it, id: newId() }));
    // Counted on the current form; applied to the latest one.
    const out = mergeItems(venue, items);
    setVenue((v) => mergeItems(v, items).venue);
    setResult({ ...out, missingPrice: items.filter((i) => i.price == null).length });
    setReply('');
    // Then fetch photos for the new items straight away.
    const ids = new Set(items.map((it) => it.id));
    const added = [...out.venue.menu, ...out.venue.activities].filter((it) => ids.has(it.id));
    if (added.length && !photos?.running) runPhotos(added);
  };

  return (
    <section className="rounded-2xl border border-brand/25 bg-gradient-to-br from-brand/5 to-amber-50/40 p-5 shadow-card dark:border-brand/30 dark:from-brand/10 dark:to-transparent">
      <h2 className="flex items-center gap-2 text-sm font-bold text-ink dark:text-white">
        <Sparkles size={16} className="text-brand" /> Fill the menu with Claude
      </h2>
      <p className="mt-1 text-xs text-ink/55 dark:text-white/55">
        Let Claude type out the whole menu or price list for you, then check it below. Hotel rooms, tickets and similar go under{' '}
        {labels.activities}.
      </p>
      <p className="mt-2 rounded-lg bg-white/70 px-3 py-2 text-xs text-ink/65 dark:bg-white/5 dark:text-white/65">
        Use <b>your own Claude account</b>. A free account is fine. Don’t have one? Sign up free at claude.ai with your email or
        Google account.
      </p>

      <div className="mt-4 space-y-4">
        <Step n={1}>
          {!category && (
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <AlertTriangle size={13} /> Choose the venue’s category above first, so items go in the right list.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={copy}
              className="flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-bold text-white transition hover:bg-brand/90"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied!' : 'Copy instructions'}
            </button>
            <a
              href={CLAUDE_URL}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-brand ring-1 ring-brand/30 transition hover:bg-brand hover:text-white dark:bg-[#1c1c1e]"
            >
              Open Claude <ExternalLink size={13} />
            </a>
          </div>
        </Step>
        <Step n={2}>
          In Claude, attach the menu photos or PDF (or paste the venue’s website link), paste the instructions and send. For long menus,
          say <b>“continue”</b> until every item is listed.
          <span className="mt-1 block text-xs text-ink/50 dark:text-white/50">
            Hit your free limit halfway? Paste what you have now, and do the rest when Claude lets you continue. Items already on the
            form are skipped, so nothing gets doubled (they only get a short description if they had none). If Claude can’t open a website, screenshot the menu and attach that instead.
          </span>
        </Step>
        <Step n={3}>
          Copy Claude’s whole reply and paste it here. You can paste several replies at once.
          <textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            rows={4}
            placeholder="Paste Claude’s reply here"
            className="mt-2 w-full resize-y rounded-xl border border-ink/12 bg-white px-3.5 py-2.5 font-mono text-xs text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20 dark:border-white/10 dark:bg-[#111217] dark:text-white"
          />
          <button
            type="button"
            onClick={fill}
            disabled={!reply.trim()}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-2.5 text-sm font-bold text-white transition hover:bg-brand/90 disabled:opacity-50"
          >
            <ClipboardPaste size={16} /> Fill the form
          </button>
        </Step>
      </div>

      {error && (
        <p className="mt-3 flex items-start gap-1.5 text-xs font-semibold text-red-500">
          <AlertTriangle size={14} className="mt-px shrink-0" /> {error}
        </p>
      )}

      {result && (
        <div className="mt-3 rounded-xl bg-white/80 p-3 text-sm dark:bg-white/5">
          {result.added > 0 ? (
            <p className="flex items-start gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
              <span>
                Added {plural(result.added, 'item')}
                {result.counts.menu && result.counts.activities
                  ? ` (${result.counts.menu} to ${labels.menu}, ${result.counts.activities} to ${labels.activities})`
                  : ` to ${result.counts.menu ? labels.menu : labels.activities}`}
                . Check them below.
              </span>
            </p>
          ) : (
            <p className="text-xs font-semibold text-ink/60 dark:text-white/60">No new items: they’re all on the form already.</p>
          )}
          {result.skipped > 0 && result.added > 0 && (
            <p className="mt-1 text-xs text-ink/50 dark:text-white/50">
              {plural(result.skipped, 'item was', 'items were')} already on the form and skipped.
            </p>
          )}
          {result.described > 0 && (
            <p className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Added a short description to {plural(result.described, 'item')} already on the form.
            </p>
          )}
          {result.missingPrice > 0 && (
            <p className="mt-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
              {plural(result.missingPrice, 'item has', 'items have')} no price on the menu. Fill those in before saving.
            </p>
          )}
        </div>
      )}
      {(noPhoto.length > 0 || photos) && (
        <div className="mt-4 border-t border-brand/15 pt-4">
          {photos?.running ? (
            <>
              <div className="flex items-center justify-between gap-3 text-sm font-semibold text-ink dark:text-white">
                <span className="flex items-center gap-2">
                  <Loader2 size={15} className="animate-spin text-brand" /> Finding photos… {photos.done} of {photos.total}
                </span>
                <button
                  type="button"
                  onClick={() => (stopRef.current = true)}
                  className="flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold text-red-500 ring-1 ring-red-300 hover:bg-red-50 dark:hover:bg-red-500/10"
                >
                  <Square size={11} /> Stop
                </button>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand/10">
                <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(photos.done / photos.total) * 100}%` }} />
              </div>
              <p className="mt-1.5 text-[11px] text-ink/45 dark:text-white/45">Keep this page open. Photos appear on the items as they’re found.</p>
            </>
          ) : (
            <>
              {photos && (
                <p className="mb-2 text-xs text-ink/65 dark:text-white/65">
                  {photos.stopped ? 'Stopped. ' : ''}
                  {plural(photos.found, 'photo')} added
                  {photos.missing ? `, ${plural(photos.missing, 'item')} without a match` : ''}. Scroll through the items: fix any photo
                  that doesn’t match with <b>Change photo</b>.
                  {photos.error && <span className="mt-1 block font-semibold text-red-500">{photos.error}</span>}
                </p>
              )}
              {noPhoto.length > 0 && (
                <button
                  type="button"
                  onClick={() => runPhotos(noPhoto)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-sm font-bold text-brand ring-1 ring-brand/30 transition hover:bg-brand hover:text-white dark:bg-[#1c1c1e]"
                >
                  <ImageIcon size={16} /> Find photos for {plural(noPhoto.length, 'item')} without one
                </button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
