import { useState } from 'react';

const EMPTY_FILTERS = {
  name: '',
  venue: '',
  category: '',
  minPrice: '',
  maxPrice: '',
  dateFrom: '',
  dateTo: '',
};

// Sends only the boxes that have text in them.
function withoutEmpty(filters) {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''));
}

export default function SearchBar({ onSearch }) {
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  function update(field, value) {
    const next = { ...filters, [field]: value };
    setFilters(next);
    onSearch(withoutEmpty(next));
  }

  function clearAll() {
    setFilters(EMPTY_FILTERS);
    onSearch({});
  }

  const inputClass = 'mt-1 w-full rounded border border-slate-300 px-3 py-2 bg-white';

  return (
    <section className="bg-white rounded-xl shadow p-4 grid gap-4 grid-cols-2 md:grid-cols-4">
      <div className="col-span-2">
        <label htmlFor="search-name" className="block text-sm font-medium text-slate-700">Search by name</label>
        <input id="search-name" className={inputClass} value={filters.name}
          onChange={(e) => update('name', e.target.value)} />
      </div>
      <div>
        <label htmlFor="search-venue" className="block text-sm font-medium text-slate-700">Venue</label>
        <input id="search-venue" className={inputClass} value={filters.venue}
          onChange={(e) => update('venue', e.target.value)} />
      </div>
      <div>
        <label htmlFor="search-category" className="block text-sm font-medium text-slate-700">Category</label>
        <select id="search-category" className={inputClass} value={filters.category}
          onChange={(e) => update('category', e.target.value)}>
          <option value="">All</option>
          <option value="concert">Concert</option>
          <option value="conference">Conference</option>
          <option value="sports">Sports</option>
          <option value="theatre">Theatre</option>
        </select>
      </div>
      <div>
        <label htmlFor="search-min" className="block text-sm font-medium text-slate-700">Min price</label>
        <input id="search-min" type="number" min="0" className={inputClass} value={filters.minPrice}
          onChange={(e) => update('minPrice', e.target.value)} />
      </div>
      <div>
        <label htmlFor="search-max" className="block text-sm font-medium text-slate-700">Max price</label>
        <input id="search-max" type="number" min="0" className={inputClass} value={filters.maxPrice}
          onChange={(e) => update('maxPrice', e.target.value)} />
      </div>
      <div>
        <label htmlFor="search-from" className="block text-sm font-medium text-slate-700">From date</label>
        <input id="search-from" type="date" className={inputClass} value={filters.dateFrom}
          onChange={(e) => update('dateFrom', e.target.value)} />
      </div>
      <div>
        <label htmlFor="search-to" className="block text-sm font-medium text-slate-700">To date</label>
        <input id="search-to" type="date" className={inputClass} value={filters.dateTo}
          onChange={(e) => update('dateTo', e.target.value)} />
      </div>
      <div className="col-span-2 md:col-span-4 flex justify-end">
        <button
          type="button"
          onClick={clearAll}
          className="rounded cursor-pointer border  border-slate-400 px-4 py-2 text-slate-700 hover:bg-slate-200"
        >
          Clear filters
        </button>
      </div>
    </section>
  );
}