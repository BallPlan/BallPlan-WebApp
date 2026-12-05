// Free "Fill with AI" for the venue form.
//  * Menus: the person uses Claude on claude.ai (BallPlan's Pro plan) with
//    instructions copied from the form, then pastes Claude's reply back;
//    parseClaudeItems turns it into form rows.
//  * Photos: real photos from Pixabay/Unsplash (free) via the `photo-search` Edge
//    Function, or a picture made in the free Gemini app from a copied
//    description.

// Pictures made with AI are saved with this marker on the end of their URL
// (it doesn't change the image), so the app can label them "Illustration".
const AI_MARK = '#illustration';
export const markAiImage = (url) => (url && !url.includes(AI_MARK) ? `${url}${AI_MARK}` : url);
export const isAiImage = (url) => typeof url === 'string' && url.includes(AI_MARK);

export const CLAUDE_URL = 'https://claude.ai/new';
export const GEMINI_URL = 'https://gemini.google.com/app';

/** Instructions the person pastes into Claude together with the menu photos / PDF / link. */
export function claudeInstructions(venue, labels) {
  const category = venue.tab || venue.category || 'venue';
  return `I'm adding a venue to BallPlan, an app for planning outings in Lagos, Nigeria.
Venue: ${venue.name || '(see the menu)'} (category: ${category}).

Read the menu / price list I've attached (or the website link I've pasted) and list EVERY item on it.

Put each item in one of two lists:
- "menu" (shown in the app as "${labels.menu}"): food, drinks, snacks and anything customers eat, drink or buy.
- "activities" (shown as "${labels.activities}"): everything else people pay for: hotel rooms and suites (price per night), entry tickets, film showings, rides, games, tours, packages, rentals, spa treatments, cabanas, etc.

Rules:
- Copy items exactly as listed. Don't invent items or prices, and don't skip any.
- name: as written, in normal capitalisation (not ALL CAPS).
- price: whole Naira as a number (₦12,500 → 12500; "12.5k" → 12500). Free → 0. No price shown → null.
- If one item has several sizes/options with different prices (small/large, single/double room), make one item per option, e.g. "Margherita Pizza (Large)".
- section: the heading the item is under, 1–2 words (e.g. "Starters", "Cocktails", "Rooms", "Water Sports"). No heading → pick a fitting 1–2 word category.
- desc: EVERY item needs one, never "". If the menu describes the item, use that, shortened to one short sentence. If it doesn't, write one short sentence (under 12 words) from the item's name and section saying what it is, e.g. "Hennessy VS" → "Smooth French cognac, served by the shot or bottle", "Chapman" → "Classic Nigerian fruity mocktail with cucumber and citrus". Only describe what the name makes clear: no made-up sizes, sides or ingredients.
- If the menu is too long for one reply, close the JSON array after a complete item, tell me to say "continue", and then carry on in a NEW JSON array starting from the next item.

Reply with ONLY a JSON array in one code block, like this:
[
  {"list": "menu", "name": "Jollof Rice", "price": 4500, "section": "Mains", "desc": "Smoky party jollof with plantain"},
  {"list": "activities", "name": "Deluxe Room", "price": 85000, "section": "Rooms", "desc": "King bed, breakfast for two"}
]`;
}

const toPrice = (v) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : null;
  const s = String(v).toLowerCase().replace(/[₦,\s]|ngn|naira/g, '');
  if (/^(free|0)$/.test(s)) return 0;
  const k = s.match(/^(\d+(?:\.\d+)?)k$/);
  if (k) return Math.round(parseFloat(k[1]) * 1000);
  const n = parseFloat(s);
  return Number.isFinite(n) ? Math.round(n) : null;
};

/**
 * Reads Claude's reply (one or more JSON arrays, possibly inside code
 * blocks and with text around them; several replies can be pasted at once).
 * @returns {{list: 'menu'|'activities', name, price, section, desc}[]}
 * @throws Error when nothing usable is found
 */
