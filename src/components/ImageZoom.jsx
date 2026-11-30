import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Lightbox from './Lightbox';

// A thumbnail that opens its picture (or video) full screen when tapped,
// so people filling in a venue can check a photo properly. Esc or a tap
// outside closes it.
export default function ImageZoom({ src, className = '', children, label = 'View full screen' }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={label}
        aria-label={label}
        className={`shrink-0 cursor-zoom-in overflow-hidden transition hover:opacity-85 hover:ring-2 hover:ring-brand ${className}`}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <Lightbox images={[src]} index={0} onClose={() => setOpen(false)} onChange={() => {}} />,
          document.body,
        )}
    </>
  );
}
