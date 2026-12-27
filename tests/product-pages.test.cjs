const assert = require('assert');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const vm = require('vm');
const productPages = require('../product-pages');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'product-pages-test-'));
const port = 3211;
const base = `http://127.0.0.1:${port}`;
const headers = { 'x-forwarded-host': 'heysmart.lv' };
const routes = [
  ['ru', 'yandex-station-lite-2'], ['en', 'yandex-station-lite-2'],
  ['ru', 'yandex-station-mini-3'], ['en', 'yandex-station-mini-3'],
  ['ru', 'yandex-station-mini-3-pro'], ['en', 'yandex-station-mini-3-pro'],
  ['ru', 'yandex-station-street'], ['en', 'yandex-station-street'],
];
function write(file, value) { fs.writeFileSync(path.join(temp, file), JSON.stringify(value), 'utf8'); }
async function request(url) { const res = await fetch(base + url, { headers, redirect: 'manual' }); return { res, text: await res.text() }; }
async function wait(child) {
  let stderr = '';
  let lastError = '';
  child.stderr.on('data', chunk => { stderr += chunk.toString(); });
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw new Error(`server stopped: ${stderr}`);
    try { if ((await request('/api/public/products')).res.status < 500) return; }
    catch (error) { lastError = error.cause?.code || error.message; }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`server did not start: ${lastError}; ${stderr}`);
}
async function main() {
  for (const file of ['transactions.json', 'andrey-returns.json', 'sub-accounts.json', 'host-subscriptions.json', 'assistant-questions.json', 'assistant-improvement-reports.json', 'visitor-analytics-events.json']) write(file, []);
  const products = [
    { id: 'lite', productType: 'Лайт 2', color: 'Голубой', sellPrice: 100, lots: [{ qty: 1 }] },
    { id: 'mini', productType: 'Мини 3', color: 'Серый', sellPrice: 140, lots: [{ qty: 1 }] },
    { id: 'pro', productType: 'Мини 3 Про', color: 'Зелёный', sellPrice: 170, lots: [{ qty: 1 }] },
    { id: 'pro-gray', productType: 'Мини 3 Про', color: 'Серый', sellPrice: 180, lots: [{ qty: 2 }] },
    { id: 'street', productType: 'Street', color: 'Зелёный', sellPrice: 200, lots: [{ qty: 0 }] },
  ];
  write('products.json', [
    ...products,
    { id: 'sold-lite', productType: 'Лайт 2', color: 'Розовый', sellPrice: 49, lots: [{ qty: 0 }] },
    { id: 'unpriced-lite', productType: 'Лайт 2', color: 'Розовый', sellPrice: 0, lots: [{ qty: 1 }] },
    { id: 'unknown-color', productType: 'Миди', color: 'Оранжевый', sellPrice: 22, lots: [{ qty: 1 }] },
    { id: 'subscription', productType: 'Яндекс Плюс', color: '', sellPrice: 35, lots: [{ qty: 1 }] },
  ]);
  const child = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(port), DATA_DIR: temp, MONGODB_URI: '', JWT_SECRET: 'test', ADMIN_HASH: bcrypt.hashSync('a', 4), ANDREY_HASH: bcrypt.hashSync('b', 4) }, stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    await wait(child);
    for (const [url, copy] of [
      ['/', /Колонки с Алисой от/],
      ['/ru', /Самовывоз в Риге/],
      ['/en', /Delivery across Latvia/],
    ]) {
      const { res, text } = await request(url);
      assert.strictEqual(res.status, 200);
      const strip = text.match(/<div class="purchase-strip" id="catalog-purchase-strip">([\s\S]*?)<\/div>/)?.[1];
      assert.ok(strip, 'homepage renders the purchase information without JavaScript');
      assert.match(strip, copy);
      assert.match(strip, /id="catalog-purchase-price">22 €<\/span>/,
        'stocked colors without photos are shown and count; subscriptions do not');
    }

    // The full recommendation form is localized in the initial response,
    // even if the script fails to load or the crawler does not execute it.
    for (const [url, locale] of [['/ru', 'ru'], ['/en', 'en'], ['/ru/yandex-station-lite-2', 'ru'], ['/en/yandex-station-lite-2', 'en']]) {
      const { text } = await request(url);
      const finder = text.match(/<section class="smart-finder"[\s\S]*?<\/section>/)?.[0];
      assert.ok(finder, 'recommendation form is present');
      const expected = locale === 'en'
        ? ['Find your fit', 'Find your Alice speaker in 30 seconds', 'Three quick questions.', 'What for?', 'Everyday use', 'For a child', 'Music', 'Smart home (Zigbee)', 'Outdoors and travel', 'A gift', 'Where will it be used?', 'Bedroom / kids room', 'Kitchen / home office', 'Living room', 'Outdoors', 'Budget', 'Any budget', 'Up to €120', 'Up to €170', 'Up to €220', 'Find my speaker', 'Compare models and stock']
        : ['Поможем с выбором', 'Подберите Алису за 30 секунд', 'На каждый день', 'Подобрать колонку', 'Сравнить модели и наличие'];
      for (const label of expected) assert.ok(finder.includes(label), `${url}: missing localized label ${label}`);
      if (locale === 'en') assert.doesNotMatch(finder, /[А-Яа-яЁё]/, 'English form must not contain Russian copy');
      assert.match(finder, /<option value="medium" selected[^>]*>/);
      assert.match(finder, /<option value="any" selected[^>]*>/);
    }

    write('products.json', [{ id: 'midi-gray', productType: 'Миди', color: 'Серый', sellPrice: 220, lots: [{ qty: 1 }] }]);
    for (const locale of ['ru', 'en']) {
      const { text } = await request(`/${locale}`);
      assert.match(text, /id="model-price">220 €<\/[^>]+>/);
      assert.match(text, /src="\/images\/catalog\/midi\/gray\/front\.webp"/);
      assert.ok(text.includes(`href="/${locale}#model=midi&color=gray"`));
      assert.doesNotMatch(text, /__QUICK_MIDI_IMAGE__/);
    }
    for (const angle of ['front', 'back', 'top']) {
      const photo = await request(`/images/catalog/midi/gray/${angle}.webp`);
      assert.strictEqual(photo.res.status, 200);
      assert.strictEqual(photo.res.headers.get('content-type'), 'image/webp');
    }

    const violetPhoto = await request('/images/catalog/mini-3/violet/transparent.webp');
    assert.strictEqual(violetPhoto.res.status, 200);
    assert.strictEqual(violetPhoto.res.headers.get('content-type'), 'image/webp');
    for (const previous of ['01.png', '02.jpg']) {
      const oldPhoto = await request(`/images/catalog/mini-3/violet/${previous}`);
      assert.strictEqual(oldPhoto.res.status, 302);
      assert.strictEqual(oldPhoto.res.headers.get('location'), '/images/catalog/mini-3/violet/transparent.webp');
    }

    for (const variant of ['mini-3/gray', 'mini-pro/green', 'mini-pro/blue', 'street/black', 'street/violet']) {
      for (const angle of ['front', 'back', 'detail']) {
        const name = `/images/catalog/${variant}/gallery-${angle}.webp`;
        const { res } = await request(name);
        assert.strictEqual(res.status, 200, name);
        assert.strictEqual(res.headers.get('content-type'), 'image/webp', name);
      }
    }
    const oldStreet = await request('/images/catalog/street/black/02.png');
    assert.strictEqual(oldStreet.res.status, 302);
    assert.strictEqual(oldStreet.res.headers.get('location'), '/images/catalog/street/black/gallery-front.webp');

    write('products.json', []);
    const empty = await request('/');
    write('products.json', products);
    assert.match(empty.text, /id="catalog-purchase-strip" hidden/);
    assert.match(empty.text, /id="catalog-purchase-price"><\/span>/);
    assert.doesNotMatch(empty.text, /Колонки с Алисой от/, 'empty catalog cannot advertise a starting price');

    for (const [locale, slug] of routes) {
      const { res, text } = await request(`/${locale}/${slug}`);
      assert.strictEqual(res.status, 200, `${locale}/${slug} is available`);
      assert.match(text, new RegExp(`<html lang="${locale}">`));
      assert.match(text, new RegExp(`rel="canonical" href="https://heysmart\\.lv/${locale}/${slug}"`));
      assert.match(text, /hreflang="ru"/); assert.match(text, /hreflang="en"/);
      assert.doesNotMatch(text, /hreflang="(?:lv|x-default)"/);
      const model = productPages.findBySlug(slug);
      const copy = model.copy[locale];
      const canonical = `https://heysmart.lv/${locale}/${slug}`;
      for (const lang of ['ru', 'en']) assert.ok(text.includes(`hreflang="${lang}" href="https://heysmart.lv/${lang}/${slug}"`));
      assert.ok(text.includes(`<title>${copy.title}</title>`));
      if (['mini3', 'miniPro'].includes(model.id)) {
        const priced = model.id === 'mini3' ? 140 : 170;
        const snippetPrice = locale === 'ru' ? `от ${priced} €` : `from €${priced}`;
        assert.ok(text.includes(snippetPrice), 'live commercial description includes minimum in-stock price');
        if (locale === 'ru') {
          assert.ok(text.includes('href="/ru/help/mini-3-ili-mini-3-pro-chto-vybrat"'), 'Mini pages link to the comparison guide');
        }
      } else {
        assert.ok(text.includes(`name="description" content="${copy.description}"`));
      }
      assert.ok(text.includes(`<h1 class="catalog-search-heading sr-only">${copy.name}</h1>`));
      assert.ok(text.includes(`<h2 id="model-title">${copy.name}</h2>`));
      assert.match(text, /id="catalog-purchase-strip" hidden/, 'offer strip is exclusive to the catalog home');
      assert.match(text, /id="catalog-purchase-price"><\/span>/);
      assert.doesNotMatch(text, /Колонки с Алисой от|Smart speakers with Alice from/, 'product pages must not emit a dangling starting price');

      if (['light2', 'mini3', 'miniPro'].includes(model.id)) {
        const showroomEnd = text.indexOf('</section>', text.indexOf('<nav class="color-gallery"'));
        const guideStart = text.indexOf('<section class="product-seo-details"');
        assert.ok(guideStart > showroomEnd, 'buyer guidance follows interactive showroom');
        assert.match(text, /class="product-buying-questions"/, 'localized buying advice is server-rendered');
        assert.ok(text.includes(locale === 'ru' ? 'Как купить Яндекс Станцию' : 'How can I buy Yandex Station'));
        assert.ok(text.includes(locale === 'ru' ? 'Наличие лучше подтвердить перед встречей' : 'Confirm stock before travelling'));
        if (locale === 'ru') assert.ok(text.includes('href="/ru/help/rabotaet-li-alisa-v-latvii"'));
      }

      assert.doesNotMatch(text, /__CATALOG_PRODUCT_SEO_CONTENT__/);
      if (['light2', 'mini3', 'miniPro', 'street'].includes(model.id)) {
        assert.match(text, /class="product-seo-details"/);
        assert.match(text, /<h2>(?:Характеристики|Yandex Station)/);
        assert.match(text, /<ul><li>/);
        const otherSlug = model.id === 'mini3' ? 'yandex-station-mini-3-pro' : 'yandex-station-mini-3';
        if (model.id === 'light2') {
          assert.match(text, locale === 'ru' ? /LED-дисплей с часами/ : /LED display with a clock/);
          assert.match(text, locale === 'ru' ? /для детской или подарка/ : /for a child’s room or gift/);
        }
        if (model.id === 'street') {
          const details = text.match(/<section class="product-seo-details"[\s\S]*?<\/section>/)?.[0];
          assert.ok(details, 'Street has model-specific server-rendered content');
          assert.match(details, locale === 'ru' ? /Встроенный аккумулятор/ : /Built-in battery/);
          assert.match(details, /Bluetooth/);
          assert.match(details, locale === 'ru' ? /Защита от влаги/ : /Moisture protection/);
          assert.match(details, locale === 'ru' ? /Уточните актуальную цену, наличие и доставку по Латвии/ : /Ask about the current price, availability and delivery across Latvia/);
          assert.ok(details.includes('href="/' + locale + '/yandex-station-mini-3"'), 'Street has a localized comparison link');
          assert.doesNotMatch(details, /В наличии|In stock|\d+\s*€/i, 'Street SEO content must not advertise unverified availability or prices');
        }
        assert.ok(text.includes('href="/' + locale + '/' + otherSlug + '"'), 'product has crawlable comparison link');
        assert.ok(text.includes(locale === 'ru' ? 'Латвии' : 'Latvia'));
      } else {
        assert.doesNotMatch(text, /class="product-seo-details"/);
      }

      assert.ok(text.includes(`id="model-line">${copy.intro}</p>`));
      for (const id of ['catalog-content', 'model-switcher', 'color-gallery', 'model-details', 'assistant-panel', 'contact-panel']) assert.ok(text.includes(`id="${id}"`));
      assert.doesNotMatch(text, /class="product-page"|product-image-link|product-gallery|__CATALOG_/);
      const boot = JSON.parse(text.match(/window\.catalogInitialData = ([\s\S]*?);\s*<\/script>/)[1]);
      assert.strictEqual(boot.route.modelId, model.id);
      assert.strictEqual(boot.initial.model.id, model.id);
      assert.strictEqual(boot.route.slug, slug);
      const schema = JSON.parse(text.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      assert.strictEqual(schema.name, copy.name);
      assert.strictEqual(schema.url, canonical);
      if (model.id === 'street') {
        assert.strictEqual(schema['@type'], 'WebPage');
        assert.strictEqual(schema.inLanguage, locale);
        assert.strictEqual(schema.offers, undefined);
      } else {
        assert.strictEqual(schema['@type'], 'Product');
        assert.deepStrictEqual(schema.brand, { '@type': 'Brand', name: 'Yandex' });
        assert.doesNotMatch(JSON.stringify(schema), /"(?:gtin\d*|ean|upc|mpn|aggregateRating|review)":/i);
        assert.ok(schema.image.every(image => Object.values(model.images).flat().some(asset => image.endsWith(asset))));
      }
      assert.ok(text.includes(`id="hero-image" src="/${boot.initial.color.image}" alt="${copy.name},`));
      assert.doesNotMatch(text, /id="hero-image"[^>]*alt="[^"]*undefined/i, "image alt must not contain undefined");
      if (model.id === 'street') assert.strictEqual(schema.offers, undefined, 'sold-out model must not publish historical price');
      else assert.strictEqual(schema.offers.availability, 'https://schema.org/InStock');
      if (model.id === 'miniPro') {
        assert.strictEqual(schema.offers.lowPrice, '170');
        assert.strictEqual(schema.offers.highPrice, '180');
        assert.strictEqual(schema.sku, 'pro, pro-gray');
      } else if (model.id !== 'street') {
        assert.strictEqual(schema.offers.price, model.id === 'light2' ? '100' : '140');
        assert.strictEqual(schema.sku, model.id === 'light2' ? 'lite' : 'mini');
      }
      if (boot.initial.price) assert.ok(text.includes(`id="model-price">${boot.initial.price} €</div>`));
      const other = locale === 'ru' ? 'en' : 'ru';
      assert.ok(text.includes(`class="lang-btn" href="/${other}/${slug}"`));
      for (const match of text.matchAll(/(?:src|href)="([^"#]+)"/g)) {
        const value = match[1];
        if (/\.(?:js|css|webp|png)(?:\?|$)/.test(value)) assert.match(value, /^(?:\/|https:\/\/)/, 'assets resolve from nested routes');
      }
      if ((locale === 'ru' && model.id === 'miniPro') || (locale === 'en' && model.id === 'light2')) console.log(`HTML checked: /${locale}/${slug}; title, H1, intro, price, stock, image, boot, schema, full catalog`);
    }
    const outOfStock = await request('/ru/yandex-station-street');
    assert.match(outOfStock.text, /Сейчас нет в наличии/);
    const outOfStockSchema = JSON.parse(outOfStock.text.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.strictEqual(outOfStockSchema['@type'], 'WebPage');
    assert.strictEqual(outOfStockSchema.offers, undefined, 'out-of-stock rich result must omit stale prices');
    // Simulate sell-out and restock in the isolated local fixture, without changing production.
    try {
      write('products.json', products.map(p => p.id === 'lite' ? { ...p, lots: [{ qty: 0 }] } : p));
      for (const locale of ['ru', 'en']) {
        const { res, text } = await request('/' + locale + '/yandex-station-lite-2');
        assert.strictEqual(res.status, 200);
        assert.ok(text.includes('rel="canonical" href="https://heysmart.lv/' + locale + '/yandex-station-lite-2"'));
        assert.match(text, locale === 'ru' ? /Сейчас нет в наличии/ : /Currently unavailable/);
        assert.doesNotMatch(text, /Колонки с Алисой от|Smart speakers with Alice from/);
        const schema = JSON.parse(text.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
        assert.strictEqual(schema['@type'], 'WebPage');
        assert.strictEqual(schema.offers, undefined);
      }
    } finally { write('products.json', products); }
    for (const locale of ['ru', 'en']) {
      const { res, text } = await request('/' + locale + '/yandex-station-lite-2');
      assert.strictEqual(res.status, 200);
      const schema = JSON.parse(text.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      assert.strictEqual(schema['@type'], 'Product');
      assert.strictEqual(schema.offers.price, '100');
      assert.strictEqual(schema.offers.availability, 'https://schema.org/InStock');
    }
    const unknown = await request('/ru/yandex-station-nope');
    assert.strictEqual(unknown.res.status, 404); assert.match(unknown.text, /noindex/);
    const knownRedirect = await request('/en?model=mini3&color=0');
    assert.strictEqual(knownRedirect.res.status, 301); assert.strictEqual(knownRedirect.res.headers.get('location'), '/en/yandex-station-mini-3?color=gray');
    const unknownQuery = await request('/ru?model=midi');
    assert.strictEqual(unknownQuery.res.status, 200);
    const sitemap = await request('/sitemap.xml');
    assert.match(sitemap.text, /yandex-station-street/); assert.doesNotMatch(sitemap.text, /\?model=/);
    const catalog = await request('/ru');
    assert.doesNotMatch(catalog.text, /class="product-buying-questions"/);
    assert.match(fs.readFileSync(path.join(__dirname, '..', 'catalog.css'), 'utf8'), /\.product-seo-details\s*\{/);
    assert.match(catalog.text, /<h3><a href="\/ru\/yandex-station-lite-2">Яндекс Станция Лайт 2<\/a><\/h3>/); assert.doesNotMatch(catalog.text, /catalog-product-links|"@type":"Product"/);
    assert.match(catalog.text, /catalog\.js\?v=[0-9]{8}-[a-z0-9-]+/, 'catalog serves the updated JavaScript asset URL');
    assert.match(catalog.text, /<img class="quick-product"[^>]*alt="Яндекс Станция Мини 3 Про, умная колонка с Алисой"/);
    const enCatalog = await request('/en');
    assert.ok(enCatalog.text.includes('<title>Buy Yandex smart speakers with Alice in Riga, Latvia | HeySmart</title>'));
    assert.ok(enCatalog.text.includes('<h1 class="catalog-search-heading homepage">Buy Yandex smart speakers with Alice in Riga and Latvia</h1>'));
    assert.ok(catalog.text.includes('<h1 class="catalog-search-heading homepage">Купить колонку Алиса в Риге и Латвии</h1>'));
    for (const [locale, html] of [['ru', catalog.text], ['en', enCatalog.text]]) {
      const card = id => html.match(new RegExp(`<article[^>]*data-quick-model="${id}"[\\s\\S]*?<\\/article>`))[0];
      assert.match(card('light2'), /class="quick-price">100 €<\/span>/);
      assert.match(card('mini3'), /class="quick-price">140 €<\/span>/, 'Mini 3 must not include Pro prices');
      assert.ok(card('miniPro').includes(`${locale === 'en' ? 'From' : 'от'} 170 €`), 'lowest available colour price is shown with a prefix');
      assert.ok(card('miniPro').includes(locale === 'en' ? 'In stock' : 'В наличии'));
      for (const id of ['street', 'midi']) {
        assert.match(card(id), /data-status="unavailable"/);
        assert.match(card(id), /class="quick-price" hidden><\/span>/, 'sold-out prices are not advertised');
        assert.ok(card(id).includes(locale === 'en' ? 'Currently unavailable' : 'Сейчас нет в наличии'));
      }
      assert.doesNotMatch(html, /__QUICK_\w+_OFFER__/);
    }
    assert.match(enCatalog.text, /<h3><a href="\/en\/yandex-station-mini-3-pro">Yandex Station Mini 3 Pro<\/a><\/h3>/);
    assert.match(enCatalog.text, /<img class="quick-product"[^>]*alt="Yandex Station Mini 3 Pro smart speaker with Alice"/);
    assert.doesNotMatch(enCatalog.text, /__QUICK_(?:LIGHT2|MINI3|MINIPRO|MIDI|STREET)_(?:NAME|ALT)__/);
    assert.match(enCatalog.text, /<strong data-i18n="common\.moreAboutModel">More about this model<\/strong>/);
    assert.match(enCatalog.text, /<strong data-i18n="sections\.quickChoose\.midi\.recommend">For a larger room<\/strong>/);
    assert.match(enCatalog.text, /<p data-i18n="sections\.quickChoose\.midi\.lead">For a larger room when a compact speaker/);
    assert.doesNotMatch(enCatalog.text, /Для большой комнаты|Модель для тех, кому уже мало компактной колонки/);
    const liteEn = await request('/en/yandex-station-lite-2');
    assert.match(liteEn.text, /<strong data-i18n="sections\.quickChoose\.midi\.recommend">For a larger room<\/strong>/);

    const liteRu = await request('/ru/yandex-station-lite-2');
    for (const [locale, slug] of routes) assert.ok(sitemap.text.includes(`<loc>https://heysmart.lv/${locale}/${slug}</loc>`));
    assert.match(sitemap.text, /<loc>https:\/\/heysmart\.lv\/ru\/yandex-station-lite-2<\/loc>\s*<lastmod>2026-10-27<\/lastmod>/);
    assert.match(sitemap.text, /<loc>https:\/\/heysmart\.lv\/ru\/yandex-station-mini-3<\/loc>\s*<lastmod>2026-12-02<\/lastmod>/);
    assert.match(sitemap.text, /<loc>https:\/\/heysmart\.lv\/ru\/yandex-station-mini-3-pro<\/loc>\s*<lastmod>2026-12-02<\/lastmod>/);
    for (const locale of ['ru', 'en']) {
      assert.ok(sitemap.text.includes('<loc>https://heysmart.lv/' + locale + '/yandex-station-street</loc>\n    <lastmod>2026-11-11</lastmod>'), 'Street sitemap lastmod tracks the new SSR content');
    }
    for (const locale of ['ru', 'en']) {
      const page = await request(`/${locale}`);
      assert.ok(page.text.includes(`rel="canonical" href="https://heysmart.lv/${locale === 'ru' ? '' : locale}"`));
      assert.ok(page.text.includes('"initial":{"model":{"id":"light2"'));
      assert.doesNotMatch(page.text, /"route":|"@type":"Product"/);
    }
    const root = await request('/');
    assert.match(root.text, /rel="canonical" href="https:\/\/heysmart.lv\/"/);
    assert.ok(root.text.includes('hreflang="ru" href="https://heysmart.lv/"'));
    assert.ok(root.text.includes('hreflang="en" href="https://heysmart.lv/en"'));
    assert.ok(root.text.includes('hreflang="x-default" href="https://heysmart.lv/"'));
    assert.ok(root.text.includes('<h1 class="catalog-search-heading homepage">Купить колонку Алиса в Риге и Латвии</h1>'));
    assert.ok(sitemap.text.includes('<loc>https://heysmart.lv/</loc>\n    <lastmod>2026-11-21</lastmod>'));
    assert.ok(!sitemap.text.includes('<loc>https://heysmart.lv/ru</loc>'), 'noncanonical Russian homepage is not in the sitemap');
    assert.ok(catalog.text.includes('class="site-header"'), 'header is present');
    assert.ok(catalog.text.includes('<a href="/" data-i18n="nav.brand">HeySmart</a>'), 'homepage visibly identifies the brand');
    assert.ok(enCatalog.text.includes('<a href="/" data-i18n="nav.brand">HeySmart</a>'), 'English homepage visibly identifies the brand');
    assert.ok(catalog.text.includes('rel="canonical" href="https://heysmart.lv/"'), 'Russian homepage uses primary canonical');
    assert.ok(catalog.text.includes('hreflang="ru" href="https://heysmart.lv/"'), 'Russian alternate points at canonical');
    assert.doesNotMatch(catalog.text, /__CATALOG_H1_CLASS__/, 'H1 visibility placeholder resolves');
    assert.strictEqual((await request('/lv/yandex-station-lite-2')).res.status, 404);
    for (const asset of ['/catalog.css', '/catalog.js', '/i18n.js', '/assistant-engine.js', '/images/catalog/mini-pro/green/01.webp', '/images/catalog/light-2/blue/01.webp']) {
      assert.strictEqual((await request(asset)).res.status, 200, `nested catalog asset: ${asset}`);
    }
    assert.doesNotMatch(sitemap.text, /#model=/);
    assert.doesNotMatch(liteRu.text.match(/<link[^>]+rel="canonical"[^>]*>/)?.[0] || '', /#model=/);
    const catalogScript = fs.readFileSync(path.join(__dirname, '..', 'catalog.js'), 'utf8');
    const colorFn = catalogScript.slice(catalogScript.indexOf('function colorName('), catalogScript.indexOf('\nfunction ', catalogScript.indexOf('function colorName(') + 1));
    const colorContext = vm.createContext({ dict: () => undefined });
    vm.runInContext(colorFn, colorContext);
    assert.strictEqual(vm.runInContext("colorName({ colorKey: 'green' })", colorContext), 'Green');
    assert.strictEqual(vm.runInContext("colorName({ colorKey: 'gray' })", colorContext), 'Gray');
    assert.notStrictEqual(vm.runInContext("colorName({ colorKey: 'green' })", colorContext), 'undefined');
    assert.match(catalogScript, /window\.location\.hash/);
    assert.match(catalogScript, /hasAppliedInitialUrlSelection/);
    assert.match(catalogScript, /if \(!hasAppliedInitialUrlSelection\)/);
    assert.match(catalogScript, /function catalogLocaleHref\(locale\)/);
    assert.match(catalogScript, /#model=\$\{encodeURIComponent\(model\.id\)\}&color=\$\{encodeURIComponent\(photo\.colorKey\)\}/);
    assert.match(catalogScript, /href="\$\{catalogLocaleHref\(lang\)\}" hreflang="\$\{lang\}"/);
    assert.match(catalogScript, /scrollIntoView\(\{ behavior: 'smooth', block: 'start' \}\)/);
    assert.doesNotMatch(catalogScript, /history\.(?:pushState|replaceState)/);
    assert.match(catalogScript, /if \(!window\.catalogInitialData\?\.route\) document\.title = dict\('meta.title'\)/);
    testClientSelection(catalogScript);
    console.log('product pages regression passed');
  } finally { child.kill(); fs.rmSync(temp, { recursive: true, force: true }); }
}
function testClientSelection(script) {
  // Execute the real selection/build functions with a small DOM boundary.
  const source = name => script.slice(script.indexOf(`function ${name}(`), script.indexOf('\nfunction ', script.indexOf(`function ${name}(`) + 1));
  const modelDefinitions = script.slice(script.indexOf('const PHOTO_MODELS ='), script.indexOf('\nlet ', script.indexOf('const PHOTO_MODELS =')));
  const context = vm.createContext({ URLSearchParams, window: { location: { search: '', hash: '' }, requestAnimationFrame: fn => fn() }, scrolls: 0 });
  vm.runInContext(`${modelDefinitions}\nlet models = []; let activeModel = 0; let activeColor = 0; let activeAngle = 0; let hasAppliedInitialUrlSelection = false; let hasScrolledToHashSelection = false;
    const content = {}, modelDetails = {}, modelExtras = {}, modelSwitcher = {}, colorGallery = {};
    const showroom = { scrollIntoView(options) { if (options.behavior === 'smooth') scrolls++; } };
    function render() {} function setState() {} function dict() {}
    ${['normalize', 'matchesModel', 'matchesPhoto', 'catalogModelPhotos', 'buildModels', 'currentSelection', 'applyUrlSelection', 'showCatalog', 'catalogLocaleHref', 'pickModel'].map(source).join('\n')}`, context);
  const run = code => vm.runInContext(code, context);
  context.inventory = productPages.MODELS.map(model => ({ id: model.id, productType: model.aliases[0], color: Object.keys(model.images)[0], sellPrice: 123, inStock: true }));
  for (const model of productPages.MODELS) {
    context.window.catalogInitialData = { route: { modelId: model.id, slug: model.slug }, initial: { color: { key: Object.keys(model.images)[0] } } };
    run('hasAppliedInitialUrlSelection = false; showCatalog(buildModels([]));');
    assert.strictEqual(run('currentSelection().model.id'), model.id, 'empty stock retains route model on first render');
    assert.strictEqual(run('currentSelection().model.unavailable'), true);
    assert.strictEqual(context.scrolls, 0, 'direct product routes never scroll');
    assert.strictEqual(run("catalogLocaleHref('en')"), `/en/${model.slug}`);
    run('hasAppliedInitialUrlSelection = false; showCatalog(buildModels(inventory));');
    assert.strictEqual(run('currentSelection().model.id'), model.id, 'stocked route selects its model on first render');
    assert.strictEqual(run('currentSelection().photo.product.id'), model.id);
    assert.strictEqual(run('currentSelection().price'), 123);
    assert.strictEqual(context.scrolls, 0);
  }
  context.window.catalogInitialData = { route: { modelId: 'miniPro', slug: 'yandex-station-mini-3-pro' }, initial: { color: { key: 'gray' } } };
  run(`hasAppliedInitialUrlSelection = false; showCatalog(buildModels([
    { id: 'lite', productType: 'Lite 2', color: 'blue', sellPrice: 101, inStock: true },
    { id: 'pro', productType: 'Mini 3 Pro', color: 'gray', sellPrice: 179, inStock: true }
  ]));`);
  assert.strictEqual(run('currentSelection().model.id'), 'miniPro');
  assert.strictEqual(run('currentSelection().photo.colorKey'), 'gray');
  assert.strictEqual(run('currentSelection().price'), 179);
  context.window.location.hash = '#model=light2&color=blue';
  context.window.location.search = '?model=light2';
  run('hasAppliedInitialUrlSelection = false; showCatalog(models);');
  assert.strictEqual(run('currentSelection().model.id'), 'miniPro', 'explicit route takes precedence over query and hash');
  assert.strictEqual(context.scrolls, 0);
  context.window.location.search = '';
  run('activeModel = 0; showCatalog(models);');
  assert.strictEqual(run('currentSelection().model.id'), 'light2', 'refresh preserves user selection');
  assert.strictEqual(run("catalogLocaleHref('en')"), '/en/yandex-station-mini-3-pro', 'language follows route after model switch');
  delete context.window.catalogInitialData;
  context.window.location.hash = '#model=miniPro&color=gray';
  run('hasAppliedInitialUrlSelection = false; showCatalog(models);');
  assert.strictEqual(run('currentSelection().model.id'), 'miniPro');
  assert.strictEqual(run('currentSelection().photo.colorKey'), 'gray');
  assert.strictEqual(context.scrolls, 1);
  assert.strictEqual(run("catalogLocaleHref('en')"), '/en#model=miniPro&color=gray');
  run('activeModel = 0; showCatalog(models);');
  assert.strictEqual(run('currentSelection().model.id'), 'light2');
  assert.strictEqual(context.scrolls, 1, 'refresh must not reapply hash or scroll');
  console.log('client selection checks passed: routes, stock, refresh, language, hash and scroll');
}
main().catch(error => { console.error(error); process.exit(1); });
