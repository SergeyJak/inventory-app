const { test, expect } = require('@playwright/test');

test.describe('HeySmart storefront safety net', () => {
  let pageErrors;

  test.beforeEach(async ({ page }) => {
    pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#model-switcher .model-btn').first()).toBeVisible();
  });

  test.afterEach(async () => {
    expect(pageErrors, `Unexpected browser errors:\n${pageErrors.join('\n')}`).toEqual([]);
  });

  test('catalog root keeps Russian SEO locale even with saved English preference', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('catalogLanguage', 'en'));
    await page.reload({ waitUntil: 'domcontentloaded' });

    await expect(page).toHaveTitle('Купить колонку Алиса в Риге и Латвии | HeySmart');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    await expect(page.locator('#language-switcher a[hreflang="en"]')).toBeVisible();
  });

  test('starting price stays readable on short phones and reformats when language changes', async ({ page }) => {
    await page.route('**/api/public/products', route => route.fulfill({ json: { products: [
      { id: 'lite', productType: 'Light 2', color: 'blue', sellPrice: 99.9, inStock: true },
      { id: 'mini', productType: 'Mini 3', color: 'gray', sellPrice: 140.5, inStock: true },
    ] } }));
    const strip = page.locator('#catalog-purchase-strip');
    const fab = page.locator('#assistant-fab');
    for (const [width, height] of [[320, 640], [375, 667]]) {
      await page.setViewportSize({ width, height });
      for (const url of ['/ru', '/en']) {
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await expect(strip).toBeVisible();
        await expect(fab).toHaveCSS('position', 'static');
        const a = await strip.boundingBox();
        const b = await fab.boundingBox();
        expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
      }
    }
    const price = page.locator('#catalog-purchase-price');
    await expect(price).toHaveText('99.9 €');
    await page.locator('#language-switcher button[data-lang="lv"]').click();
    await expect(price).toHaveText('99,9 €');
    await expect(strip).toContainText('ar Alisi');
    await fab.click();
    await expect(page.locator('#assistant-panel')).toHaveClass(/open/);
  });

  test('starting price label clears on empty stock and returns when stock returns', async ({ page }) => {
    const strip = page.locator('#catalog-purchase-strip');
    const prefix = strip.locator('.purchase-strip__price span').first();
    await expect(strip).toBeVisible();
    await expect(prefix).toHaveText('Колонки с Алисой от');
    await page.route('**/api/public/products', route => route.fulfill({ json: { products: [] } }));
    await page.evaluate(() => refreshCatalog());
    await expect(strip).toBeHidden();
    await expect(prefix).toHaveText('');
    await expect(page.locator('#catalog-purchase-price')).toHaveText('');
    await page.unroute('**/api/public/products');
    await page.evaluate(() => refreshCatalog());
    await expect(strip).toBeVisible();
    await expect(prefix).toHaveText('Колонки с Алисой от');
  });

  test('cached catalog markup still renders the starting price', async ({ page }) => {
    await page.route('**/en', async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace('id="catalog-purchase-prefix"', 'data-i18n="purchaseStrip.from"');
      await route.fulfill({ response, body });
    });
    await page.goto('/en', { waitUntil: 'domcontentloaded' });
    const strip = page.locator('#catalog-purchase-strip');
    await expect(strip).toBeVisible();
    await expect(strip.locator('.purchase-strip__price span').first()).toHaveText('Smart speakers with Alice from');
    await expect(page.locator('#finder-submit')).toHaveText('Find my speaker');
  });

  test('catalog still renders known speaker models', async ({ page }) => {
    const modelButtons = page.locator('#model-switcher .model-btn');
    await expect(modelButtons).toHaveCount(3);
    await expect(page.locator('#showroom')).toBeVisible();
    await expect(page.locator('#hero-image')).toBeVisible();

    const switcherText = (await page.locator('#model-switcher').innerText()).toLowerCase();
    expect(switcherText).not.toContain('yandex plus');
    expect(switcherText).not.toContain('яндекс плюс');
  });


  test('living scenes respond to user input and handle sold-out stock', async ({ page }) => {
    const stage = page.locator('.living-stage');
    const link = page.locator('#living-scene-link');
    await expect(page.locator('#living-scenes')).toBeVisible();
    await expect(stage).toHaveAttribute('data-scene', 'morning');

    await page.locator('[data-living-scene="music"]').click();
    await expect(stage).toHaveAttribute('data-scene', 'music');
    await expect(page.locator('#living-scene-title')).toContainText('настроение');
    await expect(page.locator('#living-scene-image')).toHaveAttribute('src', /mini-3\/gray\/01\.webp/);
    await expect(page.locator('[data-living-scene="music"]')).toHaveAttribute('aria-pressed', 'true');

    await page.route('**/api/public/products', route => route.fulfill({ json: { products: [
      { id: 'light', productType: 'Light 2', color: 'blue', sellPrice: 100, inStock: true },
      { id: 'mini', productType: 'Mini 3', color: 'gray', sellPrice: 140, inStock: false },
      { id: 'pro', productType: 'Mini 3 Pro', color: 'green', sellPrice: 180, inStock: true },
      { id: 'street', productType: 'Street', color: 'black', sellPrice: 180, inStock: false },
    ] } }));
    await page.evaluate(() => refreshCatalog());
    await expect(link).toHaveAttribute('href', '#smart-finder');
    await expect(link).toHaveAttribute('data-stock-status', 'other');

    await page.locator('[data-living-scene="home"]').click();
    await expect(stage).toHaveAttribute('data-scene', 'home');
    await expect(link).toHaveAttribute('href', '/ru/yandex-station-mini-3-pro');
    await expect(page.locator('#living-scene-note')).toContainText('совместимые');
    await expect(page.locator('#living-scene-image')).toHaveAttribute('src', /mini-pro\/green\/01\.webp/);
  });

  test('a cached dictionary without scenes leaves the stock finder link usable', async ({ page }) => {
    await page.route('**/i18n.js?*', async route => {
      const response = await route.fetch();
      const withoutScenes = 'for (const lang of Object.values(window.catalogTranslations)) delete lang.sections.living;';
      await route.fulfill({ response, body: await response.text() + '\n' + withoutScenes });
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.evaluate(() => refreshCatalog());
    await expect(page.locator('#living-controls')).toBeHidden();
    await expect(page.locator('#living-scene-title')).toBeVisible();
    await expect(page.locator('#living-scene-link')).toHaveAttribute('href', '#smart-finder');
  });

  test('scenes pause and resume while the pointer and focus stay on the button', async ({ page }) => {
    const pause = page.locator('#living-pause');
    await pause.click();
    await expect(pause).toHaveAttribute('aria-pressed', 'true');
    await expect(pause).toHaveText('Продолжить');
    await expect(page.locator('.living-orbit')).toHaveCSS('animation-play-state', 'paused');
    await expect(page.locator('.living-wave i').first()).toHaveCSS('animation-play-state', 'paused');
    await expect(page.locator('#living-scene-image')).toHaveCSS('animation-play-state', 'paused');

    const stage = page.locator('.living-stage');
    const pausedScene = await stage.getAttribute('data-scene');
    await pause.click();
    await expect(pause).toBeFocused();
    await expect(pause).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.living-orbit')).toHaveCSS('animation-play-state', 'running');
    await expect(stage).not.toHaveAttribute('data-scene', pausedScene, { timeout: 12000 });
  });

  test('choosing a scene keeps playback running unless the visitor paused it', async ({ page }) => {
    const stage = page.locator('.living-stage');
    const orbit = page.locator('.living-orbit');
    const pause = page.locator('#living-pause');
    const music = page.locator('[data-living-scene="music"]');

    await music.click();
    await expect(music).toBeFocused();
    await expect(stage).toHaveAttribute('data-scene', 'music');
    await expect(orbit).toHaveCSS('animation-play-state', 'running');
    await expect(stage).toHaveAttribute('data-scene', 'home', { timeout: 12000 });

    await pause.click();
    await page.locator('[data-living-scene="travel"]').click();
    await expect(stage).toHaveAttribute('data-scene', 'travel');
    await expect(pause).toHaveAttribute('aria-pressed', 'true');
    await expect(orbit).toHaveCSS('animation-play-state', 'paused');
  });

  test('living scenarios localize and support reduced motion', async ({ page }) => {
    await page.evaluate(() => { currentLang = 'en'; applyStaticTranslations(); });
    await expect(page.locator('#living-title')).toHaveText('One day. So many little possibilities.');
    await page.locator('[data-living-scene="travel"]').click();
    await expect(page.locator('#living-scene-title')).toContainText('Take familiar moments');
    await expect(page.locator('#living-scene-link')).toHaveAttribute('href', '/en/yandex-station-street');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#living-pause')).toBeHidden();
    await page.locator('[data-living-scene="home"]').click();
    await expect(page.locator('.living-stage')).toHaveAttribute('data-scene', 'home');
    await expect(page.locator('#living-scenes')).not.toHaveClass(/living-playing/);
    await expect(page.locator('.quick-card').first()).toBeVisible();
  });

  test('colors remain selectable and update the active product image', async ({ page }) => {
    const colors = page.locator('#color-gallery .thumb');
    await expect(colors).toHaveCount(2);

    await colors.nth(1).click();
    await expect(colors.nth(1)).toHaveClass(/active/);
    await expect(page.locator('#hero-image')).toHaveAttribute('src', /\/images\/catalog\/light-2\/pink\//);
  });

  test('comparison cards show live offers and refresh without stale prices', async ({ page }) => {
    const lite = page.locator('[data-quick-model="light2"]');
    const pro = page.locator('[data-quick-model="miniPro"]');
    await expect(lite.locator('.quick-price')).toHaveText('от 90 €');
    await expect(lite.locator('.quick-stock')).toHaveText('В наличии');
    await expect(pro.locator('.quick-stock')).toHaveText('Сейчас нет в наличии');
    await expect(pro.locator('.quick-price')).toBeHidden();
    await page.route('**/api/public/products', route => route.fulfill({ json: { products: [
      { id: 'pro', productType: 'Mini 3 Pro', color: 'gray', sellPrice: 175, inStock: true },
      { id: 'lite-old', productType: 'Lite 2', color: 'blue', sellPrice: 50, inStock: false },
      { id: 'mini', productType: 'Mini 3', color: 'gray', sellPrice: 0, inStock: true },
    ] } }));
    await page.evaluate(() => refreshCatalog());
    await expect(pro.locator('.quick-price')).toHaveText('175 €');
    await expect(pro.locator('.quick-stock')).toHaveText('В наличии');
    await expect(lite.locator('.quick-price')).toBeHidden();
    await expect(lite.locator('.quick-stock')).toHaveText('Сейчас нет в наличии');
    await expect(page.locator('[data-quick-model="mini3"] .quick-price')).toBeHidden();
    await page.evaluate(() => { currentLang = 'en'; syncQuickChooseCards(); });
    await expect(pro.locator('.quick-stock')).toHaveText('In stock');
    await expect(lite.locator('.quick-stock')).toHaveText('Currently unavailable');
  });


  test('finder recommends only stocked models and shows live comparison', async ({ page }) => {
    await page.route('**/api/public/products', route => route.fulfill({ json: { products: [
      { id: 'pro-live', productType: 'Mini 3 Pro', color: 'gray', sellPrice: 170, inStock: true },
      { id: 'mini-old', productType: 'Mini 3', color: 'gray', sellPrice: 90, inStock: false },
      { id: 'lite-live', productType: 'Light 2', color: 'blue', sellPrice: 100, inStock: true },
      { id: 'street-old', productType: 'Street', color: 'black', sellPrice: 100, inStock: false },
    ] } }));
    await page.evaluate(() => refreshCatalog());

    await page.locator('#smart-finder-form [name="purpose"]').selectOption('smart');
    await page.locator('#smart-finder-form [name="room"]').selectOption('medium');
    await page.locator('#smart-finder-form [name="budget"]').selectOption('170');
    await page.locator('#finder-submit').click();
    await expect(page.locator('#smart-finder-result .finder-match')).toHaveCount(1);
    await expect(page.locator('#smart-finder-result')).toContainText('Мини 3 Про');
    await expect(page.locator('#smart-finder-result')).toContainText('170');

    await page.locator('#smart-finder details summary').click();
    await expect(page.locator('#smart-finder-comparison tbody tr').nth(1)).toContainText('Нет в наличии');
    await expect(page.locator('#smart-finder-comparison tbody tr').nth(2)).toContainText('170');

    await page.locator('#smart-finder-form [name="purpose"]').selectOption('travel');
    await page.locator('#smart-finder-form [name="room"]').selectOption('outside');
    await page.locator('#finder-submit').click();
    await expect(page.locator('#smart-finder-result .finder-match')).toHaveCount(0);
    await expect(page.locator('#smart-finder-result')).toContainText('нет подходящей модели');
  });

  for (const locale of ['ru', 'en']) {
    test(`finder opens Midi in the current ${locale} catalog`, async ({ page }) => {
      await page.route('**/api/public/products', route => route.fulfill({ json: { products: [
        { id: 'lite', productType: 'Lite 2', color: 'голубой', sellPrice: 100, inStock: true },
        { id: 'midi', productType: 'Midi', color: 'black', sellPrice: 190, inStock: true },
      ] } }));
      await page.goto('/' + locale);
      await page.locator('#smart-finder-form [name="purpose"]').selectOption('music');
      await page.locator('#smart-finder-form [name="room"]').selectOption('large');
      await page.locator('#finder-submit').click();
      const link = page.locator('#smart-finder-result .primary a');
      const active = page.locator('#model-switcher .model-btn.active');
      await expect(active).toContainText(/Лайт|Lite/i);
      await link.click();
      await expect(page).toHaveURL(new RegExp('/' + locale + '#model=midi&color=black$'));
      await expect(active).toContainText(/Миди|Midi/i);
      await page.locator('#model-switcher .model-btn').filter({ hasText: /Лайт|Lite/i }).click();
      await link.click();
      await expect(active).toContainText(/Миди|Midi/i);
    });
  }

  test('gray Midi remains selectable when no black Midi is stocked', async ({ page }) => {
    await page.route('**/api/public/products', route => route.fulfill({ json: { products: [
      { id: 'midi-gray', productType: 'Миди', color: 'Серый', sellPrice: 220, inStock: true },
      { id: 'midi-orange', productType: 'Миди', color: 'Оранжевый', sellPrice: 225, inStock: true },
    ] } }));
    await page.goto('/ru');
    const card = page.locator('[data-quick-model="midi"] h3 a');
    await expect(card).toHaveAttribute('href', '/ru#model=midi&color=gray');
    await card.click();
    await expect(page.locator('#model-title')).toContainText('Миди');
    await expect(page.locator('#model-price')).toHaveText('220 €');
    await expect(page.locator('#hero-image')).toHaveAttribute('src', '/images/catalog/midi/gray/front.webp');
    for (const angle of ['back', 'top', 'front']) {
      await page.locator('#angle-next').click();
      const image = page.locator('#hero-image');
      await expect(image).toHaveAttribute('src', `/images/catalog/midi/gray/${angle}.webp`);
      await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBeGreaterThanOrEqual(500);
    }
    const alternate = page.locator('#color-gallery .thumb').filter({ hasText: 'Оранжевый' });
    await expect(alternate).toContainText(/В наличии/i);
    await alternate.click();
    await expect(page.locator('#hero-image')).toHaveAttribute('src', '/images/catalog/photo-unavailable.svg');
    await expect(page.locator('#model-price')).toHaveText('225 €');
  });

  test('in-stock speaker variants have three working catalog angles', async ({ page }) => {
    const variants = [
      ['mini3', 'gray', 'Мини 3', 'Серый', 'mini-3'],
      ['miniPro', 'blue', 'Мини Про', 'Голубой', 'mini-pro'],
      ['miniPro', 'green', 'Мини Про', 'Зелёный', 'mini-pro'],
      ['street', 'black', 'Street', 'Чёрный', 'street'],
      ['street', 'violet', 'Street', 'Фиолетовый', 'street'],
    ];
    await page.route('**/api/public/products', route => route.fulfill({ json: { products:
      variants.map(([model, color, productType, label]) => ({
        id: model + '-' + color, productType, color: label, sellPrice: 180, inStock: true,
      })),
    } }));
    for (const [model, color, , , folder] of variants) {
      await page.goto(`/ru#model=${model}&color=${color}`);
      const img = page.locator('#hero-image');
      const next = page.locator('#angle-next');
      await expect(next).toBeVisible();
      for (const [index, angle] of ['front', 'back', 'detail', 'front'].entries()) {
        if (index) await next.click();
        await expect(img).toHaveAttribute('src', `/images/catalog/${folder}/${color}/gallery-${angle}.webp`);
        await expect.poll(() => img.evaluate(node => node.complete ? node.naturalWidth : 0)).toBeGreaterThanOrEqual(500);
      }
    }
  });

  test('Mini 3 violet is selectable alongside gray when both variants are stocked', async ({ page }) => {
    await page.route('**/api/public/products', route => route.fulfill({ json: { products: [
      { id: 'mini3-gray', productType: 'Мини 3', color: 'Серый', sellPrice: 150, inStock: true },
      { id: 'mini3-violet', productType: 'Мини 3', color: 'Фиолетовый', sellPrice: 140, inStock: true },
    ] } }));
    await page.evaluate(() => refreshCatalog());
    await page.evaluate(() => selectModelById('mini3'));
    const thumbs = page.locator('#color-gallery .thumb');
    await expect(thumbs).toHaveCount(2);
    await expect(thumbs.nth(1)).toContainText('Фиолетовый');
    await thumbs.nth(1).click();
    await expect(thumbs.nth(1)).toHaveClass(/active/);
    await expect(page.locator('#hero-image')).toHaveAttribute('src', '/images/catalog/mini-3/violet/transparent.webp');
    await expect(page.locator('#model-price')).toHaveText('140 €');
  });

  test('Mini 3 product-page color deep link selects the in-stock violet variant', async ({ page }) => {
    await page.route('**/api/public/products', route => route.fulfill({ json: { products: [
      { id: 'mini3-gray', productType: 'Мини 3', color: 'Серый', sellPrice: 150, inStock: true },
      { id: 'mini3-violet', productType: 'Мини 3', color: 'Фиолетовый', sellPrice: 140, inStock: true },
    ] } }));
    await page.evaluate(async () => {
      await refreshCatalog();
      window.catalogInitialData = { route: { modelId: 'mini3' }, initial: { color: { key: 'gray' } } };
      history.replaceState(null, '', '#model=mini3&color=violet');
      applyUrlSelection();
      render();
    });
    await expect(page.locator('#color-gallery .thumb')).toHaveCount(2);
    await expect(page.locator('#color-gallery .thumb.active')).toContainText('Фиолетовый');
    await expect(page.locator('#hero-image')).toHaveAttribute('src', '/images/catalog/mini-3/violet/transparent.webp');
    await expect(page.locator('#model-price')).toHaveText('140 €');
  });

  test('Enter on a comparison product link follows the link', async ({ page }) => {
    const href = '/ru/yandex-station-mini-3';
    await page.route(`**${href}`, route => route.fulfill({ contentType: 'text/html', body: '<h1>Mini 3</h1>' }));
    const link = page.locator('[data-quick-model="mini3"] h3 a');
    // The static fixture does not render server-side URL placeholders.
    await link.evaluate((element, href) => element.setAttribute('href', href), href);
    await link.focus();
    await link.press('Enter');
    await expect(page).toHaveURL(new RegExp(`${href}$`));
  });

  test('assistant routes observed contact requests to human handoff in the real storefront runtime', async ({ page }) => {
    await page.locator('#assistant-fab').click();
    const input = page.locator('#faq-input');
    const form = page.locator('#faq-form');

    for (const question of ['Хочу поговорить с человеком', 'Дайте номер']) {
      await input.fill(question);
      await form.evaluate(formElement => formElement.requestSubmit());
      const answer = page.locator('#faq-messages .faq-message').last();
      await expect(answer).not.toContainText('Я пока не нашёл точный ответ');
      await expect(answer).toContainText(/Свяжитесь|WhatsApp|Telegram/);
    }
  });

  test('Yandex Plus renders as a separate API-driven offer', async ({ page }) => {
    const offer = page.locator('#yandex-plus-offer');
    await expect(offer).toBeVisible();
    await expect(offer).toContainText('45 €');
    await expect(offer.locator('.yp-cta')).toBeVisible();

    const href = await offer.locator('.yp-cta').getAttribute('href');
    expect(href || '').toContain('wa.me/37126198525');
    expect(decodeURIComponent(href || '')).toContain('45 €');
  });

  test('selected model details stay directly below the showroom', async ({ page }) => {
    const order = await page.evaluate(() => {
      const showroom = document.querySelector('#showroom');
      const details = document.querySelector('#model-details');
      const offer = document.querySelector('#yandex-plus-offer');
      const quickChoose = document.querySelector('.quick-choose');
      const extras = document.querySelector('#model-extras');
      if (!showroom || !details || !offer || !quickChoose || !extras) return null;
      const before = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      return {
        showroomBeforeDetails: before(showroom, details),
        detailsBeforeOffer: before(details, offer),
        offerBeforeQuickChoose: before(offer, quickChoose),
        quickChooseBeforeExtras: before(quickChoose, extras),
      };
    });

    expect(order).toEqual({
      showroomBeforeDetails: true,
      detailsBeforeOffer: true,
      offerBeforeQuickChoose: true,
      quickChooseBeforeExtras: true,
    });
  });

  test('promo image is the expected decoded asset', async ({ page }) => {
    const image = page.locator('#yandex-plus-offer .yp-media img');
    await image.scrollIntoViewIfNeeded();
    await expect(image).toBeVisible();

    await expect.poll(async () => image.evaluate(img => ({
      complete: img.complete,
      width: img.naturalWidth,
      height: img.naturalHeight,
    }))).toEqual({ complete: true, width: 700, height: 828 });
  });
});
