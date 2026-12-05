const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { createRateLimitClientKey } = require('../rate-limit-client');
const { startServer } = require('./helpers/safety-server.cjs');

test('successful staff logins do not spend the failed-attempt budget', async () => {
  const s = await startServer({
    RAILWAY_PROJECT_ID: 'test-project',
    ANDREY_HASH: bcrypt.hashSync('viewer-test-password', 4),
  });
  try {
    const login = (username, password, ip = '203.0.113.8') => s.request('/api/login', {
      method: 'POST', body: { username, password }, headers: { 'X-Real-IP': ip },
    });
    const good = await login('admin', 'safety-test-password');
    assert.equal(good.status, 200);
    assert.equal(good.headers.get('cache-control'), 'no-store');
    const decoded = jwt.decode((await good.json()).token, { complete: true });
    assert.equal(decoded.header.alg, 'HS256');
    assert.equal(decoded.payload.exp - decoded.payload.iat, 12 * 60 * 60);
    for (let i = 0; i < 12; i++) {
      const session = i % 2 ? await login('admin', 'safety-test-password') : await login('andrey', 'viewer-test-password');
      assert.equal(session.status, 200);
    }
    for (let i = 0; i < 10; i++) assert.equal((await login('admin', 'wrong-password')).status, 401);
    const limited = await login('admin', 'safety-test-password');
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get('retry-after')) > 0);
    assert.equal((await login('admin', 'safety-test-password', '203.0.113.9')).status, 200);
  } finally { await s.close(); }
});

test('direct and Cloudflare Railway routes select distinct legitimate client addresses', () => {
  const railway = createRateLimitClientKey({ railwayIngress: true });
  const local = createRateLimitClientKey();
  const request = headers => ({ socket: { remoteAddress: '10.0.0.5' }, headers });
  for (const ip of ['203.0.113.8', '203.0.113.9']) {
    assert.equal(railway(request({ 'x-real-ip': ip })), ip);
    for (const cloudflareEdge of ['173.245.48.8', '2606:4700::8']) {
      assert.equal(railway(request({ 'x-real-ip': cloudflareEdge, 'cf-connecting-ip': ip })), ip);
    }
  }
  assert.equal(railway(request({ 'x-real-ip': '173.245.48.8' })), '173.245.48.8');
  assert.equal(local(request({})), '10.0.0.5');
  assert.equal(railway(request({ 'x-real-ip': '::ffff:203.0.113.8' })), '203.0.113.8');
});

test('two visitors behind the same Cloudflare edge have separate assistant quotas', async () => {
  const s = await startServer({ RAILWAY_PROJECT_ID: 'test-project' });
  try {
    const question = ip => s.request('/api/public/assistant-question', {
      method: 'POST',
      headers: { Host: 'heysmart.lv', 'X-Real-IP': '173.245.48.8', 'CF-Connecting-IP': ip },
      body: { question: 'Is Mini 3 in stock?', answer: 'Please check the catalog.', locale: 'en' },
    });
    for (let i = 0; i < 12; i++) assert.equal((await question('203.0.113.8')).status, 200);
    assert.equal((await question('203.0.113.8')).status, 429);
    const second = await question('203.0.113.9');
    assert.equal(second.status, 200);
    assert.ok((await second.json()).feedbackToken);
  } finally { await s.close(); }
});

test('inventory rejects other JWT algorithms and roles, and viewer cannot write', async () => {
  const s = await startServer();
  try {
    const secret = 'isolated-safety-test-secret';
    for (const token of [
      jwt.sign({ role: 'admin' }, secret, { algorithm: 'HS384' }),
      jwt.sign({ role: 'unknown' }, secret),
      jwt.sign({ role: 'admin' }, secret, { expiresIn: -1 }),
    ]) {
      assert.equal((await s.request('/api/data', { headers: { Authorization: 'Bearer ' + token } })).status, 401);
    }
    assert.equal((await s.request('/api/save', { role: 'viewer', method: 'POST', body: { key: 'products', data: [] } })).status, 403);
    assert.equal((await s.request('/api/data', { headers: { Authorization: '' } })).status, 401);
  } finally { await s.close(); }
});

test('invalid prices, quantities and nonfinite finance amounts cannot mutate data', async () => {
  const s = await startServer();
  try {
    const original = [{ id: 'p1', sellPrice: 100, lots: [{ qty: 2, buyPrice: 50 }] }];
    const save = data => s.request('/api/save', { method: 'POST', body: { key: 'products', data } });
    assert.equal((await save(original)).status, 200);
    for (const row of [
      { ...original[0], sellPrice: -1 },
      { ...original[0], refBuyPrice: -1 },
      { ...original[0], lots: {} },
      { ...original[0], sellPrice: 'Infinity' },
      { ...original[0], sellPrice: { $gt: 0 } },
      { ...original[0], lots: [{ qty: 1.5, buyPrice: 50 }] },
      { ...original[0], lots: [{ qty: 2, buyPrice: -1 }] },
    ]) {
      assert.equal((await save([row])).status, 400);
    }
    assert.deepEqual((await (await s.request('/api/data')).json()).products, original);
    assert.equal((await s.request('/api/finance/invoices/draft', { method: 'POST', body: {
      date: '2026-12-05', type: 'sale', amount: 'Infinity',
    } })).status, 400);
  } finally { await s.close(); }
});

test('normalizes valid amounts without letting a legacy product block an unrelated sale', async () => {
  const legacy = { id: 'legacy', sellPrice: 40, lots: [{ qty: 1.5, buyPrice: 10 }] };
  const noLots = { id: 'legacy-no-lots', stock: 2.5, sellPrice: 50, buyPrice: 20 };
  const selling = { id: 'selling', sellPrice: 100, lots: [{ qty: 3, buyPrice: 50 }] };
  const s = await startServer({}, dir => {
    fs.writeFileSync(path.join(dir, 'products.json'), JSON.stringify([legacy, selling, noLots]));
  });
  try {
    const data = await (await s.request('/api/data')).json();
    const sale = { id: 'sale', type: 'sale', productId: selling.id, qty: '1', price: '100', total: '100', costTotal: '105', profit: '-5' };
    const products = [legacy, { ...selling, refBuyPrice: '50', lots: [{ qty: '2', buyPrice: '50' }] }, noLots];
    const move = await s.request('/api/inventory/movement', {
      method: 'POST', body: { products, transactions: [sale], expectedFingerprints: data._meta.fingerprints },
    });
    assert.equal(move.status, 200, await move.text());
    const saved = await (await s.request('/api/data')).json();
    assert.deepEqual(saved.products[0], legacy);
    assert.deepEqual(saved.products[1], { ...selling, refBuyPrice: 50, lots: [{ qty: 2, buyPrice: 50 }] });
    assert.deepEqual(saved.products[2], noLots);
    assert.deepEqual(saved.transactions[0], { ...sale, qty: 1, price: 100, total: 100, costTotal: 105, profit: -5 });
  } finally { await s.close(); }
});

test('startup rolls back a v1 storage journal under its original validation rules', async () => {
  const legacy = { id: 'legacy', lots: [{ qty: 1.5, buyPrice: 10 }] };
  const s = await startServer({}, dir => {
    fs.writeFileSync(path.join(dir, '.inventory-write-journal.json'), JSON.stringify({
      version: 1, previous: { products: [legacy], transactions: [] },
    }));
  });
  try {
    assert.deepEqual((await (await s.request('/api/data')).json()).products, [legacy]);
    assert.equal(fs.existsSync(path.join(s.dir, '.inventory-write-journal.json')), false);
  } finally { await s.close(); }
});
