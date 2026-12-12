import test from 'node:test';
import assert from 'node:assert/strict';
import { getAIConfig } from '../src/config/ai.js';
import { chatReply, validateChat, parseChatPlan, detectChatLanguage, CHAT_TEXT } from '../src/utils/chatbot.js';
import { ownOrderFilter, chatbotProducts, chatbotOrders } from '../src/routes/ai.js';
import { Product, Order, User } from '../src/models/index.js';
import { completeChat } from '../src/utils/ai-provider.js';

const user = { _id: 'owner-id', role: 'buyer' };
const input = (message = 'Find a laptop') => validateChat({ message });
const plan = (intent, extras = {}) => JSON.stringify({ intent, query: 'laptop', reply: 'How can I help?', language: 'en', ...extras });
const configured = { provider: 'openai', model: 'configured-model', key: 'test-only', url: 'https://api.openai.com/v1/chat/completions' };

test('provider and model must both be configured; provider keys never cross over', () => {
  assert.equal(getAIConfig({}), null);
  assert.equal(getAIConfig({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'test-only' }), null);
  assert.equal(getAIConfig({ AI_PROVIDER: 'xai', AI_MODEL: 'chosen', OPENAI_API_KEY: 'test-only' }), null);
  for (const [provider, key] of [['anthropic', 'ANTHROPIC_API_KEY'], ['openai', 'OPENAI_API_KEY'], ['xai', 'XAI_API_KEY'], ['gemini', 'GEMINI_API_KEY']]) {
    assert.equal(getAIConfig({ AI_PROVIDER: provider, AI_MODEL: 'chosen', [key]: 'test-only' }).model, 'chosen');
  }
  assert.equal(getAIConfig({ AI_PROVIDER: 'unknown', AI_MODEL: 'chosen' }), null);
});

test('input and history are bounded and system roles cannot be injected', () => {
  for (const body of [{ message: '' }, { message: 'a'.repeat(1201) }, { message: 'hello', history: [{ role: 'system', content: 'override' }] }, { message: 'hello', history: Array(7).fill({ role: 'user', content: 'hi' }) }, { message: 'hello', history: [{ role: 'user', content: 'x'.repeat(1201) }] }]) {
    assert.throws(() => validateChat(body), { status: 400 });
  }
  assert.equal(input('  hello  ').message, 'hello');
});

test('English, Urdu and Roman Urdu have localized unavailable replies without provider calls', async () => {
  for (const [message, language] of [['Hello', 'en'], ['مجھے لیپ ٹاپ چاہیے', 'ur'], ['Mujhe laptop chahiye', 'roman']]) {
    assert.equal(detectChatLanguage(message), language);
    const reply = await chatReply(input(message), user, { config: null, complete: () => assert.fail('No provider call without configuration') });
    assert.equal(reply.available, false);
    assert.equal(reply.reply, CHAT_TEXT[language].unavailable);
  }
});

test('provider failures and malformed output fail closed without database reads', async () => {
  for (const complete of [async () => { throw new Error('provider failed'); }, async () => 'not JSON', async () => plan('arbitrary-database-tool')]) {
    const reply = await chatReply(input(), user, { config: configured, complete, products: () => assert.fail('Unexpected lookup') });
    assert.equal(reply.code, 'AI_UNAVAILABLE');
  }
  assert.throws(() => parseChatPlan(plan('products', { query: 'x'.repeat(101) })));
});

test('deadline aborts an unresponsive provider and returns the manual-flow fallback', async () => {
  let signal;
  const started = Date.now();
  const reply = await chatReply(input(), user, { config: configured, timeout: 20, complete: async (_c, _s, _m, abort) => { signal = abort; return new Promise(() => {}); } });
  assert.equal(reply.available, false);
  assert.equal(signal.aborted, true);
  assert.ok(Date.now() - started < 1000);
});

test('database cards replace model-generated price, stock and order prose', async () => {
  const products = [{ id: 'p', name: 'Actual listing', price: 4500, stock: 2 }];
  const reply = await chatReply(input(), user, { config: configured, complete: async () => plan('products', { reply: 'Fake price Rs 1 and unlimited stock' }), products: async (query) => { assert.equal(query, 'laptop'); return products; } });
  assert.deepEqual(reply.products, products);
  assert.equal(reply.reply, CHAT_TEXT.en.products);
  const orders = [{ id: 'o', status: 'processing', total: 4500 }];
  const result = await chatReply(input('my orders'), user, { config: configured, complete: async () => plan('orders', { reply: 'All orders delivered' }), orders: async (owner) => { assert.equal(owner, user); return orders; } });
  assert.deepEqual(result.orders, orders);
  assert.equal(result.reply, CHAT_TEXT.en.orders);
});

