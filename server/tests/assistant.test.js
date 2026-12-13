import test from 'node:test';
import assert from 'node:assert/strict';
import { getAIConfig } from '../src/config/ai.js';
import { assistantReply, validateMessages, ownOrderFilter, tools, linksFrom, UNAVAILABLE, LIMITS } from '../src/utils/assistant.js';
import { sanitizeExtraction, draftLink } from '../src/utils/extract.js';
import { matchRequest } from '../src/routes/requests.js';
import { forecastFromWeeks } from '../src/routes/misc.js';
import { chatWithTools } from '../src/utils/ai-provider.js';
import { User } from '../src/models/index.js';

const buyer = { _id: 'owner-id', role: 'buyer' };
const configured = { provider: 'groq', key: 'test-only', url: 'https://api.groq.com/openai/v1', model: 'chosen-model', fastModel: 'chosen-model', timeout: 8000 };
const msgs = (text) => [{ role: 'user', content: text }];

test('any provider works once AI_PROVIDER, AI_MODEL and its key are set; local models need no key', () => {
  assert.equal(getAIConfig({}), null);
  assert.equal(getAIConfig({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'k' }), null, 'model is required');
  assert.equal(getAIConfig({ AI_PROVIDER: 'xai', AI_MODEL: 'm', OPENAI_API_KEY: 'k' }), null, 'keys never cross providers');
  for (const p of ['openai', 'gemini', 'grok', 'groq', 'openrouter', 'claude']) assert.equal(getAIConfig({ AI_PROVIDER: p, AI_MODEL: 'm', AI_API_KEY: 'k' }).model, 'm');
  assert.equal(getAIConfig({ AI_PROVIDER: 'ollama', AI_MODEL: 'llama3.2' }).url, 'http://localhost:11434/v1');
  assert.equal(getAIConfig({ AI_PROVIDER: 'custom', AI_MODEL: 'm' }), null, 'custom needs AI_BASE_URL');
});

test('messages are bounded to the last 12, 1000 chars each, user last', () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x'.repeat(1500) }));
  many.push({ role: 'user', content: 'hi' });
  const out = validateMessages({ messages: many });
  assert.ok(out.length <= LIMITS.messages && out[0].role === 'user' && out.every((m) => m.content.length <= 1000));
  for (const body of [{}, { messages: [] }, { messages: [{ role: 'system', content: 'x' }] }, { messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }] }]) assert.throws(() => validateMessages(body), { status: 400 });
});

test('without configuration the fallback reply and links are returned without any model call', async () => {
  const out = await assistantReply(msgs('hello'), null, { config: null, chat: () => assert.fail('no call') });
  assert.equal(out.reply, UNAVAILABLE);
  assert.ok(out.links.some((l) => l.url === '/products'));
});

test('tool loop runs tools, returns the final text and server-built links', async () => {
  let round = 0;
  const chat = async (_c, _s, convo) => {
    round += 1;
    if (round === 1) return { text: '', toolCalls: [{ id: 't1', name: 'search_products', args: { query: 'laptop', maxPrice: 50000 } }], message: { role: 'assistant', content: '' } };
    assert.equal(convo.at(-1).role, 'tool');
    return { text: 'Yeh 1 laptop mila.', toolCalls: [], message: {} };
  };
  const fake = { search_products: async (args) => { assert.equal(args.maxPrice, 50000); return { products: [{ name: 'Dell Latitude', price: 45000, url: '/products/p1' }] }; } };
  const out = await assistantReply(msgs('mujhe 50 hazar tak ka laptop chahiye'), null, { config: configured, chat, tools: fake });
  assert.equal(out.reply, 'Yeh 1 laptop mila.');
  assert.deepEqual(out.links, [{ label: 'Dell Latitude', url: '/products/p1' }]);
});

test('tool loop stops after 4 rounds and provider errors fall back', async () => {
  const loop = async () => ({ text: '', toolCalls: [{ id: 'x', name: 'how_reqora_works', args: {} }], message: { role: 'assistant', content: '' } });
  assert.equal((await assistantReply(msgs('hi'), null, { config: configured, chat: loop, tools: { how_reqora_works: async () => ({ text: 'x' }) } })).reply, UNAVAILABLE);
  assert.equal((await assistantReply(msgs('hi'), null, { config: configured, chat: async () => { throw new Error('down'); } })).reply, UNAVAILABLE);
});

test('guests are asked to sign in for orders and requests; orders stay private even for admins', async () => {
  for (const name of ['get_my_orders', 'get_order', 'get_my_requests']) assert.match((await tools[name]({ orderNumber: 'RQ-1' }, null)).error, /sign in/i);
  assert.deepEqual(linksFrom('get_my_orders', await tools.get_my_orders({}, null)), [{ label: 'Sign in', url: '/login' }]);
  for (const role of ['buyer', 'seller', 'admin']) assert.deepEqual(ownOrderFilter({ _id: 'u', role }), { $or: [{ buyer: 'u' }, { seller: 'u' }] });
});

