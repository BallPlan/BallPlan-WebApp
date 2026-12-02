import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, X, Loader2, ImageIcon, Copy, Check, ExternalLink, Upload, Wand2 } from 'lucide-react';
import { searchPhotos, savePickedPhoto, geminiPrompt, markAiImage, GEMINI_URL } from '../utils/venueAi';
import { uploadVenueMedia } from '../utils/uploadMedia';
import ImageZoom from './ImageZoom';

// "Find photo" for one menu item / activity:
//  * real photos from a free photo library (Pixabay / Unsplash) to tap and use;
//  * no good match: copy a description, make the picture in the free Gemini
//    app, upload it here. Those are saved marked as illustrations.
export function PhotoPicker({ client, item, venue, onPick, onClose }) {
  const [query, setQuery] = useState(item.name || '');
  const [photos, setPhotos] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [picking, setPicking] = useState(null); // id of the photo being saved
  const fileRef = useRef(null);

  const run = async (q, p = 1) => {
    if (!q.trim()) return;
    setLoading(true);
    setError('');
    try {
      const out = await searchPhotos(client, q.trim(), p);
      setPhotos((prev) => (p === 1 ? out.photos : [...prev, ...out.photos]));
      setHasMore(out.hasMore);
      setPage(p);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    run(query);
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(geminiPrompt(item, venue));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Couldn’t copy. Your browser blocked the clipboard.');
    }
  };

  const uploadGemini = async (file) => {
    if (!file) return;
    setError('');
    setUploading(0.01);
    try {
      const url = await uploadVenueMedia(client, file, (f) => setUploading(Math.max(0.01, f)));
      onPick(markAiImage(url));
      onClose();
    } catch (err) {
      setError(err.message || 'Upload failed');
    } finally {
      setUploading(0);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      // The pop-up is inside the venue form in React's tree: keep its events
      // from submitting or otherwise reaching that form.
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-card-hover dark:bg-[#1a1b20] sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-ink/8 px-5 py-4 dark:border-white/8">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink/45 dark:text-white/45">Photo for</p>
            <p className="truncate font-bold text-ink dark:text-white">{item.name || 'this item'}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-ink/50 hover:bg-cream dark:text-white/50 dark:hover:bg-white/5">
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {/* Not a <form>: this pop-up sits inside the venue form in React, so
              a submit here would also save the venue. */}
          <div className="flex gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-ink/12 px-3 dark:border-white/10">
              <Search size={15} className="text-ink/40 dark:text-white/40" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    run(query);
                  }
                }}
                placeholder="Search photos (try simpler words, e.g. “fried rice”)"
                className="w-full bg-transparent py-2.5 text-sm text-ink outline-none dark:text-white"
              />
            </div>
            <button type="button" onClick={() => run(query)} className="rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand/90">
              Search
            </button>
          </div>

          {error && <p className="mt-3 text-xs font-semibold text-red-500">{error}</p>}

          <p className="mt-3 text-xs text-ink/50 dark:text-white/50">Tap a photo that really shows this item. If none do, make one with Gemini below.</p>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={!!picking}
                onClick={async () => {
                  setPicking(p.id);
                  setError('');
                  try {
                    onPick(await savePickedPhoto(client, p));
                    onClose();
                  } catch (err) {
                    setError(err.message);
                  } finally {
                    setPicking(null);
                  }
                }}
                title={`${p.alt || 'Photo'} by ${p.credit} on ${p.provider}`}
                className="group relative aspect-square overflow-hidden rounded-xl bg-cream ring-brand transition hover:ring-2 dark:bg-white/5"
              >
                <img src={p.thumb} alt={p.alt} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
                <span className="absolute inset-x-0 bottom-0 truncate bg-black/45 px-1.5 py-0.5 text-[9px] text-white opacity-0 transition group-hover:opacity-100">
                  {p.credit}
                </span>
                {picking === p.id && (
                  <span className="absolute inset-0 flex items-center justify-center bg-white/60 dark:bg-black/50">
                    <Loader2 size={20} className="animate-spin text-brand" />
                  </span>
                )}
              </button>
            ))}
          </div>
          {loading && (
            <div className="flex justify-center py-6 text-ink/40">
              <Loader2 size={20} className="animate-spin" />
            </div>
          )}
          {!loading && !error && photos.length === 0 && (
            <p className="py-6 text-center text-sm text-ink/45 dark:text-white/45">No photos found. Try other words.</p>
          )}
          {!loading && hasMore && (
            <button type="button" onClick={() => run(query, page + 1)} className="mx-auto mt-3 block text-xs font-bold text-brand hover:underline">
              More photos
            </button>
          )}
          {photos[0] && (
            <p className="mt-2 text-[10px] text-ink/35 dark:text-white/35">
              Photos from{' '}
              <a href={photos[0].provider === 'Unsplash' ? 'https://unsplash.com/?utm_source=ballplan&utm_medium=referral' : 'https://pixabay.com'} target="_blank" rel="noreferrer" className="underline">
                {photos[0].provider}
              </a>
            </p>
          )}

          <div className="mt-5 rounded-2xl border border-violet-200 bg-violet-50/60 p-4 dark:border-violet-500/25 dark:bg-violet-500/5">
            <p className="flex items-center gap-1.5 text-sm font-bold text-ink dark:text-white">
              <Wand2 size={15} className="text-violet-500" /> No good match? Make one with Gemini (free)
            </p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-ink/65 dark:text-white/65">
              <li>Copy the description and open Gemini (sign in with your own Google account).</li>
              <li>Paste it, send, then download the picture Gemini makes.</li>
              <li>Upload it here. The app will mark it as an illustration.</li>
            </ol>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={copyPrompt}
                className="flex items-center gap-1.5 rounded-full bg-violet-500 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-violet-600"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied!' : 'Copy description'}
              </button>
              <a
                href={GEMINI_URL}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-violet-600 ring-1 ring-violet-300 hover:bg-violet-100 dark:bg-transparent dark:text-violet-300"
              >
                Open Gemini <ExternalLink size={12} />
              </a>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => uploadGemini(e.target.files?.[0])} />
              <button
                type="button"
                disabled={!!uploading}
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-violet-600 ring-1 ring-violet-300 hover:bg-violet-100 disabled:opacity-60 dark:bg-transparent dark:text-violet-300"
              >
                {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                {uploading ? `Uploading ${Math.round(uploading * 100)}%` : 'Upload Gemini picture'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The "Find photo" button under an item's image field. */
export default function FindPhotoButton({ client, item, venue, onPick }) {
  const [open, setOpen] = useState(false);
  const button = (
    <button
      type="button"
      onClick={() => setOpen(true)}
      disabled={!String(item.name || '').trim()}
      title={String(item.name || '').trim() ? '' : 'Type the item’s name first'}
      className="flex items-center gap-1 text-xs font-bold text-brand hover:underline disabled:opacity-40 disabled:hover:no-underline"
    >
      <ImageIcon size={13} /> {item.image ? 'Change photo' : 'Find photo'}
    </button>
  );
  return (
    <>
      {item.photoAuto && item.image ? (
        // Picked automatically: show it big enough to check at a glance.
        <div className="mt-2 flex items-center gap-3 rounded-xl bg-amber-50 p-2 dark:bg-amber-500/10">
          <ImageZoom src={item.image} className="h-14 w-14 rounded-lg">
            <img src={item.image} alt="" className="h-14 w-14 object-cover" />
          </ImageZoom>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">Photo picked automatically. Does it match? Tap it to see it full size.</p>
            <div className="mt-1">{button}</div>
          </div>
        </div>
      ) : (
        <div className="mt-1.5">{button}</div>
      )}
      {open && <PhotoPicker client={client} item={item} venue={venue} onPick={onPick} onClose={() => setOpen(false)} />}
    </>
  );
}
