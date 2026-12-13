import { AnimatePresence, motion } from 'framer-motion';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import ImageWithFallback from './ImageWithFallback';
import { useState } from 'react';
import { isVideoUrl } from '../utils/uploadMedia';
import { videoPoster, videoSrc } from '../utils/coverImage';

// Full-screen video: the compressed version (utils/coverImage videoSrc),
// or the original if Cloudinary can't make one.
function LightboxVideo({ src }) {
  const [failed, setFailed] = useState(false);
  const playSrc = failed ? src : videoSrc(src, { preview: false });
  return (
    <video
      key={playSrc}
      src={playSrc}
      poster={videoPoster(src) || undefined}
      onError={() => setFailed(true)}
      className="max-h-[85vh] max-w-[92vw] rounded-xl"
      controls
      autoPlay
      playsInline
    />
  );
}

export default function Lightbox({ images, index, onClose, onChange }) {
  if (index == null) return null;

  const go = (delta) => {
    const next = (index + delta + images.length) % images.length;
    onChange(next);
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4"
        onClick={onClose}
      >
        <button
          onClick={onClose}
          className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
          aria-label="Close"
        >
          <X size={20} />
        </button>

        {images.length > 1 && (
          <>
            <button
              onClick={(e) => {
                e.stopPropagation();
                go(-1);
              }}
              className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 sm:left-6"
              aria-label="Previous"
            >
              <ChevronLeft size={22} />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                go(1);
              }}
              className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 sm:right-6"
              aria-label="Next"
            >
              <ChevronRight size={22} />
            </button>
          </>
        )}

        <motion.div
          key={index}
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="max-h-[85vh] max-w-[92vw]"
        >
          {isVideoUrl(images[index]) ? (
            <LightboxVideo key={images[index]} src={images[index]} />
          ) : (
            <ImageWithFallback
              src={images[index]}
              seed={`lightbox-${index}`}
              alt={`Photo ${index + 1}`}
              className="max-h-[85vh] max-w-[92vw] rounded-xl object-contain"
            />
          )}
        </motion.div>

        {images.length > 1 && (
          <p className="absolute bottom-6 left-1/2 -translate-x-1/2 text-sm text-white/70">
            {index + 1} / {images.length}
          </p>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