export function parseClaudeItems(text) {
  const raw = String(text || '');
  const arrays = [];
  // Every top-level [...] block in the text.
  let depth = 0;
  let start = -1;
  let inString = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (inString) {
      if (ch === '\\') i += 1;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"' && depth > 0) inString = true;
    else if (ch === '[') {
      if (depth === 0) start = i;
      depth += 1;
    } else if (ch === ']' && depth > 0) {
      depth -= 1;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(raw.slice(start, i + 1));
          if (Array.isArray(parsed)) arrays.push(parsed);
        } catch {
          /* not JSON (e.g. "[1]" in prose) */
        }
      }
    }
  }
  const items = arrays
    .flat()
    .filter((it) => it && typeof it === 'object' && String(it.name || '').trim())
    .map((it) => ({
      list: /activit|room|ticket|showing/i.test(String(it.list || '')) ? 'activities' : 'menu',
      name: String(it.name).trim(),
      price: toPrice(it.price),
      section: String(it.section || '').trim().split(/\s+/).slice(0, 2).join(' '),
      desc: String(it.desc || it.description || '').trim(),
    }));
  if (!items.length) {
    throw new Error(
      raw.trim()
        ? 'Couldn’t find the item list in that text. Copy Claude’s whole reply (including the part in the code block) and paste it again.'
        : 'Paste Claude’s reply first.',
    );
  }
  return items;
}

async function callPhotoSearch(client, body) {
  const { data, error } = await client.functions.invoke('photo-search', { body });
  if (error) {
    if (error.context?.status === 404) throw new Error('Photo search isn’t set up yet. Ask the admin to add the photo-search function.');
    const reason = await error.context?.json?.().then((b) => b?.error).catch(() => null);
    throw new Error(reason || 'Photo search could not be reached. Check your connection and try again.');
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

/** Real photos for an item from a free photo library (Pixabay / Unsplash). */
export function searchPhotos(client, query, page = 1) {
  return callPhotoSearch(client, { action: 'search', query, page });
}

/** The address to save for a photo picked from searchPhotos (copied to BallPlan's storage when needed). */
export async function savePickedPhoto(client, photo) {
  const { url } = await callPhotoSearch(client, { action: 'use', pick: photo.pick });
  return url;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Search words to try for an item, most exact first: "Margherita Pizza
// (Large)" -> "Margherita Pizza", then "Pizza" ... For hotels, add "hotel
// room" so "Deluxe" doesn't find deluxe cars.
function searchTerms(item, venue) {
  const clean = String(item.name || '')
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/[^\p{L}\p{N}' &-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = clean.split(' ').filter(Boolean);
  const hotel = /hotel/i.test(`${venue.tab || ''} ${venue.category || ''}`) && /room|suite|studio|apartment|bed/i.test(`${clean} ${item.section || ''}`);
  const extra = hotel ? ' hotel room' : '';
  const terms = [clean + extra];
  if (words.length > 2) terms.push(words.slice(-2).join(' ') + extra);
  if (words.length > 1) terms.push(words[words.length - 1] + extra);
  return [...new Set(terms.filter((t) => t.trim()))];
}

/**
 * Picks the best-matching free photo for an item on its own and saves it.
 * @returns {Promise<string|null>} the photo's address, or null if nothing was found
 */
export async function autoPhoto(client, item, venue) {
  for (const term of searchTerms(item, venue)) {
    let out;
    for (let attempt = 0; ; attempt += 1) {
      try {
        out = await searchPhotos(client, term);
        break;
      } catch (err) {
        // Free search allows ~100 searches a minute: wait and try again.
        if (attempt < 3 && /429|rate limit/i.test(err.message)) await wait(20000);
        else throw err;
      }
    }
    if (out.photos?.length) return savePickedPhoto(client, out.photos[0]);
  }
  return null;
}

/** Description to paste into the free Gemini app to make a picture of an item. */
export function geminiPrompt(item, venue) {
  const category = String(venue.tab || venue.category || '').toLowerCase();
  const what = [item.name, item.desc].filter(Boolean).join(': ');
  let subject;
  if (/hotel/.test(category)) subject = `the hotel room or service "${what}"`;
  else if (/cinema/.test(category) && !item.section?.match(/snack|drink|food|combo|popcorn/i)) subject = `a cinema scene for "${what}"`;
  else subject = `"${what}"${item.section ? ` (${item.section})` : ''}`;
  return `Create a realistic, professional photo of ${subject}, as served at ${venue.name || `a ${category || 'venue'}`} in Lagos, Nigeria. If it is a Nigerian dish, show the real dish accurately (correct ingredients, colours and how it is normally served). Appetising, natural light, square image, simple background. No text, no logos, no watermarks, no people's faces.`;
}
