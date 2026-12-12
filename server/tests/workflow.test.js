// End-to-end workflow + permission tests. They call a RUNNING API (default http://localhost:5000/api)
// backed by a freshly seeded database:   npm run seed:reset   then   npm run dev   (in another terminal)   then   npm test
// If the API is not reachable the tests are skipped (not reported as passed).
import test from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.API_URL || 'http://localhost:5000/api';
let up = false;
try { up = (await fetch(`${BASE}/health`)).ok; } catch { up = false; }
const opts = { skip: up ? false : 'API not reachable at ' + BASE };

async function call(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const login = async (email, password = 'Demo@12345') => (await call('POST', '/auth/login', { body: { email, password } })).data.token;

test('unauthenticated access is rejected', opts, async () => {
  assert.equal((await call('GET', '/requests/mine')).status, 401);
  assert.equal((await call('GET', '/admin/users')).status, 401);
});

test('invalid token is rejected', opts, async () => {
  assert.equal((await call('GET', '/auth/me', { token: 'not.a.token' })).status, 401);
});

test('public registration cannot create an admin', opts, async () => {
  const r = await call('POST', '/auth/register', { body: { name: 'X', email: `x${Date.now()}@t.test`, password: 'Password1', role: 'admin' } });
  assert.equal(r.status, 400);
});

test('role restrictions', opts, async () => {
  const buyer = await login('buyer1@reqora.test'); const seller = await login('seller1@reqora.test'); const supplier = await login('supplier1@reqora.test');
  assert.equal((await call('GET', '/admin/users', { token: buyer })).status, 403);
  assert.equal((await call('POST', '/requests', { token: seller, body: { title: 'x', description: 'y', quantity: 1 } })).status, 403);
  assert.equal((await call('GET', '/orders', { token: supplier })).status, 403);
});

test('seller cannot modify another seller\'s product', opts, async () => {
  const s1 = await login('seller1@reqora.test'); const s2 = await login('seller2@reqora.test');
  const mine = (await call('GET', '/products/mine', { token: s1 })).data.items[0];
  const r = await call('PATCH', `/products/${mine._id}/stock`, { token: s2, body: { stock: 999 } });
  assert.equal(r.status, 403);
});

test('buyer -> seller offer -> accept -> order -> fulfilment', opts, async () => {
  const buyer = await login('buyer2@reqora.test'); const seller = await login('seller3@reqora.test'); const other = await login('seller1@reqora.test');
  const cats = (await call('GET', '/categories')).data.items;
  const reqRes = await call('POST', '/requests', { token: buyer, body: { title: 'Workflow test item', description: 'Automated test request', quantity: 2, budget: 5000, category: cats[0]._id } });
  assert.equal(reqRes.status, 201);
  const rid = reqRes.data.request._id;

  const offer = await call('POST', `/requests/${rid}/offers`, { token: seller, body: { price: 2000, quantity: 2, deliveryDays: 3, description: 'test' } });
  assert.equal(offer.status, 201);
  assert.equal((await call('POST', `/requests/${rid}/offers`, { token: seller, body: { price: 1, quantity: 1, deliveryDays: 1 } })).status, 409, 'duplicate pending offer blocked');
  const o2 = await call('POST', `/requests/${rid}/offers`, { token: other, body: { price: 2200, quantity: 2, deliveryDays: 2 } });
  assert.equal(o2.status, 201);

  // seller only sees own offer; unrelated seller can't accept
  assert.equal((await call('GET', `/requests/${rid}/offers`, { token: seller })).data.items.length, 1);
  assert.equal((await call('POST', `/offers/${offer.data.offer._id}/accept`, { token: seller, body: { shippingAddress: 'x' } })).status, 403);

  const acc = await call('POST', `/offers/${offer.data.offer._id}/accept`, { token: buyer, body: { shippingAddress: 'Test address' } });
  assert.equal(acc.status, 201);
  const oid = acc.data.order._id;
  assert.equal(acc.data.order.total, 4000);
  assert.equal((await call('POST', `/offers/${offer.data.offer._id}/accept`, { token: buyer, body: { shippingAddress: 'again' } })).status, 409, 'cannot accept twice');
  assert.equal((await call('POST', `/offers/${o2.data.offer._id}/accept`, { token: buyer, body: { shippingAddress: 'x' } })).status, 409, 'other offer auto-rejected');

  // invalid transition rejected, valid ones accepted, other seller blocked
  assert.equal((await call('PATCH', `/orders/${oid}/status`, { token: seller, body: { status: 'delivered' } })).status, 409);
  assert.equal((await call('PATCH', `/orders/${oid}/status`, { token: other, body: { status: 'confirmed' } })).status, 403);
  for (const s of ['confirmed', 'processing', 'shipped', 'delivered']) assert.equal((await call('PATCH', `/orders/${oid}/status`, { token: seller, body: { status: s } })).status, 200);
  assert.equal((await call('POST', `/orders/${oid}/complete`, { token: buyer })).status, 200);
});

test('escalation -> supplier offer -> seller selects supplier', opts, async () => {
  const buyer = await login('buyer1@reqora.test'); const seller = await login('seller2@reqora.test'); const sup = await login('supplier1@reqora.test'); const sup2 = await login('supplier2@reqora.test');
  const rid = (await call('POST', '/requests', { token: buyer, body: { title: 'Escalation test', description: 'Rare item', quantity: 1 } })).data.request._id;
  assert.equal((await call('POST', `/requests/${rid}/sourcing-offers`, { token: sup, body: { price: 1, quantity: 1, deliveryDays: 1 } })).status, 409, 'not yet escalated');
  assert.equal((await call('POST', `/requests/${rid}/escalate`, { token: seller, body: { note: 'Cannot stock this' } })).status, 200);
  const so = await call('POST', `/requests/${rid}/sourcing-offers`, { token: sup, body: { price: 900, quantity: 1, deliveryDays: 10 } });
  assert.equal(so.status, 201);
  assert.equal((await call('GET', `/requests/${rid}/sourcing-offers`, { token: buyer })).status, 403, 'buyer cannot see supplier offers');
  assert.equal((await call('POST', `/sourcing-offers/${so.data.offer._id}/select`, { token: sup2 })).status, 403);
  assert.equal((await call('POST', `/sourcing-offers/${so.data.offer._id}/select`, { token: seller })).status, 200);
});
