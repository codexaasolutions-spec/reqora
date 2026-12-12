import test from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_PRODUCT_FILTERS, readProductFilters, writeProductFilters } from '../src/lib/productFilters.js';

test('category changes reach the URL while retaining search, sort and applied filters', () => {
  const previous = new URLSearchParams('q=laptop&category=electronics&minPrice=5000&sort=price_asc&page=3&source=home');
  const next = { ...readProductFilters(previous), category: 'furniture', page: 1 };
  const url = writeProductFilters(next, previous);
  assert.equal(url.get('category'), 'furniture');
  assert.equal(url.get('q'), 'laptop');
  assert.equal(url.get('minPrice'), '5000');
  assert.equal(url.get('sort'), 'price_asc');
  assert.equal(url.get('source'), 'home');
  assert.equal(url.has('page'), false);
});

test('refresh or history navigation restores every applied filter, including pagination', () => {
  const selection = { q: 'phone & cable', category: 'electronics', minPrice: '100', maxPrice: '5000', sort: 'rating', inStock: true, brand: 'Example Brand', minRating: '4', condition: 'new', page: 2 };
  const url = writeProductFilters(selection);
  assert.deepEqual(readProductFilters(new URLSearchParams(url.toString())), selection);
  assert.equal(readProductFilters(new URLSearchParams()).category, '');
});

test('All categories and Reset remove stale query parameters', () => {
  const params = new URLSearchParams('category=electronics&brand=Example&inStock=true&page=2&sort=rating');
  const all = writeProductFilters({ ...readProductFilters(params), category: '', page: 1 }, params);
  assert.equal(all.has('category'), false);
  assert.equal(all.get('brand'), 'Example');
  assert.equal(writeProductFilters(EMPTY_PRODUCT_FILTERS, params).toString(), '');
});

test('invalid page and sort values fall back without treating false as in-stock', () => {
  for (const page of ['0', '-2', '2.5', 'not-a-number']) {
    const filters = readProductFilters(new URLSearchParams(`page=${page}&sort=invalid&inStock=false`));
    assert.equal(filters.page, 1);
    assert.equal(filters.sort, 'newest');
    assert.equal(filters.inStock, false);
  }
});
