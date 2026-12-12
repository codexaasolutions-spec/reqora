export const EMPTY_PRODUCT_FILTERS = { q: '', category: '', minPrice: '', maxPrice: '', sort: 'newest', inStock: false, brand: '', minRating: '', condition: '', page: 1 };

export function readProductFilters(params) {
  const filters = { ...EMPTY_PRODUCT_FILTERS };
  for (const key of Object.keys(filters)) {
    if (params.has(key)) filters[key] = params.get(key);
  }
  filters.inStock = params.get('inStock') === 'true';
  const page = Number(params.get('page'));
  filters.page = Number.isSafeInteger(page) && page > 0 ? page : 1;
  if (!['newest', 'price_asc', 'price_desc', 'rating'].includes(filters.sort)) filters.sort = 'newest';
  return filters;
}

export function writeProductFilters(filters, previous) {
  const params = new URLSearchParams(previous);
  for (const [key, fallback] of Object.entries(EMPTY_PRODUCT_FILTERS)) {
    const value = filters[key];
    if (value === undefined || value === '' || String(value) === String(fallback)) params.delete(key);
    else params.set(key, String(value));
  }
  return params;
}
