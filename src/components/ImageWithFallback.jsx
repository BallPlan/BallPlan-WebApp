import { useEffect, useState } from 'react';
import { useIsDarkMode } from '../utils/useIsDarkMode';

const shimmerStyle = (isDark) => ({
  backgroundImage: isDark
    ? 'linear-gradient(90deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.1) 50%, rgba(255,255,255,0.04) 100%)'
    : 'linear-gradient(90deg, rgba(18,18,18,0.05) 0%, rgba(18,18,18,0.12) 50%, rgba(18,18,18,0.05) 100%)',
  backgroundSize: '400px 100%',
  backgroundRepeat: 'no-repeat',
});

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
      onError={() => setFailed(true)}
      onLoad={() => setLoaded(true)}
      className={`${!loaded && !showPlaceholder ? 'animate-shimmer' : ''} ${className}`}
      style={{ ...(!loaded && !showPlaceholder ? shimmerStyle(isDark) : null), ...style }}
      {...rest}
    />
  );
}
