import { forwardRef, useState } from 'react';
import ImageWithFallback from './ImageWithFallback';
import { isVideoUrl } from '../utils/uploadMedia';
import { videoPoster, videoSrc } from '../utils/coverImage';

// Renders a venue/menu media URL as a <video> when it's a video file and as
// an image (with the usual fallback) otherwise. Extra props go to whichever
// element is rendered. Videos get a still frame as their poster, so slow
// connections see a picture instead of a blank box while the video loads.
//
// `still`: a video shows only its still frame (thumbnails), so no video file
// is downloaded. Videos that do play are the compressed version (videoSrc);
// if Cloudinary can't make one, the original plays instead.
const MediaView = forwardRef(function MediaView({ src, seed, alt = '', className = '', still = false, ...rest }, ref) {
  const [useOriginal, setUseOriginal] = useState(null); // src whose compressed version failed
  if (isVideoUrl(src)) {
    const poster = videoPoster(src);
    if (still && poster) {
      const { autoPlay, controls, loop, onEnded, ...imgProps } = rest; // video-only props
      return <ImageWithFallback src={poster} alt={alt} className={className} {...imgProps} />;
    }
    const compressed = videoSrc(src);
    const playSrc = useOriginal === src ? src : compressed;
    return (
      <video
        ref={ref}
        key={playSrc}
        src={playSrc}
        poster={poster || undefined}
        className={className}
        playsInline
        muted
        preload="metadata"
        onError={() => {
          if (playSrc !== src) setUseOriginal(src);
        }}
        {...rest}
      />
    );
  }
  const { autoPlay, controls, loop, onEnded, ...imgProps } = rest; // video-only props
  return <ImageWithFallback src={src} seed={seed} alt={alt} className={className} {...imgProps} />;
});

export default MediaView;
