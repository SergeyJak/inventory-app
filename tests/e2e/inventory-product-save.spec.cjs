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
