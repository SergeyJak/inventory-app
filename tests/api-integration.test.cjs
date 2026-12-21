const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const jwt = require('jsonwebtoken');

const root = path.resolve(__dirname, '..');
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inventory-api-test-'));
const port = 43117;
const baseUrl = `http://127.0.0.1:${port}`;
const jwtSecret = 'integration-test-secret';
const adminToken = jwt.sign({ username: 'admin', role: 'admin' }, jwtSecret, { expiresIn: '10m' });
const viewerToken = jwt.sign({ username: 'andrey', role: 'viewer' }, jwtSecret, { expiresIn: '10m' });

let server;

function headers(token) {
  return {
    'content-type': 'application/json',
    host: `127.0.0.1:${port}`,
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
}

async function request(pathname, options = {}) {
  return fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: { ...headers(options.token), ...(options.headers || {}) },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

async function json(response) {
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function waitForServer(child) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('server start timeout')), 10_000);
    const onData = chunk => {
      const text = String(chunk);
      if (text.includes('Inventory app running at')) {
        clearTimeout(timeout);
        child.stdout.off('data', onData);
        resolve();
      }
    };
    child.stdout.on('data', onData);
    child.once('exit', code => {
      clearTimeout(timeout);
      reject(new Error(`server exited before ready: ${code}`));
    });
  });
}

