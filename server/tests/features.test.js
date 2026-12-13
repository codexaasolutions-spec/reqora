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


import crypto from 'node:crypto';
import { verifyStripeSignature, PAYABLE_ONLINE } from '../src/utils/payments.js';
import { normalisePhone } from '../src/utils/sms.js';

test('stripe webhook signature: valid, tampered and stale', () => {
  const secret = 'whsec_test'; const body = '{"id":"evt_1"}'; const t = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  assert.equal(verifyStripeSignature(body, `t=${t},v1=${sig}`, secret), true);
  assert.equal(verifyStripeSignature(`${body} `, `t=${t},v1=${sig}`, secret), false);
  assert.equal(verifyStripeSignature(body, `t=${t - 1000},v1=${sig}`, secret), false);
});

test('payment modes decide which online methods are offered', () => {
  assert.deepEqual(PAYABLE_ONLINE('test', false), ['jazzcash', 'easypaisa', 'card']);
  assert.deepEqual(PAYABLE_ONLINE('live', true), ['card']);
  assert.deepEqual(PAYABLE_ONLINE('live', false), []);
  assert.deepEqual(PAYABLE_ONLINE('off', true), []);
});

test('phone numbers are normalised for SMS', () => {
  assert.equal(normalisePhone('0300 1234567'), '+923001234567');
  assert.equal(normalisePhone('923001234567'), '+923001234567');
  assert.equal(normalisePhone('12345'), '');
});
