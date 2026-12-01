import { forwardRef } from 'react';
import ImageWithFallback from './ImageWithFallback';
import { isVideoUrl } from '../utils/uploadMedia';
import { videoPoster } from '../utils/coverImage';

// Renders a venue/menu media URL as a <video> when it's a video file and as
// an image (with the usual fallback) otherwise. Extra props go to whichever
// element is rendered. Videos get a still frame as their poster, so slow
// connections see a picture instead of a blank box while the video loads.
const MediaView = forwardRef(function MediaView({ src, seed, alt = '', className = '', ...rest }, ref) {
  if (isVideoUrl(src)) {
    return <video ref={ref} src={src} poster={videoPoster(src) || undefined} className={className} playsInline muted preload="metadata" {...rest} />;
  }
  const { autoPlay, controls, loop, onEnded, ...imgProps } = rest; // video-only props
  return <ImageWithFallback src={src} seed={seed} alt={alt} className={className} {...imgProps} />;
});

export default MediaView;
