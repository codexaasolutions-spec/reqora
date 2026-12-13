import test from 'node:test';
import assert from 'node:assert/strict';
import { reliabilityScore, offerRelevance } from '../src/utils/reliability.js';
import { withPaths } from '../src/utils/categories.js';

test('reliability: new sellers have no score, good history scores high', () => {
  assert.deepEqual(reliabilityScore({ completed: 1, cancelled: 0 }), { score: null, level: 'new' });
  const good = reliabilityScore({ orders: 20, completed: 19, cancelled: 1, rating: { avg: 4.8, count: 10 } });
  assert.ok(good.score >= 85 && good.level === 'excellent');
  const bad = reliabilityScore({ orders: 10, completed: 4, cancelled: 6, disputes: 3, lost: 2, rating: { avg: 2, count: 5 } });
  assert.equal(bad.level, 'low');
});

test('offer relevance rewards matching product, brand and quantity', () => {
  const req = { title: 'Dell Latitude laptop', brand: 'Dell', condition: 'used', quantity: 2 };
  const close = offerRelevance(req, { quantity: 2, product: { name: 'Dell Latitude 5490 laptop', brand: 'Dell', condition: 'used' } });
  const far = offerRelevance(req, { quantity: 1, description: 'HP printer' });
  assert.ok(close.relevance > 0.9 && far.relevance < 0.3);
  assert.ok(close.relevanceReasons.includes('Full quantity'));
});

test('category paths put subcategories under their parent', () => {
  const cats = withPaths([{ _id: 'b', name: 'Laptops', parent: 'a' }, { _id: 'a', name: 'Electronics' }]);
  assert.deepEqual(cats.map((c) => c.path), ['Electronics', 'Electronics › Laptops']);
  assert.equal(cats[1].parentName, 'Electronics');
});

