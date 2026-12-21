const ORIGIN = 'https://heysmart.lv';

const MODELS = [
  { id: 'light2', slug: 'yandex-station-lite-2', aliases: ['лайт 2', 'light 2', 'light2', 'lite 2', 'lite2'], images: { blue: ['images/catalog/light-2/blue/01.webp'], violet: ['images/catalog/light-2/violet/01.webp'], green: ['images/catalog/light-2/green/01.webp'], pink: ['images/catalog/light-2/pink/01.webp'], coral: ['images/catalog/light-2/coral/01.webp'], black: ['images/catalog/light-2/black/01.webp'] }, copy: { ru: { name: 'Яндекс Станция Лайт 2', title: 'Купить Яндекс Станцию Лайт 2 в Риге — цена и наличие | HeySmart', description: 'Яндекс Станция Лайт 2 в Риге: актуальная цена, цвета в наличии, самовывоз по договорённости и помощь с настройкой.', intro: 'Компактная умная колонка с Алисой, LED-дисплеем и голосовым управлением для спальни, кухни или рабочего стола.', features: ['LED-дисплей', 'Голосовое управление', 'Музыка и подкасты', 'Управление совместимым умным домом'], fit: 'Подходит как первая Станция, для спальни, детской, кухни или небольшого рабочего места.', variants: 'Также её ищут как Станция Лайт 2, Алиса Лайт 2, Лайт 2, Лайт2, Yandex Station Lite 2 и Lite 2.' }, en: { name: 'Yandex Station Lite 2', title: 'Yandex Station Lite 2 in Riga — price and availability | HeySmart', description: 'Yandex Station Lite 2 in Riga: current price, available colours, pickup by arrangement and setup help.', intro: 'A compact smart speaker with Alice, an LED display and voice control for a bedroom, kitchen or desk.', features: ['LED display', 'Voice control', 'Music and podcasts', 'Compatible smart-home control'], fit: 'A good first Station for a bedroom, child’s room, kitchen or compact workspace.', variants: 'Also known as Station Lite 2, Lite 2, Lite2 and Alice Lite 2.' } } },
  { id: 'mini3', slug: 'yandex-station-mini-3', aliases: ['мини 3', 'mini 3', 'mini3'], images: { gray: ['images/catalog/mini-3/gray/gallery-front.webp', 'images/catalog/mini-3/gray/gallery-back.webp', 'images/catalog/mini-3/gray/gallery-detail.webp'], black: ['images/catalog/1000139772-1.png'], violet: ['images/catalog/mini-3/violet/transparent.webp'] }, copy: { ru: { name: 'Яндекс Станция Мини 3', title: 'Алиса Мини 3 (Яндекс Станция) купить в Риге | HeySmart', description: 'Купить колонку Алиса Мини 3 (Яндекс Станция Mini 3) в Риге и Латвии. Узнайте актуальную цену, доступные цвета, условия доставки и помощь с настройкой.', intro: 'Компактная Станция с Алисой, LED-дисплеем и более собранным звучанием для ежедневного использования.', features: ['LED-дисплей', 'Сбалансированный звук', 'Таймеры и будильники', 'Голосовое управление', 'Matter по Wi-Fi'], fit: 'Подходит для кухни, спальни, кабинета или гостиной, когда нужна компактная колонка на каждый день.', variants: 'Её также называют Станция Мини 3, Алиса Мини 3, Мини 3, Мини3, Yandex Station Mini 3 и Mini3.' }, en: { name: 'Yandex Station Mini 3', title: 'Buy Yandex Station Mini 3 in Riga, Latvia | HeySmart', description: 'Buy Yandex Station Mini 3 with Alice in Riga, Latvia. Check current pricing, available colours, delivery options, and setup assistance.', intro: 'A compact Station with Alice, an LED display and balanced sound for everyday listening.', features: ['LED display', 'Balanced sound', 'Timers and alarms', 'Voice control', 'Matter over Wi-Fi'], fit: 'A compact everyday speaker for a kitchen, bedroom, office or living room.', variants: 'Also known as Station Mini 3, Mini 3, Mini3 and Alice Mini 3.' } } },
  { id: 'miniPro', slug: 'yandex-station-mini-3-pro', aliases: ['мини 3 про', 'мини про', 'mini 3 pro', 'mini3 pro', 'mini pro', 'minipro'], images: { green: ['images/catalog/mini-pro/green/gallery-front.webp', 'images/catalog/mini-pro/green/gallery-back.webp', 'images/catalog/mini-pro/green/gallery-detail.webp'], blue: ['images/catalog/mini-pro/blue/gallery-front.webp', 'images/catalog/mini-pro/blue/gallery-back.webp', 'images/catalog/mini-pro/blue/gallery-detail.webp'], gray: ['images/catalog/mini-pro/gray/01.webp'], graphite: ['images/catalog/mini-pro/graphite/01.png'] }, copy: { ru: { name: 'Яндекс Станция Мини 3 Про', title: 'Алиса Мини 3 Про: купить в Риге, Латвия | HeySmart', description: 'Купить Алису Мини 3 Про (Яндекс Станция Mini 3 Pro) в Риге и Латвии. Узнайте цену, доступные цвета, условия доставки, возможности Zigbee и настройки.', intro: 'Компактная Станция с усиленным звуком, Zigbee и возможностями центра умного дома.', features: ['Усиленный звук', 'Zigbee', 'LED-дисплей', 'Сценарии умного дома'], fit: 'Подходит тем, кому нужен компактный формат с более широкими возможностями умного дома.', variants: 'Также известна как Станция Мини Про, Мини 3 Про, Мини3 Про, Mini 3 Pro, Mini3 Pro и Mini Pro.' }, en: { name: 'Yandex Station Mini 3 Pro', title: 'Buy Yandex Station Mini 3 Pro in Riga | HeySmart', description: 'Buy Yandex Station Mini 3 Pro with Alice in Riga, Latvia. Explore pricing, available colours, delivery options, Zigbee and setup help.', intro: 'A compact Station with stronger sound, Zigbee and smart-home hub features.', features: ['Stronger sound', 'Zigbee', 'LED display', 'Smart-home scenarios'], fit: 'For buyers who want a compact speaker with wider smart-home capabilities.', variants: 'Also known as Station Mini Pro, Mini 3 Pro, Mini3 Pro and Mini Pro.' } } },
  { id: 'street', slug: 'yandex-station-street', aliases: ['стрит', 'street'], images: { green: ['images/catalog/street/green/01.webp', 'images/catalog/street/green/02.webp', 'images/catalog/street/green/03.webp'], gray: ['images/catalog/street/gray/01.webp'], violet: ['images/catalog/street/violet/gallery-front.webp', 'images/catalog/street/violet/gallery-back.webp', 'images/catalog/street/violet/gallery-detail.webp'], black: ['images/catalog/street/black/gallery-front.webp', 'images/catalog/street/black/gallery-back.webp', 'images/catalog/street/black/gallery-detail.webp'] }, copy: { ru: { name: 'Яндекс Станция Стрит', title: 'Купить Яндекс Станцию Стрит в Риге — цена и наличие | HeySmart', description: 'Яндекс Станция Стрит в Риге: актуальная цена, наличие и помощь с выбором портативной колонки.', intro: 'Портативная Станция с аккумулятором, защитой от влаги и Bluetooth для дома, прогулок и поездок.', features: ['Встроенный аккумулятор', 'Bluetooth', 'Защита от влаги', 'Голосовое управление'], fit: 'Подходит для балкона, двора, поездок и ситуаций, где колонку хочется брать с собой.', variants: 'Её ищут как Станция Стрит, Яндекс Стрит, Алиса Стрит, Стрит, Yandex Station Street и Station Street.' }, en: { name: 'Yandex Station Street', title: 'Yandex Station Street in Riga — price and availability | HeySmart', description: 'Yandex Station Street in Riga: current price, availability and help choosing a portable speaker.', intro: 'A portable Station with a battery, moisture protection and Bluetooth for home, trips and time outside.', features: ['Built-in battery', 'Bluetooth', 'Moisture protection', 'Voice control'], fit: 'For a balcony, yard, trips, and use where you want to take the speaker with you.', variants: 'Also known as Station Street, Yandex Street, Street and Alice Street.' } } },
];

