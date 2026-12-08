// Photos lost from Cloudinary (deleted on 2026-12-08, no backup). The
// cloudinary-cleanup Edge Function lists their file names in the
// missing_media table; the venue form outlines each lost photo in red and
// won't save until it's replaced.
import { useEffect, useState } from 'react';
import { fetchAllRows } from './fetchAllRows';

// "https://res.cloudinary.com/x/image/upload/f_auto,q_auto/v1/ballplan/venues/u/abc.jpg" -> "ballplan/venues/u/abc"
export function cloudinaryFileId(url) {
  const m = String(url || '').match(/(ballplan\/[A-Za-z0-9_/-]+)/);
  return m ? m[1] : null;
}

const loads = new Map(); // supabase client -> Promise<Set>

/** Loads (once) the lost file names; `reload` fetches the list again. */
export function loadLostMedia(client, reload = false) {
  if (reload || !loads.has(client)) {
    const p = fetchAllRows(() => client.from('missing_media').select('file_id').order('file_id')).then(({ data, error }) => {
      if (error) {
        loads.delete(client); // try again next time
        throw error;
      }
      return new Set((data || []).map((r) => r.file_id));
    });
    loads.set(client, p);
  }
  return loads.get(client);
}

/** The set of lost file names, or null while it's loading. Bump `version` after a reload. */
export function useLostMedia(client, version = 0) {
  const [lost, setLost] = useState(null);
  useEffect(() => {
    let alive = true;
    loadLostMedia(client)
      .then((set) => alive && setLost(set))
      .catch((err) => {
        console.error('[lostMedia] could not load the lost photo list', err);
        if (alive) setLost(new Set()); // don't block the form on a failed check
      });
    return () => {
      alive = false;
    };
  }, [client, version]);
  return lost;
}

export const isLostPhoto = (lost, url) => !!(lost && url && lost.has(cloudinaryFileId(url)));
