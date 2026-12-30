import { Search, X } from 'lucide-react';
import { BUILDING_CATEGORIES, BuildingCategoryId } from '../game/buildingCategories';

interface BuildingCategoryFilterProps {
  query: string;
  onQueryChange: (q: string) => void;
  category: BuildingCategoryId;
  onCategoryChange: (cat: BuildingCategoryId) => void;
  placeholder?: string;
  accent?: 'emerald' | 'amber';
}

export function BuildingCategoryFilter({
  query,
  onQueryChange,
  category,
  onCategoryChange,
  placeholder = 'Cari bangunan (contoh: warteg, padang, mall, bakso)...',
  accent = 'emerald',
}: BuildingCategoryFilterProps) {
  const activeTabClass =
    accent === 'amber'
      ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
      : 'border-[#4ade80] bg-[#4ade80] text-[#0c1a12]';

  return (
    <div className="space-y-1.5">
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-white/45" />
        <input
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={placeholder}
          aria-label="Cari jenis bangunan"
          className="h-8 w-full rounded-lg border border-white/15 bg-[#0e151d] pl-8 pr-7 text-[11px] text-white placeholder-white/40 focus:border-[#4ade80] focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="Hapus pencarian"
            className="absolute right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-white/75 hover:bg-white/20 hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      <div className="flex items-center gap-1 overflow-x-auto pb-0.5 thin-scroll">
        {BUILDING_CATEGORIES.map((cat) => {
          const isActive = !query.trim() && category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                if (query.trim()) onQueryChange('');
                onCategoryChange(cat.id);
              }}
              className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold transition-colors whitespace-nowrap ${
                isActive
                  ? activeTabClass
                  : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