function normalize(value) { return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim(); }
function findBySlug(slug) { return MODELS.find(model => model.slug === slug) || null; }
function findById(id) { return MODELS.find(model => model.id === id) || null; }
function modelProducts(model, products) {
  return (products || []).filter(product => {
    const text = normalize([product.productType, product.label, product.color].join(' '));
    // Mini 3 must not inherit Mini 3 Pro offers or SKUs.
    if (model.id === 'mini3' && findById('miniPro').aliases.some(alias => text.includes(normalize(alias)))) return false;
    return model.aliases.some(alias => text.includes(normalize(alias)));
  });
}
function colorKey(model, product, fallback = Object.keys(model.images)[0]) {
  const text = normalize([product.color, product.label].join(' '));
  const aliases = {
    gray: ['сер', 'grey'], black: ['черн', 'графит', 'graphite'], violet: ['фиолет', 'лилов', 'purple', 'lilac'],
    green: ['зелен', 'олив'], blue: ['голуб', 'син'], pink: ['розов'], coral: ['корал'],
    graphite: ['черн', 'графит', 'black'],
  };
  return Object.keys(model.images).find(key => [key, ...aliases[key]].some(alias => text.includes(alias))) || fallback;
}
function absolute(asset) { return `${ORIGIN}/${asset}`; }
function build(model, products) { const matched = modelProducts(model, products); const stock = matched.filter(product => product.inStock).map(product => ({ ...product, colorKey: colorKey(model, product) })); const gallery = stock.flatMap(product => (model.images[product.colorKey] || []).map(image => ({ image, colorKey: product.colorKey }))); return { stock, prices: stock.map(product => Number(product.sellPrice) || 0).filter(price => price > 0), allPrices: matched.map(product => Number(product.sellPrice) || 0).filter(price => price > 0), gallery: gallery.length ? gallery : Object.entries(model.images).slice(0, 1).flatMap(([colorKey, images]) => images.map(image => ({ image, colorKey }))), images: [...new Set(gallery.map(item => item.image))] }; }
function schema(model, locale, data, canonical) {
  const copy = model.copy[locale];
  const availableOffers = data.stock
    .filter(product => Number(product.sellPrice) > 0)
    .map(product => ({
      '@type': 'Offer',
      priceCurrency: 'EUR',
      price: String(Number(product.sellPrice)),
      availability: 'https://schema.org/InStock',
      url: canonical,
    }));
  // Google Product snippets require an offer, review, or aggregate rating.
  // Keep the product page indexable without advertising an unverified price.
  if (!availableOffers.length) return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${canonical}#webpage`,
    url: canonical,
    inLanguage: locale,
    name: copy.name,
  };
  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${canonical}#product`,
    name: copy.name,
    brand: { '@type': 'Brand', name: 'Yandex' },
    url: canonical,
    image: (data.images.length ? data.images : Object.values(model.images).flat()).map(absolute),
    description: copy.intro,
    sku: data.stock.map(product => product.id).join(', ') || undefined,
  };
  // Never publish price/availability from sold-out variants or placeholder data.
  // Historical sold-out prices can otherwise produce misleading Google price snippets.
  if (availableOffers.length === 1) productSchema.offers = availableOffers[0];
  else if (availableOffers.length > 1) {
    const prices = availableOffers.map(offer => Number(offer.price));
    productSchema.offers = {
      '@type': 'AggregateOffer',
      priceCurrency: 'EUR',
      lowPrice: String(Math.min(...prices)),
      highPrice: String(Math.max(...prices)),
      offerCount: availableOffers.length,
      availability: 'https://schema.org/InStock',
      url: canonical,
    };
  }

  return productSchema;
}
function commercialDescription(model, locale, data) {
  if (!['mini3', 'miniPro'].includes(model.id)) return model.copy[locale].description;
  const pro = model.id === 'miniPro';
  const prices = data.prices;
  const lowestPrice = prices.length ? Math.min(...prices) : null;
  const stockColours = data.stock.map(item => colorKey(model, item, '')).filter(Boolean);
  const hasColourChoice = new Set(stockColours).size > 1;
  if (locale === 'en') {
    const name = pro ? 'Yandex Station Mini 3 Pro' : 'Yandex Station Mini 3';
    const features = pro ? 'Supports Zigbee and Matter over Wi-Fi.' : 'Compact design, Matter over Wi-Fi.';
    const details = hasColourChoice ? `${features} Choice of colours.` : features;
    return lowestPrice === null
      ? `${name} with Alice in Riga, Latvia. Ask about current price and availability. ${details} Pickup by arrangement and delivery across Latvia.`
      : `${name} with Alice in Riga from €${lowestPrice}. ${details} Ask about pickup or delivery across Latvia.`;
  }
  const name = pro ? 'Яндекс Станция Мини 3 Про' : 'Яндекс Станция Мини 3';
  const features = pro ? 'Встроенный Zigbee и Matter по Wi-Fi.' : 'Компактный формат, Matter по Wi-Fi.';
  const details = hasColourChoice ? `${features} Цвета на выбор.` : features;
  return lowestPrice === null
    ? `${name} с Алисой в Риге: уточните цену и наличие. ${details} Самовывоз по договорённости и доставка по Латвии.`
    : `${name} с Алисой в Риге от ${lowestPrice} €. ${details} Самовывоз по договорённости и доставка по Латвии.`;
}

