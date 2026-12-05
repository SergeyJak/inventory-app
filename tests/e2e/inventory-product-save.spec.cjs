const { test, expect } = require('@playwright/test');

test('product form keeps edits through an expired session and only confirms a saved response', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('inv_token', 'e2e-expired');
    localStorage.setItem('inv_role', 'admin');
  });
  await page.route('**/api/data', route => route.fulfill({ json: {
    products: [],
    _meta: { fingerprints: { products: 'current-data-version' } },
  } }));
  let attempts = 0;
  let completeSave;
  const secondResponse = new Promise(resolve => { completeSave = resolve; });
  await page.route('**/api/save', async route => {
    attempts++;
    if (attempts === 1) return route.fulfill({ status: 401, json: { error: 'Token invalid or expired' } });
    await secondResponse;
    return route.fulfill({ json: { ok: true, fingerprint: 'saved-data-version' } });
  });

  await page.goto('/index.html#/products');
  await expect(page.locator('body')).not.toHaveClass(/app-routing-pending/);
  await page.locator('#product-form').evaluate(form => {
    for (const [id, value] of [['p-buy', '50'], ['p-sell', '100'], ['p-date', '2026-12-05']]) {
      const field = form.querySelector('#' + id);
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  const save = page.locator('#save-product-btn');
  await expect(save).toBeEnabled();
  await save.click();
  const expired = page.locator('#product-session-expired');
  await expect(expired).toBeVisible();
  await expect(expired.getByRole('link')).toHaveAttribute('target', '_blank');
  await expect(page.locator('#p-sell')).toHaveValue('100');
  await expect(page.locator('#products-tbody')).toContainText('Список пуст');

  await page.evaluate(() => localStorage.setItem('inv_token', 'e2e-renewed'));
  await save.click();
  try {
    await expect(save).toBeDisabled();
    await expect(page.locator('#p-sell')).toHaveValue('100');
    await expect(page.locator('#products-tbody')).toContainText('Список пуст');
  } finally {
    completeSave();
  }
  await expect(page.locator('#p-sell')).toHaveValue('');
  await expect(expired).toBeHidden();
  await expect(page.locator('#toast')).toContainText('добавлен');
});

test('opening the stock view never rewrites an incompatible legacy row, and another item can sell', async ({ page }) => {
  const historical = { id: 'old', productType: 'Лайт 2', color: 'Розовый', stock: 1.5, sellPrice: 70, buyPrice: 25 };
  const selling = { id: 'selling', productType: 'Мини 3', color: 'Серый', sellPrice: 100, lots: [{ qty: 3, buyPrice: 50 }] };
  await page.addInitScript(() => {
    localStorage.setItem('inv_token', 'e2e-admin');
    localStorage.setItem('inv_role', 'admin');
  });
  await page.route('**/api/data', route => route.fulfill({ json: {
    products: [historical, selling],
    _meta: { fingerprints: { products: 'products-version', transactions: 'transactions-version' } },
  } }));
  let unsolicitedSaves = 0;
  let movement;
  await page.route('**/api/save', route => {
    unsolicitedSaves++;
    return route.fulfill({ status: 400, json: { error: 'Unexpected write on page load' } });
  });
  await page.route('**/api/inventory/movement', route => {
    movement = route.request().postDataJSON();
    return route.fulfill({ json: { ok: true, fingerprints: { products: 'new-products', transactions: 'new-sales' } } });
  });
  await page.goto('/index.html#/products');
  await expect(page.locator('body')).not.toHaveClass(/app-routing-pending/);
  await expect(page.locator('#products-tbody')).toContainText('Требует проверки (1,5 шт.)');
  await page.evaluate(() => { location.hash = '#/dashboard'; });
  const stock = page.locator('#stock-tbody');
  await expect(stock).toBeVisible();
  await expect(stock).toContainText('Требует проверки (1,5 шт.)');
  await page.evaluate(() => { location.hash = '#/sales'; });
  await page.locator('#sale-product').selectOption('selling');
  await page.evaluate(() => {
    for (const [id, value] of [['sale-qty', '1'], ['sale-date', '2026-12-05']]) {
      const field = document.getElementById(id);
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await page.locator('#record-sale-btn').click();
  await expect(page.locator('#toast')).toContainText('Продано');
  expect(unsolicitedSaves).toBe(0);
  expect(movement.products[0]).toEqual(historical);
  expect(movement.products[1].lots[0].qty).toBe(2);
  expect(movement.transactions[0].profit).toBe(50);
});

test('legacy import confirms the server writes and redraws the inventory without a second write', async ({ page }, testInfo) => {
  if (testInfo.project.name === 'mobile-chromium') await page.setViewportSize({ width: 320, height: 480 });
  await page.addInitScript(() => {
    localStorage.setItem('inv_token', 'e2e-admin');
    localStorage.setItem('inv_role', 'admin');
  });
  const old = { id: 'legacy', productType: 'Лайт 2', color: 'Розовый', stock: 2, buyPrice: 40, sellPrice: 90 };
  const writes = [];
  await page.route('**/api/data', route => route.fulfill({ json: {
    products: [],
    _meta: { fingerprints: { products: 'products-version', transactions: 'tx-version', andreyReturns: 'returns-version' } },
  } }));
  await page.route('**/api/save', route => {
    writes.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true, fingerprint: 'new-version' } });
  });
  await page.goto('/index.html#/products');
  await expect(page.locator('body')).not.toHaveClass(/app-routing-pending/);
  await page.evaluate(() => migrateFromLocalStorage());
  await page.locator('#import-json').evaluate((input, value) => { input.value = value; }, JSON.stringify({ p: [old] }));
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  if (testInfo.project.name === 'mobile-chromium') {
    // The wide table must scroll in its own region, not enlarge the page.
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
  const submit = dialog.getByRole('button', { name: /Импортировать/ });
  await expect(submit).toBeInViewport({ ratio: 1 });
  if (testInfo.project.name === 'mobile-chromium') await submit.tap();
  else await submit.click();
  await expect(page.locator('#toast')).toContainText('Импортировано: 1 товаров');
  await expect(page.locator('#products-tbody')).toContainText('Лайт 2');
  await expect(page.locator('#import-modal')).toBeHidden();
  expect(writes.map(item => item.key).sort()).toEqual(['andreyReturns', 'products', 'transactions']);
  expect(writes.find(item => item.key === 'products').data).toEqual([old]);
});
