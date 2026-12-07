// Budget maths for the BallPlan AI plan (PlanResult).
//
// A venue's listed "hidden fees" are free text. The percentage ones (VAT
// 7.5%, consumption tax 5%, service charge, ...) are added on top of every
// bill, so they count towards the plan total. Flat amounts (corkage,
// deposits, gate fees, table minimums) only apply in some cases, so they
// are left out.

const PERCENT = /(\d+(?:\.\d+)?)\s*%/;

// [{ label, percent }] for each percentage fee the venue lists.
export function percentFees(venue) {
  return (venue?.hiddenFees || [])
    .map((f) => {
      if (typeof f?.amount === 'number') return null;
      const m = String(f?.amount ?? '').match(PERCENT);
      const percent = m ? Number(m[1]) : 0;
      return percent > 0 ? { label: String(f.label || 'Fee').trim(), percent } : null;
    })
    .filter(Boolean);
}

export function feeAmount(subtotal, fees) {
  return Math.round(fees.reduce((sum, f) => sum + (subtotal * f.percent) / 100, 0));
}

const priceOf = (item) => Number(item.price) || 0;

// "Main dish" check for restaurant plans. Menus are typed in by hand, so
// sections vary a lot ("Mains", "Main Dish", "Nigerian Soups", "Pasta",
// ...); it's easier to say what is NOT a main: drinks, sides and extras,
// desserts, starters and small bites, shisha. Proteins and swallows are
// add-ons for a soup, not a meal on their own.
const NOT_MAIN_SECTION =
  /drink|beverage|beer|brew|wine|vino|champagne|cocktail|mocktail|margarita|spirit|whisk|tequila|vodka|\bgin\b|\brum\b|brandy|cognac|remy|liqu|aperiti|vermouth|shot|shooter|juice|smoothie|milkshake|coffee|\btea\b|infusion|matcha|energ|water|soft|mixer|coke|bubby|side|extra|add-?ons?|top ups?|sauce|\bdip|dessert|desert|cake|cookie|sweet|parfait|yogh?urt|ice ?cream|starter|appeti|perlude|prelude|bite|small|lite\b|light|finger|shisha|hookah|cigar|vape|\bsmoke\b|protein|swallow|bread|kids/i;
const NOT_MAIN_NAME =
  /\b(water|coke|fanta|sprite|pepsi|soda|chapman|juice|lemonade|smoothie|shake|espresso|latte|cappuccino|americano|macchiato|mocha|frapp\w*|tea|matcha|wine|beer|cocktail|mocktail|fries|chips|ice ?cream|(cheese)?cake|brûlée|brulee|pudding|tiramisu|plantain|dodo|extra|add[- ]?ons?|sauce|takeaway|take-?away|pack|(white|steamed|plain|boiled) rice)\b/i;

export function isMainDish(item) {
  return priceOf(item) > 0 && !NOT_MAIN_SECTION.test(item.section || '') && !NOT_MAIN_NAME.test(item.name || '');
}

// Restaurant plans must include a main dish (one per person, like every
// pick). Other categories (lounges, beaches, ...) are about drinks or the
// place itself, so they don't need one.
function needsMain(venue) {
  return /restaurant/i.test(venue.tab || venue.category || '') && venue.menu.some(isMainDish);
}

function toSelection(picks, n) {
  const of = (kind) => picks.filter((p) => p.kind === kind).map((p) => ({ itemId: p.item.id, qty: n }));
  return { menu: of('menu'), activities: of('activities') };
}

function startingPicks(venue, mainRequired) {
  const menu = venue.menu.slice(0, 2);
  if (mainRequired && !menu.some(isMainDish)) {
    // Lead with the first main on the menu (menus often open with drinks
    // or starters), plus the usual first item.
    menu.splice(1, 1);
    menu.unshift(venue.menu.find(isMainDish));
  }
  return [
    ...menu.map((item) => ({ kind: 'menu', item })),
    ...venue.activities.slice(0, 2).map((item) => ({ kind: 'activities', item })),
  ];
}

// The starting plan for a venue, planned for the group: up to 2 menu items
// and 2 activities, one of each per person, with the total (fees included)
// within the budget, and for restaurants at least one main dish. When the
// usual picks cost too much, the priciest pick is swapped for a cheaper
// item of the same kind (the dearest one that makes the plan fit, else the
// cheapest), and only when nothing cheaper is left is a pick dropped.
// Returns null when no plan fits.
export function fitPlan(venue, people, budget) {
  const n = Math.max(1, Number(people) || 1);
  const fees = percentFees(venue);
  const mainRequired = needsMain(venue);
  const total = (list) => {
    const subtotal = list.reduce((sum, p) => sum + priceOf(p.item) * n, 0);
    return subtotal + feeAmount(subtotal, fees);
  };
  const picks = startingPicks(venue, mainRequired);
  if (!picks.length) return null;

  // A pick that is the plan's only main can only be swapped for another
  // main, and never dropped.
  const isLastMain = (pick) =>
    mainRequired && isMainDish(pick.item) && picks.filter((p) => isMainDish(p.item)).length === 1;

  const cheaperOptions = (pick) => {
    const used = new Set(picks.filter((p) => p.kind === pick.kind).map((p) => p.item.id));
    const pool = pick.kind === 'menu' ? venue.menu : venue.activities;
    const mustBeMain = isLastMain(pick);
    return pool
      .filter((i) => !used.has(i.id) && priceOf(i) < priceOf(pick.item) && (!mustBeMain || isMainDish(i)))
      .sort((a, b) => priceOf(b) - priceOf(a));
  };

  while (total(picks) > budget) {
    const byPrice = [...picks].sort((a, b) => priceOf(b.item) - priceOf(a.item));

    // One swap that brings the plan within budget, keeping it as close to
    // the budget as possible (so a group gets a real dish, not just a side).
    let swapped = false;
    for (const pick of byPrice) {
      const i = picks.indexOf(pick);
      const fit = cheaperOptions(pick).find((item) => {
        const trial = [...picks];
        trial[i] = { kind: pick.kind, item };
        return total(trial) <= budget;
      });
      if (fit) {
        picks[i] = { kind: pick.kind, item: fit };
        swapped = true;
        break;
      }
    }
    if (swapped) break;

    // No single swap is enough: swap the priciest pick for the cheapest
    // item it can become and try again.
    const pick = byPrice.find((p) => cheaperOptions(p).length);
    if (pick) {
      const options = cheaperOptions(pick);
      picks[picks.indexOf(pick)] = { kind: pick.kind, item: options[options.length - 1] };
      continue;
    }

    // Everything is already the cheapest option: drop the priciest pick
    // that can go.
    const droppable = byPrice.find((p) => !isLastMain(p));
    if (picks.length > 1 && droppable) {
      picks.splice(picks.indexOf(droppable), 1);
      continue;
    }
    return null;
  }
  return toSelection(picks, n);
}

// For the fallback results (nothing fits the budget): the usual picks,
// dropping the priciest while over budget but always keeping one.
export function closestPlan(venue, people, budget) {
  const n = Math.max(1, Number(people) || 1);
  const fees = percentFees(venue);
  const picks = startingPicks(venue, false);
  const total = (list) => {
    const subtotal = list.reduce((sum, p) => sum + priceOf(p.item) * n, 0);
    return subtotal + feeAmount(subtotal, fees);
  };
  while (picks.length > 1 && total(picks) > budget) {
    const priciest = picks.reduce((a, b) => (priceOf(b.item) > priceOf(a.item) ? b : a));
    picks.splice(picks.indexOf(priciest), 1);
  }
  return toSelection(picks, n);
}