function pageOptions(model, locale, products, requestedColor = '') {
  const canonicalUrl = `${ORIGIN}/${locale}/${model.slug}`;
  const data = build(model, products);
  const copy = { ...model.copy[locale], description: commercialDescription(model, locale, data) };
  const first = data.gallery.find(item => item.colorKey === requestedColor) || data.gallery[0];
  const product = data.stock.filter(item => item.colorKey === first.colorKey)
    .sort((a, b) => (Number(a.sellPrice) || 0) - (Number(b.sellPrice) || 0))[0];
  return {
    model, copy, locale, forcedLocale: locale, canonicalUrl,
    hreflang: ['ru', 'en'].map(lang => `<link rel="alternate" hreflang="${lang}" href="${ORIGIN}/${lang}/${model.slug}">`).join('\n  '),
    structuredData: schema(model, locale, data, canonicalUrl),
    initial: { model: { id: model.id }, color: { key: first.colorKey, image: first.image }, product, price: Number(product?.sellPrice) || 0 },
    stockText: data.stock.length ? (locale === 'en' ? 'In stock' : 'В наличии') : (locale === 'en' ? 'Currently unavailable' : 'Сейчас нет в наличии'),
  };
}
function sitemapUrls() { return MODELS.flatMap(model => ['ru', 'en'].map(locale => ({ loc: `${ORIGIN}/${locale}/${model.slug}`, lastmod: model.id === 'light2' ? '2026-10-27' : ['mini3', 'miniPro'].includes(model.id) ? '2026-12-02' : model.id === 'street' ? '2026-11-11' : '2026-09-03' }))); }
function catalogItemList(locale, canonical) { return { '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage', '@id': `${canonical}#webpage`, url: canonical, inLanguage: locale }, { '@type': 'ItemList', '@id': `${canonical}#catalog`, name: locale === 'en' ? 'HeySmart catalog' : 'Каталог HeySmart', itemListElement: MODELS.map((model, index) => ({ '@type': 'ListItem', position: index + 1, url: `${ORIGIN}/${locale}/${model.slug}`, name: model.copy[locale].name })) }] }; }
module.exports = { MODELS, findBySlug, findById, pageOptions, sitemapUrls, catalogItemList };