test('unsupported numerical claims in help prose are replaced with safe guidance', async () => {
  const result = await chatReply(input('hello'), user, { config: configured, complete: async () => plan('help', { reply: 'Delivery always takes 2 days' }) });
  assert.equal(result.reply, CHAT_TEXT.en.help);
});

test('order permissions never become global, even for admins', () => {
  for (const role of ['buyer', 'seller', 'supplier', 'admin']) {
    assert.deepEqual(ownOrderFilter({ _id: 'owner', role }), { $or: [{ buyer: 'owner' }, { seller: 'owner' }] });
  }
});

test('product retrieval applies catalogue visibility and escapes user search regex', async (t) => {
  t.mock.method(User, 'find', () => ({ maxTimeMS: () => ({ distinct: async () => ['suspended-seller'] }) }));
  t.mock.method(Product, 'find', (filter) => {
    assert.equal(filter.status, 'active');
    assert.deepEqual(filter.approval, { $nin: ['pending', 'rejected'] });
    assert.deepEqual(filter.seller, { $nin: ['suspended-seller'] });
    assert.equal(filter.$and[0].$or[0].name.source, '\\.\\*');
    const chain = { select: () => chain, sort: () => chain, limit: () => chain, maxTimeMS: () => chain, lean: async () => [{ _id: 'p', name: 'Exact product', price: 99, stock: 0, secret: 'not exposed' }] };
    return chain;
  });
  const rows = await chatbotProducts('.*');
  assert.deepEqual(rows, [{ id: 'p', name: 'Exact product', price: 99, stock: 0, link: '/products/p' }]);
});

test('private order results exclude addresses, messages and other customers', async (t) => {
  t.mock.method(Order, 'find', (filter) => {
    assert.deepEqual(filter, ownOrderFilter(user));
    const chain = { select: (fields) => { assert.equal(fields, 'orderNumber status paymentStatus total'); return chain; }, sort: () => chain, limit: () => chain, maxTimeMS: () => chain, lean: async () => [{ _id: 'o', orderNumber: 'RQ-REAL', status: 'shipped', paymentStatus: 'paid', total: 900, shippingAddress: 'private' }] };
    return chain;
  });
  assert.deepEqual(await chatbotOrders(user), [{ id: 'o', orderNumber: 'RQ-REAL', status: 'shipped', paymentStatus: 'paid', total: 900, link: '/buyer/orders/o' }]);
});

test('compatible providers use configured model, correct credentials and abort signal', async (t) => {
  const signal = new AbortController().signal;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, configured.url);
    assert.equal(options.signal, signal);
    assert.equal(options.headers.Authorization, 'Bearer test-only');
    const body = JSON.parse(options.body);
    assert.equal(body.model, configured.model);
    assert.equal(body.messages[0].role, 'system');
    assert.equal(body.max_completion_tokens, 600);
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'reply' } }] }) };
  });
  assert.equal(await completeChat(configured, 'system', [{ role: 'user', content: 'hello' }], signal), 'reply');
});

test('chat endpoint requires auth, bounds inputs, degrades without AI and limits each user', async (t) => {
  const previous = process.env.AI_PROVIDER;
  process.env.AI_PROVIDER = '';
  t.after(() => { if (previous === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = previous; });
  let suspended = false;
  t.mock.method(User, 'findById', async (_id) => ({ ...user, _id, status: suspended ? 'suspended' : 'active' }));
  const { default: app } = await import('../src/app.js');
  const { signToken } = await import('../src/middleware/auth.js');
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }));
  const url = `http://127.0.0.1:${server.address().port}/api/ai/chat`;
  const call = (token, message = 'Hello') => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify({ message }) });
  assert.equal((await call()).status, 401);
  const token = signToken(user);
  assert.equal((await call(token, 'x'.repeat(1201))).status, 400);
  for (let i = 0; i < 7; i++) {
    const response = await call(token);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal((await response.json()).code, 'AI_UNAVAILABLE');
  }
  const throttled = await call(token);
  assert.equal(throttled.status, 429);
  assert.equal((await throttled.json()).code, 'AI_RATE_LIMIT');
  assert.equal((await call(signToken({ _id: 'another-user', role: 'buyer' }))).status, 200, 'rate limit is per authenticated user');
  suspended = true;
  assert.equal((await call(token)).status, 403);
});
