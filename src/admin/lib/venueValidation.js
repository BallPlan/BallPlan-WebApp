// Required-field rules for the venue form (admin, support and agent use the
// same rules). Returns per-field messages the form shows inline, plus a
// short list for the "please complete…" toast. An item/fee row counts as
// "in use" once anything is typed into it; a completely empty row is
// ignored (it's dropped on save).
import { isValidNigeriaPhone } from '../../components/NigeriaPhoneInput';
import { itemLabels } from '../../utils/itemLabels';
import { isVideoUrl } from '../../utils/uploadMedia';
import { isLostPhoto } from '../../utils/lostMedia';

export const LOST_PHOTO_MSG = 'This photo was lost. Upload a new one.';

/**
 * The venue's main photo and gallery as they're saved: the main picture is
 * always a photo (it's what the home page shows, and a video shows as a
 * blank box on slow connections). A video in the main slot moves into the
 * gallery, and the first gallery photo becomes the main photo.
 */
export function arrangeMedia(hero, gallery) {
  const list = (gallery || []).filter((g) => !blank(g));
  let main = String(hero || '').trim();
  if (main && isVideoUrl(main)) {
    list.unshift(main);
    main = '';
  }
  if (!main) {
    const i = list.findIndex((g) => !isVideoUrl(g));
    if (i >= 0) main = list.splice(i, 1)[0];
  }
  return { hero: main, gallery: list };
}

const blank = (v) => !String(v ?? '').trim();
const itemInUse = (i) => !blank(i.name) || !blank(i.price) || !blank(i.image) || !blank(i.desc) || !blank(i.section);
const feeInUse = (f) => !blank(f.label) || !blank(f.amount);

// Item categories become buttons on the venue page (Food, Drinks, Rides),
// so they must be short: 1–2 words. Longer text belongs in the description.
export const MAX_SECTION_WORDS = 2;
export const sectionTooLong = (section) => String(section ?? '').trim().split(/\s+/).filter(Boolean).length > MAX_SECTION_WORDS;
export const SECTION_TOO_LONG_MSG = 'Category must be 1–2 words (e.g. Food, Rides). Put longer text in the description.';

function itemErrors(item, sectionOptional, freeAllowed, lost) {
  const e = {};
  if (blank(item.name)) e.name = 'Name required';
  if (freeAllowed) {
    // ₦0 is fine (free entry), but a price must still be typed.
    if (blank(item.price) || !(Number(item.price) >= 0)) e.price = 'Price required (0 if free)';
  } else if (!(Number(item.price) > 0)) e.price = 'Price required';
  if (blank(item.section)) {
    if (!sectionOptional) e.section = 'Category required';
  }
  else if (sectionTooLong(item.section)) e.section = SECTION_TOO_LONG_MSG;
  if (blank(item.image)) e.image = 'Image required';
  else if (isLostPhoto(lost, item.image)) e.image = LOST_PHOTO_MSG;
  return e;
}

/**
 * @param venue the form
 * @param opts.lost          lost photo file names (utils/lostMedia), or null
 * @param opts.photosToAdd   main/gallery photos this venue lost that were
 *                           already taken out (venues.photos_missing)
 * @param opts.savedMedia    the venue's main/gallery links as last saved
 * Returns errors (shown after pressing Save) and photoErrors: just the
 * photo problems, which the form shows as soon as it opens.
 */
