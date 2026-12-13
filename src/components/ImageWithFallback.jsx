import { useEffect, useState } from 'react';
import { useIsDarkMode } from '../utils/useIsDarkMode';

// A still tint while the photo loads. (It used to be a moving shimmer, but
// animating every loading photo made phones repaint the whole page each
// frame: opening a venue with a long menu took several seconds.)
const loadingStyle = (isDark) => ({ backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(18,18,18,0.06)' });

// Shown when there's no photo or it can't be loaded: a plain "no photo"
// tile, so a missing photo looks missing. (It used to be a random stock
// photo, which made broken links look like the venue's real pictures.)
function placeholder(isDark) {
  const bg = isDark ? '#26272c' : '#EFE9E1';
  const fg = isDark ? '#55565c' : '#C9BBA9';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120"><rect width="160" height="120" fill="${bg}"/><g fill="none" stroke="${fg}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><rect x="58" y="42" width="44" height="36" rx="6"/><circle cx="71" cy="54" r="4"/><path d="M102 70 88 58 62 78"/></g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// `seed` is accepted for older callers and no longer used.
export default function ImageWithFallback({ src, seed, alt = '', className = '', style, ...rest }) {
  const isDark = useIsDarkMode();
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // A new photo (e.g. switching venues) gets a fresh try.
  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  const showPlaceholder = !src || failed;
  return (
    <img
      src={showPlaceholder ? placeholder(isDark) : src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      onLoad={() => setLoaded(true)}
      className={className}
      style={{ ...(!loaded && !showPlaceholder ? loadingStyle(isDark) : null), ...style }}
      {...rest}
    />
  );
}
