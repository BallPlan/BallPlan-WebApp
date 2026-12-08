// venues.photos_missing counts main/gallery photos a venue lost (deleted
// from storage on 2026-12-08) that were taken out of it. The venue form
// shows a reminder to add that many new photos, but still saves; each new
// main/gallery photo saved brings the count down.
export function clearPhotosFlag(before, venue, columns) {
  const missing = before?.photos_missing || 0;
  if (missing <= 0) return columns;
  const old = new Set([before.hero, ...(before.gallery || [])].filter(Boolean));
  const added = [venue.hero, ...(venue.gallery || [])].filter((u) => u && !old.has(u)).length;
  return added > 0 ? { ...columns, photos_missing: Math.max(0, missing - added) } : columns;
}
