import { isVideoUrl } from './uploadMedia';

// The photo that represents a venue on cards (Home, Search, Favorites,
// plan results). Always a still image, never a video: a video preview
// shows as a blank box on slow connections.
//   1. the main (hero) photo, if it's a photo;
//   2. otherwise the first photo in the gallery;
//   3. otherwise a still frame of the video (Cloudinary makes one when the
//      file extension is changed to .jpg).
export function videoPoster(url) {
  if (typeof url !== 'string' || !/res\.cloudinary\.com\/.+\/video\/upload\//.test(url)) return null;
  return url.replace(/\.(mp4|webm|mov|m4v|ogv)(?=(\?|#|$))/i, '.jpg');
}

export function coverImage(venue) {
  const hero = venue?.hero;
  if (hero && !isVideoUrl(hero)) return hero;
  const photo = (venue?.gallery || []).find((g) => g && !isVideoUrl(g));
  if (photo) return photo;
  return videoPoster(hero) || (venue?.gallery || []).map(videoPoster).find(Boolean) || '';
}