export function validateVenue(venue, { lost = null, photosToAdd = 0, savedMedia = [] } = {}) {
  const errors = { gallery: {}, menu: {}, activities: {}, fees: {} };
  const photoErrors = { gallery: {}, menu: {}, activities: {}, fees: {} };
  // Lost main/gallery photos are only flagged (the venue can still be
  // saved); lost menu/activity item photos block saving.
  let venuePhotoProblems = 0;
  let itemPhotoProblems = 0;
  const summary = [];

  if (blank(venue.name)) errors.name = 'Venue name required';
  if (blank(venue.tab)) errors.tab = 'Choose a category';
  if (blank(venue.description)) errors.description = 'Description required';
  if (blank(venue.openTime)) errors.openTime = 'Open time required';
  if (blank(venue.closeTime)) errors.closeTime = 'Close time required';
  const rating = Number(venue.rating);
  if (blank(venue.rating) || Number.isNaN(rating) || rating < 0 || rating > 5) errors.rating = 'Rating must be 0–5';
  if (blank(venue.location)) errors.location = 'Area required';
  if (blank(venue.address)) errors.address = 'Full address required';
  if (blank(venue.phone)) errors.phone = 'Phone required';
  else if (!isValidNigeriaPhone(venue.phone)) errors.phone = 'Must be 10 digits, e.g. 803 123 4567';

  const fieldLabels = {
    name: 'venue name',
    tab: 'category',
    description: 'description',
    openTime: 'open time',
    closeTime: 'close time',
    rating: 'rating',
    location: 'area',
    address: 'full address',
    phone: 'phone',
  };
  Object.entries(fieldLabels).forEach(([k, label]) => errors[k] && summary.push(label));

  if (!arrangeMedia(venue.hero, venue.gallery).hero) {
    errors.hero = isVideoUrl(venue.hero)
      ? 'The main picture must be a photo (it’s what the home page shows). Add a photo here; the video can go in the gallery below.'
      : 'Add a main photo of the venue';
    summary.push('main photo');
  }
  if (!errors.hero && isLostPhoto(lost, venue.hero)) {
    errors.hero = photoErrors.hero = LOST_PHOTO_MSG;
    venuePhotoProblems += 1;
  }
  let lostGallery = 0;
  (venue.gallery || []).forEach((g, i) => {
    if (blank(g)) errors.gallery[i] = 'Add a photo/video or remove this row';
    else if (isLostPhoto(lost, g)) {
      errors.gallery[i] = photoErrors.gallery[i] = LOST_PHOTO_MSG;
      lostGallery += 1;
    }
  });
  const emptyRows = Object.keys(errors.gallery).length - lostGallery;
  if (emptyRows) summary.push(`${emptyRows} empty photo/video row${emptyRows > 1 ? 's' : ''}`);
  venuePhotoProblems += lostGallery;

  // Photos this venue lost that were taken out earlier: a reminder to add
  // that many new photos (main or gallery). It doesn't block saving.
  if (photosToAdd > 0) {
    const before = new Set(savedMedia.filter(Boolean));
    const added = [venue.hero, ...(venue.gallery || [])].filter((u) => !blank(u) && !before.has(u) && !isLostPhoto(lost, u)).length;
    const left = photosToAdd - added;
    if (left > 0) {
      errors.photosToAdd = photoErrors.photosToAdd =
        `This venue lost ${photosToAdd} photo${photosToAdd > 1 ? 's' : ''}. Please add ${left} more new photo${left > 1 ? 's' : ''} (main photo or gallery).`;
      venuePhotoProblems += left;
    }
  }

  // Items: every row in use needs name, price, category and image.
  const L = itemLabels(venue);
  [
    ['menu', L.menuItem],
    ['activities', L.activityItem],
  ].forEach(([key, noun]) => {
    (venue[key] || []).forEach((item, i) => {
      if (!itemInUse(item)) return;
      const e = itemErrors(item, L.sectionOptional, L.freeAllowed, lost);
      if (e.image) {
        photoErrors[key][i] = { image: e.image };
        itemPhotoProblems += 1;
      }
      if (Object.keys(e).length) {
        errors[key][i] = e;
        const missing = Object.values(e).map((m) => (m === LOST_PHOTO_MSG ? 'lost photo' : m.replace(' required', '').toLowerCase()));
        summary.push(`${noun} “${item.name?.trim() || `#${i + 1}`}” (${missing.join(', ')})`);
      }
    });
  });

  const activityCount = (venue.activities || []).filter(itemInUse).length;
  if (!venue.hasMenu && !venue.hasActivities) {
    errors.kinds = `Tick “Has ${L.menu.toLowerCase()}” and/or “Has ${L.activities.toLowerCase()}”`;
    summary.push(`has ${L.menu.toLowerCase()} / has ${L.activities.toLowerCase()}`);
  }
  // Menu items are optional: a venue can be listed before its menu is added.
  if (venue.hasActivities && activityCount === 0) {
    errors.activitiesList = `Add at least one ${L.activityItem} (or untick “Has ${L.activities.toLowerCase()}”)`;
    summary.push(`at least one ${L.activityItem}`);
  }

  (venue.hiddenFees || []).forEach((f, i) => {
    if (!feeInUse(f)) return;
    const e = {};
    if (blank(f.label)) e.label = 'Label required';
    if (blank(f.amount)) e.amount = 'Amount required';
    if (Object.keys(e).length) {
      errors.fees[i] = e;
      summary.push(`fee “${f.label?.trim() || `#${i + 1}`}”`);
    }
  });

  return { errors, photoErrors, venuePhotoProblems, itemPhotoProblems, summary, valid: summary.length === 0 };
}