async function run() {
  server = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      DATA_DIR: dataDir,
      JWT_SECRET: jwtSecret,
      MONGODB_URI: '',
      MAXMIND_LICENSE_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stderr.on('data', chunk => process.stderr.write(`[api-test server] ${chunk}`));
  await waitForServer(server);

  for (const [locale, title, action] of [
    ['en', 'Customer reviews', 'Write a review'],
    ['ru', 'Отзывы покупателей', 'Оставить отзыв'],
  ]) {
    const catalog = await request('/'+locale);
    assert.equal(catalog.status,200);
    const html = await catalog.text();
    assert.ok(html.includes('<h2 id="reviews-title" data-i18n="reviews.title">'+title+'</h2>'));
    assert.ok(html.includes('aria-expanded="false">'+action+'</button>'));
  }
  for (const [pathname, locale] of [['/review','ru'],['/ru/review','ru'],['/en/review','en']]) {
    const reviewLink = await request(pathname, {redirect:'manual', headers:{'x-forwarded-host':'heysmart.lv'}});
    assert.equal(reviewLink.status,302);
    assert.equal(reviewLink.headers.get('location'),'/'+locale+'#customer-reviews');
    assert.equal(reviewLink.headers.get('cache-control'),'no-store');
  }
  const inventoryReviewLink = await request('/review', {redirect:'manual', headers:{'x-forwarded-host':'inv-app.up.railway.app'}});
  assert.equal(inventoryReviewLink.status,404);
  assert.equal((await request('/api/admin/reviews')).status,401);
  assert.equal((await request('/api/admin/reviews',{token:viewerToken})).status,403);

  let response = await request('/api/data');
  assert.equal(response.status, 401, 'anonymous inventory read must be rejected');

  response = await request('/api/save', {
    method: 'POST',
    token: viewerToken,
    body: { key: 'products', data: [] },
  });
  assert.equal(response.status, 403, 'viewer must not be allowed to mutate inventory');

  const products = [
    {
      id: 'light2-blue',
      productType: 'Лайт 2',
      color: 'Голубой',
      purchasePrice: 71,
      sellPrice: 100,
      renewalDate: '2026-10-15',
      lots: [{ id: 'lot-1', qty: 2, price: 71 }],
    },
    {
      id: 'light2-black-empty',
      productType: 'Лайт 2',
      color: 'Чёрный',
      purchasePrice: 71,
      sellPrice: 100,
      renewalDate: '2026-09-01',
      lots: [{ id: 'lot-2', qty: 0, price: 71 }],
    },
    {
      id: 'yandex-plus-12m',
      productType: 'Yandex Plus',
      color: '12 месяцев',
      purchasePrice: 31.5,
      sellPrice: 45,
      renewalDate: null,
      lots: [{ id: 'lot-plus', qty: 1, price: 31.5 }],
    },
  ];

  response = await request('/api/save', {
    method: 'POST',
    token: adminToken,
    body: { key: 'products', data: products },
  });
  assert.equal(response.status, 200, 'admin product save should succeed');
  const productSave = await json(response);
  assert.equal(productSave.ok, true, 'admin product save should confirm success');
  assert.equal(productSave.count, products.length, 'save response must confirm persisted product count');
  assert.equal(typeof productSave.fingerprint, 'string', 'save response must return a dataset fingerprint');
  assert.ok(productSave.fingerprint.length >= 32, 'dataset fingerprint must be non-empty');

  response = await request('/api/data', { token: adminToken });
  assert.equal(response.status, 200);
  const data = await json(response);
  const savedLight = data.products.find(product => product.id === 'light2-blue');
  assert.equal(savedLight.renewalDate, '2026-10-15', 'renewal date must survive save/read');
  assert.equal(savedLight.purchasePrice, 71, 'purchase price must survive save/read');
  assert.equal(savedLight.lots[0].qty, 2, 'stock lot must survive save/read');

  response = await request('/api/public/products');
  assert.equal(response.status, 200);
  let publicData = await json(response);
  assert.deepEqual(
    new Set(publicData.products.map(product => product.id)),
    new Set(['light2-blue', 'yandex-plus-12m']),
    'public API should expose only in-stock seeded products',
  );
  assert.equal(
    publicData.products.some(product => product.id === 'light2-black-empty'),
    false,
    'zero-stock product must stay hidden from public API',
  );
  const publicLight = publicData.products.find(product => product.id === 'light2-blue');
  assert.equal(publicLight.sellPrice, 100);
  assert.equal(publicLight.inStock, true);
  assert.equal('purchasePrice' in publicLight, false, 'purchase price must never leak publicly');
  assert.equal('renewalDate' in publicLight, false, 'renewal date must never leak publicly');
  assert.equal('lots' in publicLight, false, 'stock lots must never leak publicly');

  // Regression: real warehouse inventory must expose violet Mini 3 and
  // Black Street in public API and server-rendered product pages.
  const newStock = [
    { id: 'mini3-gray', productType: 'Мини 3', color: 'Серый',
      sellPrice: 150, lots: [{ qty: 2, buyPrice: 97, date: '2026-10-23' }] },
    { id: 'mini3-violet', productType: 'Мини 3', color: 'Фиолетовый',
      sellPrice: 140, lots: [{ qty: 2, buyPrice: 105, date: '2026-11-15' }] },
    { id: 'street-black', productType: 'Street', color: 'Чёрный',
      sellPrice: 180, lots: [{ qty: 2, buyPrice: 102, date: '2026-11-15' }] },
    { id: 'mini-pro-blue', productType: 'Мини Про', color: 'Голубой',
      sellPrice: 180, lots: [{ qty: 1, buyPrice: 125, date: '2026-11-17' }] },
  ];
  response = await request('/api/save', {
    method: 'POST', token: adminToken, body: { key: 'products', data: [...products, ...newStock] },
  });
  assert.equal(response.status, 200, 'warehouse seed should be accepted');
  response = await request('/api/public/products');
  publicData = await json(response);
  assert.equal(publicData.products.find(p => p.id === 'mini3-violet')?.sellPrice, 140);
  assert.equal(publicData.products.find(p => p.id === 'street-black')?.sellPrice, 180);
  assert.equal(publicData.products.find(p => p.id === 'mini3-violet')?.inStock, true);
  assert.equal(response.headers.get('cache-control'), 'no-store, max-age=0', 'stock API must never cache availability');
  assert.equal(publicData.products.find(p => p.id === 'mini-pro-blue')?.sellPrice, 180);

  response = await request('/ru/yandex-station-mini-3?color=violet');
  assert.equal(response.status, 200, 'violet Mini 3 product page should render');
  const mini3Html = await response.text();
  assert.ok(mini3Html.includes('id="hero-image" src="/images/catalog/mini-3/violet/transparent.webp"'));
  assert.match(mini3Html, /id="model-price">140 €/);
  assert.ok(mini3Html.toLowerCase().includes('фиолетовый'), 'server HTML should name violet stock');

  response = await request('/ru/yandex-station-street?color=black');
  assert.equal(response.status, 200, 'black Street product page should render');
  const streetHtml = await response.text();
  assert.ok(streetHtml.includes('id="hero-image" src="/images/catalog/street/black/gallery-front.webp"'));
  assert.match(streetHtml, /id="model-price">180 €/);

  response = await request('/ru/yandex-station-mini-3-pro?color=blue');
  assert.equal(response.status, 200, 'blue Mini Pro product page should render');
  const blueMiniProHtml = await response.text();
  assert.ok(blueMiniProHtml.includes('id="hero-image" src="/images/catalog/mini-pro/blue/gallery-front.webp"'));
  assert.match(blueMiniProHtml, /id="model-price">180 €/);
  assert.ok(blueMiniProHtml.toLowerCase().includes('голубой'));

  response = await request('/?model=miniPro&color=1', {
    headers: { 'x-forwarded-host': 'heysmart.lv' }, redirect: 'manual',
  });
  assert.equal(response.status, 301, 'legacy Mini Pro catalog link should redirect');
  assert.equal(response.headers.get('location'), '/ru/yandex-station-mini-3-pro?color=blue',
    'redirect must preserve the selected stocked blue color');

  response = await request('/api/save', {
    method: 'POST', token: adminToken, body: { key: 'products', data: products },
  });
  assert.equal(response.status, 200, 'restore original seeded products after catalog checks');

  const updatedProducts = products.map(product => product.id === 'yandex-plus-12m'
    ? { ...product, sellPrice: 49 }
    : product);
  response = await request('/api/save', {
    method: 'POST',
    token: adminToken,
    body: { key: 'products', data: updatedProducts },
  });
  assert.equal(response.status, 200);

  response = await request('/api/public/products');
  publicData = await json(response);
  assert.equal(
    publicData.products.find(product => product.id === 'yandex-plus-12m').sellPrice,
    49,
    'storefront price must follow admin sellPrice without deploy',
  );

  const transactions = [
    {
      id: 'sale-1',
      type: 'sale',
      date: '2026-09-10T10:00:00.000Z',
      productId: 'light2-blue',
      qty: 1,
      total: 100,
      costTotal: 71,
      profit: 29,
    },
    {
      id: 'sale-2',
      type: 'sale',
      date: '2026-09-10T11:00:00.000Z',
      productId: 'yandex-plus-12m',
      qty: 1,
      total: 49,
      costTotal: 31.5,
      profit: 17.5,
    },
  ];
  response = await request('/api/save', {
    method: 'POST',
    token: adminToken,
    body: { key: 'transactions', data: transactions },
  });
  assert.equal(response.status, 200);

  response = await request('/api/reports/sales?groupBy=month&years=2026', { token: adminToken });
  assert.equal(response.status, 200);
  const report = await json(response);
  assert.equal(report.totals.qty, 2);
  assert.equal(report.totals.revenue, 149);
  assert.equal(report.totals.cost, 102.5);
  assert.equal(report.totals.profit, 46.5);

  const financeClients = [
    { id: 'client-001', email: 'first@example.com' },
    { id: 'client-003', email: 'third@example.com' },
  ];
  response = await request('/api/save', {
    method: 'POST',
    token: adminToken,
    body: { key: 'subAccounts', data: financeClients },
  });
  assert.equal(response.status, 200);

  response = await request('/api/finance/income', {
    method: 'POST',
    token: adminToken,
    body: {
      ownerId: 'client-001',
      payment: {
        id: 'payment-001',
        type: 'subscription',
        date: '2026-09-12',
        amount: 35,
        invoiceNo: 'HS-2026-001',
        note: 'first invoice',
        createdAt: '2026-09-12T10:00:00.000Z',
      },
    },
  });
  assert.equal(response.status, 200, 'first standalone finance income should succeed');

  response = await request('/api/finance/income', {
    method: 'POST',
    token: adminToken,
    body: {
      ownerId: 'client-003',
      payment: {
        id: 'payment-003',
        type: 'setup_subscription',
        date: '2026-09-19',
        amount: 60,
        invoiceNo: 'HS-2026-003',
        note: 'third invoice',
        createdAt: '2026-09-19T10:00:00.000Z',
      },
    },
  });
  assert.equal(response.status, 200, 'atomic finance income append should succeed');

  response = await request('/api/finance/ledger', { token: adminToken });
  const financeData = await json(response);
  assert.equal(
    financeData.income.find(item => item.id === 'payment-001')?.invoiceNo,
    'HS-2026-001',
    'adding 003 must not erase existing 001'
  );
  assert.equal(
    financeData.income.find(item => item.id === 'payment-003')?.invoiceNo,
    'HS-2026-003',
    'new payment must be stored in standalone Finance'
  );
  assert.equal(
    financeData.income.find(item => item.id === 'payment-003')?.ownerId,
    'client-003',
    'standalone Finance must keep the account reference'
  );

  response = await request('/api/data', { token: adminToken });
  const accountsAfterFinanceWrite = await json(response);
  const thirdClient = accountsAfterFinanceWrite.subAccounts.find(item => item.id === 'client-003');
  assert.equal(
    Array.isArray(thirdClient.financePayments) ? thirdClient.financePayments.length : 0,
    0,
    'Finance writes must not mutate subAccounts'
  );

  response = await request('/api/finance/income', {
    method: 'POST',
    token: adminToken,
    body: {
      ownerId: 'client-003',
      payment: {
        id: 'payment-duplicate-invoice',
        type: 'subscription',
        date: '2026-09-19',
        amount: 35,
        invoiceNo: 'HS-2026-001',
        note: '',
        createdAt: '2026-09-19T10:01:00.000Z',
      },
    },
  });
  assert.equal(response.status, 409, 'duplicate invoice number must be rejected');

  response = await request('/api/finance/income/client-003/payment-003', {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(response.status, 200, 'atomic finance delete should succeed');

  response = await request('/api/finance/ledger', { token: adminToken });
  const afterFinanceDelete = await json(response);
  assert.equal(
    afterFinanceDelete.income.find(item => item.id === 'payment-001')?.invoiceNo,
    'HS-2026-001',
    'deleting 003 must not erase 001',
  );
  assert.equal(
    afterFinanceDelete.income.some(item => item.id === 'payment-003'),
    false,
    'deleted Finance entry must disappear from standalone ledger',
  );

  response = await request('/api/data', { token: adminToken });
  const accountsAfterFinanceDelete = await json(response);
  assert.equal(
    Array.isArray(accountsAfterFinanceDelete.subAccounts.find(item => item.id === 'client-001').financePayments),
    false,
    'Finance delete must not mutate Accounts storage',
  );

  response = await request('/api/save', {
    method: 'POST',
    token: adminToken,
    body: { key: 'financeIncome', data: [] },
  });
  assert.equal(response.status, 403, 'generic save must be forbidden for Finance collections');

  response = await request('/api/save', {
    method: 'POST',
    token: adminToken,
    body: { key: 'totallyUnknown', data: [] },
  });
  assert.equal(response.status, 400);

  console.log('inventory API integration regression passed');
}

run()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    if (server && !server.killed) server.kill('SIGTERM');
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
