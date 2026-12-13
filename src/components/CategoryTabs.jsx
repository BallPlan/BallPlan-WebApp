import { useMemo } from 'react';
import { useCategoriesStore, getActiveCategoryNames } from '../lib/venuesData';

export default function CategoryTabs({ active, onChange }) {
  const snapshot = useCategoriesStore();
  const categoryNames = useMemo(() => getActiveCategoryNames(), [snapshot]);

  return (
    <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {categoryNames.map((cat) => {
        const isActive = active === cat;
        return (
          <button
            key={cat}
            type="button"
            onClick={() => onChange(cat)}
            className={`relative shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
              isActive
                ? 'bg-brand text-white shadow-sm dark:text-ink'
                : 'bg-white text-ink/60 shadow-sm hover:text-ink dark:bg-white/10 dark:text-white/60 dark:hover:text-white'
            }`}
          >
            {/* A plain highlight: a sliding (layoutId) pill made the
                animation library re-measure the whole page on every
                render, which slowed phones down noticeably. */}
            {cat}
          </button>
        );
      })}
    </div>
  );
}
