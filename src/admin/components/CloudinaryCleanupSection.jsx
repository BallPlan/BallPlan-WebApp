import { useState } from 'react';
import { Trash2, Search, Loader2, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import ConfirmDialog from './ConfirmDialog';

// Settings > Storage (admin only): finds the photos and videos on Cloudinary
// that nothing in BallPlan uses any more (deleted venues, replaced photos,
// swapped-out auto photos...) and deletes them to free up space. The
// cloudinary-cleanup Edge Function does the work; "Check" never deletes.
// Files used anywhere in the database, and anything uploaded in the last
// 24 hours, are always kept.
const DELETE_BATCH = 300;

const formatSize = (bytes) =>
  bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(2)} GB` : `${Math.max(0.1, bytes / 1024 ** 2).toFixed(1)} MB`;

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

// A small preview of the file (videos as a still frame).
const thumb = (f) =>
  (f.url || '')
    .replace('/upload/', '/upload/c_fill,w_120,h_120/')
    .replace(/\.(mp4|webm|mov|m4v|ogv)$/i, '.jpg');

export default function CloudinaryCleanupSection() {
  const [busy, setBusy] = useState(''); // '' | 'checking' | 'deleting' | 'restoring'
  const [found, setFound] = useState(null); // check result
  const [progress, setProgress] = useState(null); // { done, total }
  const [result, setResult] = useState(null); // { ok, message }
  const [confirmOpen, setConfirmOpen] = useState(false);

  const check = async () => {
    setBusy('checking');
    setResult(null);
    setFound(null);
    try {
      setFound(await callCleanup({ mode: 'check' }));
    } catch (err) {
      setResult({ ok: false, message: `Couldn’t check: ${err.message}` });
    } finally {
      setBusy('');
    }
  };

  const remove = async () => {
    setConfirmOpen(false);
    const files = (found?.unused || []).map(({ type, public_id }) => ({ type, public_id }));
    setBusy('deleting');
    setResult(null);
    setProgress({ done: 0, total: files.length });
    let deleted = 0;
    let kept = 0;
    let failed = 0;
    try {
      for (let i = 0; i < files.length; i += DELETE_BATCH) {
        const out = await callCleanup({ mode: 'delete', files: files.slice(i, i + DELETE_BATCH) });
        deleted += out.deleted || 0;
        kept += out.keptInUse || 0;
        failed += (out.failed || []).length;
        setProgress({ done: Math.min(i + DELETE_BATCH, files.length), total: files.length });
      }
      setResult({
        ok: failed === 0,
        message:
          `Deleted ${deleted} unused file${deleted === 1 ? '' : 's'} from Cloudinary.` +
          (kept ? ` ${kept} turned out to be in use again and were kept.` : '') +
          (failed ? ` ${failed} couldn’t be deleted. Check again to retry them.` : ''),
      });
      setFound(null);
    } catch (err) {
      setResult({ ok: false, message: `Stopped after ${deleted} files: ${err.message}. Check again to continue.` });
      setFound(null);
    } finally {
      setBusy('');
      setProgress(null);
    }
  };

  // Brings back files the database still uses that are missing from
  // Cloudinary (from Cloudinary's backup), a few hundred per call.
  const restoreMissing = async () => {
    setBusy('restoring');
    setResult(null);
    let restored = 0;
    let failed = 0;
    let missing = null;
    let error = '';
    try {
      for (let round = 0; round < 20; round += 1) {
        const out = await callCleanup({ mode: 'restore' });
        if (missing === null) missing = out.missing;
        restored += out.restored || 0;
        failed = out.failed || 0;
        error = out.error || error;
        setProgress({ done: restored, total: missing });
        if (!out.remaining || !out.restored) break;
      }
      if (!missing) {
        setResult({ ok: true, message: 'No files are missing. Every photo the database uses is on Cloudinary.' });
      } else {
        setResult({
          ok: failed === 0 && restored >= missing,
          message:
            `Restored ${restored} of ${missing} missing file${missing === 1 ? '' : 's'}.` +
            (restored < missing
              ? ` The rest couldn’t be restored (Cloudinary said: “${error || 'not found'}”). If Backup isn’t turned on in your Cloudinary settings, those files can’t be brought back and need to be uploaded again.`
              : ''),
        });
      }
      setFound(null);
    } catch (err) {
      setResult({ ok: false, message: `Couldn’t restore: ${err.message}` });
    } finally {
      setBusy('');
      setProgress(null);
    }
  };

  const unused = found?.unused || [];

  return (
    <div className="mt-5 rounded-2xl bg-white p-5 shadow-card dark:bg-[#1a1b20]">
      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink/40 dark:text-white/40">
        <Trash2 size={15} className="text-brand" /> Clean up unused files
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink/60 dark:text-white/60">
        Finds photos and videos on Cloudinary that nothing in BallPlan uses any more, such as files of deleted venues or
        photos that were replaced, so you can delete them and free up space. Anything still used by a venue, menu item,
        profile or unsaved draft is always kept, and so is anything uploaded in the last 24 hours. Checking deletes nothing.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={check}
          disabled={!!busy}
          className="flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-soft transition hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
        >
          {busy === 'checking' ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
          {busy === 'checking' ? 'Checking…' : 'Check for unused files'}
        </button>
        <button
          type="button"
          onClick={restoreMissing}
          disabled={!!busy}
          className="flex items-center gap-2 rounded-full border-2 border-brand px-5 py-2 text-sm font-bold text-brand transition hover:bg-brand hover:text-white disabled:cursor-wait disabled:opacity-70"
        >
          {busy === 'restoring' ? <Loader2 size={16} className="animate-spin" /> : <RotateCcw size={16} />}
          {busy === 'restoring' ? 'Restoring…' : 'Restore missing files'}
        </button>
      </div>
      {busy === 'restoring' && progress && (
        <p className="mt-2 text-xs text-ink/50 dark:text-white/50">
          Restored {progress.done} of {progress.total}…
        </p>
      )}

      {found && (
        <div className="mt-4 rounded-xl bg-ink/[0.03] p-4 text-sm dark:bg-white/5">
          {found.missing > 0 && (
            <p className="mb-3 flex items-start gap-2 font-semibold text-red-600 dark:text-red-400">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              {found.missing} file{found.missing === 1 ? ' is' : 's are'} used by BallPlan but missing from Cloudinary. Press
              “Restore missing files”.
            </p>
          )}
          {found.blocked ? (
            <p className="flex items-start gap-2 font-semibold text-amber-700 dark:text-amber-300">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              {unused.length} of {found.totalFiles} files look unused. That’s too many to be right, so deleting is switched off
              for safety.
            </p>
          ) : unused.length === 0 ? (
            <p className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 size={16} /> Nothing to clean up. All {found.totalFiles} files on Cloudinary are in use.
            </p>
          ) : (
            <>
              <p className="font-semibold text-ink dark:text-white">
                {unused.length} of {found.totalFiles} files aren’t used anywhere ({formatSize(found.unusedBytes)}).
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {unused.slice(0, 24).map((f) => (
                  <a
                    key={`${f.type}:${f.public_id}`}
                    href={f.url}
                    target="_blank"
                    rel="noreferrer"
                    title={f.public_id}
                    className="relative block h-14 w-14 overflow-hidden rounded-lg bg-ink/10"
                  >
                    <img src={thumb(f)} alt="" loading="lazy" className="h-full w-full object-cover" />
                    {f.type === 'video' && (
                      <span className="absolute bottom-0.5 right-0.5 rounded bg-black/60 px-1 text-[9px] font-bold text-white">VIDEO</span>
                    )}
                  </a>
                ))}
                {unused.length > 24 && (
                  <span className="flex h-14 items-center px-2 text-xs text-ink/50 dark:text-white/50">+{unused.length - 24} more</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={!!busy}
                className="mt-4 flex items-center gap-2 rounded-full bg-red-500 px-5 py-2.5 text-sm font-bold text-white shadow-soft transition hover:bg-red-600 disabled:cursor-wait disabled:opacity-70"
              >
                {busy === 'deleting' ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                {busy === 'deleting' ? 'Deleting…' : `Delete ${unused.length} unused file${unused.length === 1 ? '' : 's'}`}
              </button>
              {busy === 'deleting' && progress && (
                <p className="mt-2 text-xs text-ink/50 dark:text-white/50">
                  {progress.done} of {progress.total} done…
                </p>
              )}
            </>
          )}
        </div>
      )}

      {result && (
        <div
          className={`mt-4 flex items-start gap-2 rounded-xl p-3 text-sm ${
            result.ok
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
              : 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300'
          }`}
        >
          {result.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
          <p>{result.message}</p>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={`Delete ${unused.length} file${unused.length === 1 ? '' : 's'}?`}
        description="They’re deleted from Cloudinary for good and can’t be brought back. Files still in use are kept."
        confirmLabel="Delete"
        onConfirm={remove}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