test('extraction is sanitised against real categories and builds a prefilled draft link', () => {
  const cats = [{ _id: 'c1', name: 'Laptops' }];
  const f = sanitizeExtraction({ title: ' Dell laptop ', category: 'laptops', brand: 'Dell', condition: 'Any', quantity: '2', minBudget: null, maxBudget: '80,000', specs: ['Processor: i5', { label: 'RAM', value: '16GB' }], deliveryCity: 'Lahore' }, cats);
  assert.deepEqual(f, { title: 'Dell laptop', category: 'c1', categoryName: 'Laptops', brand: 'Dell', condition: 'any', quantity: 2, minBudget: null, maxBudget: 80000, specs: ['Processor: i5', 'RAM: 16GB'], deliveryCity: 'Lahore' });
  assert.equal(sanitizeExtraction({ category: 'Invented', quantity: 0, maxBudget: 'a lot' }, cats).category, null);
  const link = new URL(draftLink(f, 'mujhe 2 Dell laptop chahiye'), 'http://x');
  assert.equal(link.pathname, '/buyer/requests/new');
  assert.equal(link.searchParams.get('budget'), '80000');
});

test('seller match score is explained by its reasons', () => {
  const products = [{ name: 'Dell Latitude laptop', brand: 'Dell', category: 'c1', stock: 3 }, { name: 'HP laptop', brand: 'HP', category: 'c1', stock: 0 }];
  const m = matchRequest({ title: 'Dell laptop i5', brand: 'Dell', category: 'c1' }, products);
  assert.deepEqual(m.reasons, ['Same category', 'You sell Dell', "2 of your products match 'dell'", 'In stock in this category']);
  assert.equal(m.score, 40 + 20 + 20 + 15);
  assert.equal(matchRequest({ title: 'Shoes', category: 'c9' }, products).score, 0);
});

test('forecast is a range from the moving average and the linear trend', () => {
  const f = forecastFromWeeks([0, 0, 0, 0, 2, 2, 2, 2, 2, 2, 2, 2]);
  assert.deepEqual(f, { low: 8, high: 9 });
});

test('OpenAI-compatible tool calls are parsed and sent with the configured model and key', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, `${configured.url}/chat/completions`);
    assert.equal(options.headers.Authorization, 'Bearer test-only');
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'chosen-model');
    assert.equal(body.tools[0].type, 'function');
    return { ok: true, json: async () => ({ choices: [{ message: { content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'search_products', arguments: '{"query":"laptop"}' } }] } }] }) };
  });
  const out = await chatWithTools(configured, 'sys', msgs('hi'), [{ name: 'search_products', description: 'd', parameters: { type: 'object', properties: {} } }], new AbortController().signal);
  assert.deepEqual(out.toolCalls, [{ id: 'c1', name: 'search_products', args: { query: 'laptop' } }]);
});

test('chat endpoint: guests allowed, no key -> 200 fallback, rate limited per user', async (t) => {
  const previous = process.env.AI_PROVIDER;
  process.env.AI_PROVIDER = '';
  t.after(() => { if (previous === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = previous; });
  t.mock.method(User, 'findById', async (_id) => ({ ...buyer, _id, status: 'active' }));
  const { default: app } = await import('../src/app.js');
  const { signToken } = await import('../src/middleware/auth.js');
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }));
  const url = `http://127.0.0.1:${server.address().port}/api/ai/chat`;
  const call = (token, content = 'Hello') => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify({ messages: [{ role: 'user', content }] }) });
  const guest = await call();
  assert.equal(guest.status, 200);
  assert.equal((await guest.json()).reply, UNAVAILABLE);
  const token = signToken(buyer);
  for (let i = 0; i < 20; i++) assert.equal((await call(token)).status, 200);
  const throttled = await call(token);
  assert.equal(throttled.status, 429);
  assert.equal((await call(signToken({ _id: 'another-user', role: 'buyer' }))).status, 200);
});

test('admin AI settings: key encrypted at rest, never shown in full, blank key keeps the saved one', async () => {
  const { encrypt, decrypt, publicView, validateAIInput, configFromStored } = await import('../src/utils/ai-settings.js');
  const blob = encrypt('sk-secret-1234');
  assert.ok(!blob.includes('sk-secret'));
  assert.equal(decrypt(blob), 'sk-secret-1234');
  const { value } = validateAIInput({ provider: 'gemini', model: 'gemini-2.0-flash', apiKey: 'sk-secret-1234' });
  const view = publicView(value);
  assert.equal(view.keyHint, '••••1234');
  assert.ok(!JSON.stringify(view).includes('sk-secret'));
  assert.equal(validateAIInput({ provider: 'gemini', model: 'x', apiKey: '' }, value).value.keyEnc, value.keyEnc);
  assert.equal(validateAIInput({ provider: 'gemini', model: 'x', clearKey: true }, value).value.keyEnc, '');
  assert.equal(configFromStored(value).key, 'sk-secret-1234');
  assert.equal(configFromStored({ ...value, enabled: false }), null);
  assert.ok(validateAIInput({ provider: 'nope' }).error);
  assert.ok(validateAIInput({ provider: 'custom', baseUrl: 'ftp://x' }).error);
});
