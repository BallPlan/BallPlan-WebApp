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

// A Cloudinary video, compressed, as mp4. Originals are up to 100 MB and,
// served as uploaded, venue videos were most of BallPlan's Cloudinary
// bandwidth. `preview` (the venue page slideshow, which plays by itself):
// the first 15 seconds, 640px wide, low quality, e.g. 42 MB -> 0.7 MB.
// Otherwise (opened full screen): the whole video, up to 1280px wide.
// Other links are returned unchanged. A video too big for Cloudinary to
// convert on the spot errors; MediaView and Lightbox then play the original.
export function videoSrc(url, { preview = true } = {}) {
  if (typeof url !== 'string' || !/res\.cloudinary\.com\/.+\/video\/upload\//.test(url)) return url;
  if (/\/video\/upload\/[^/]*(q_auto|vc_auto|w_\d)/.test(url)) return url; // already transformed
  const t = preview ? 'q_auto:low,vc_auto,w_640,c_limit,du_15' : 'q_auto:eco,vc_auto,w_1280,c_limit';
  return url.replace('/video/upload/', `/video/upload/${t}/`).replace(/\.(mov|webm|m4v|ogv|mkv|avi)(?=(\?|#|$))/i, '.mp4');
}

export function coverImage(venue) {
  const hero = venue?.hero;
  if (hero && !isVideoUrl(hero)) return hero;
  const photo = (venue?.gallery || []).find((g) => g && !isVideoUrl(g));
  if (photo) return photo;
  return videoPoster(hero) || (venue?.gallery || []).map(videoPoster).find(Boolean) || '';
}
