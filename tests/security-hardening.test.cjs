const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { startServer } = require('./helpers/safety-server.cjs');

test('inventory login rejects excess attempts and returns a short-lived HS256 token', async () => {
  const s = await startServer();
  try {
    const login = (password, headers = {}) => s.request('/api/login', {
      method: 'POST', body: { username: 'admin', password }, headers,
    });
    const good = await login('safety-test-password');
    assert.equal(good.status, 200);
    assert.equal(good.headers.get('cache-control'), 'no-store');
    const decoded = jwt.decode((await good.json()).token, { complete: true });
    assert.equal(decoded.header.alg, 'HS256');
    assert.equal(decoded.payload.exp - decoded.payload.iat, 12 * 60 * 60);
    for (let i = 0; i < 9; i++) {
      const bad = await login('wrong-password', { 'X-Forwarded-For': '198.51.100.' + (i + 1) + ', 203.0.113.8' });
      // The fixed trusted-hop address gets its own bucket.
      assert.equal(bad.status, 401);
    }
    assert.equal((await login('wrong-password', { 'X-Forwarded-For': '198.51.100.40, 203.0.113.8' })).status, 401);
    const limited = await login('safety-test-password', { 'X-Forwarded-For': '198.51.100.41, 203.0.113.8' });
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get('retry-after')) > 0);
    assert.equal((await login('safety-test-password', { 'X-Forwarded-For': '203.0.113.9' })).status, 200);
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
