import { isAiImage } from '../utils/venueAi';

// Small "Illustration" label on an item picture the AI created (not a real
// photo of the venue's dish/room), so customers know what they're seeing.
export default function IllustrationTag({ src, className = '' }) {
  if (!isAiImage(src)) return null;
  return (
    <span
      title="AI-generated picture of this item, not a photo from the venue"
      className={`pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur ${className}`}
    >
      Illustration
    </span>
  );
}
