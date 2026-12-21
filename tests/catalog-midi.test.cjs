const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const client = read('catalog.js');
const server = read('server.js');
const definitions = (src, symbol) => src.slice(src.indexOf('const ' + symbol), src.indexOf('\n];', src.indexOf('const ' + symbol)) + 3);
const funcs = (src, names) => names.map(name => {
  const match = src.match(new RegExp('^function ' + name + '\\([^]*?^}', 'm'));
  return match?.[0] || '';
}).join('\n');
const gray = { id: 'midi-gray', productType: 'Миди', color: 'Серый', sellPrice: 220, inStock: true };
const orange = { id: 'midi-orange', productType: 'Миди', color: 'Оранжевый', sellPrice: 225, inStock: true };
const black = { id: 'midi-black', productType: 'Миди', color: 'Чёрный', sellPrice: 230, inStock: true };
const sold = { id: 'midi-white', productType: 'Миди', color: 'Белый', sellPrice: 240, inStock: false };
const products = [gray, orange, black, sold];

const browser = vm.createContext({ window: {}, products, gray, dict: () => undefined });
vm.runInContext(definitions(client, 'PHOTO_MODELS') + '\n' +
  funcs(client, ['normalize', 'matchesModel', 'matchesPhoto', 'catalogModelPhotos', 'buildModels', 'colorName']), browser);
const run = code => vm.runInContext(code, browser);
assert.equal(run('buildModels([gray])[0]?.photos[0].colorKey'), 'gray', 'gray-only stock shows the Midi model');
assert.equal(run('buildModels([gray])[0].photos[0].price'), 220);
assert.match(run('buildModels([gray])[0].photos[0].photos[0]'), /midi\/gray\/front\.webp$/);
assert.equal(run('buildModels(products)[0].photos.map(p => p.colorKey).join(",")'), 'black,gray,stock-оранжевыи');
assert.equal(run('colorName(buildModels(products)[0].photos[2])'), 'Оранжевый');
assert.match(run('buildModels(products)[0].photos[2].photos[0]'), /photo-unavailable\.svg$/);

const ssr = vm.createContext({ products, gray, productPages: require('../product-pages') });
vm.runInContext(definitions(server, 'CATALOG_INITIAL_PRODUCTS') + '\n' +
  funcs(server, ['normalizeCatalogText', 'firstCatalogProduct', 'productsForCatalogModel', 'productForCatalogColor', 'catalogModelColors']), ssr);
assert.equal(vm.runInContext('firstCatalogProduct([gray])?.color.key', ssr), 'gray');
assert.equal(vm.runInContext('firstCatalogProduct([products[1]])?.color.label', ssr), 'Оранжевый');
assert.match(vm.runInContext('firstCatalogProduct([products[1]])?.color.image', ssr), /photo-unavailable\.svg$/);
for (const asset of [...['front', 'back', 'top'].map(angle => `images/catalog/midi/gray/${angle}.webp`), 'images/catalog/photo-unavailable.svg']) {
  assert.ok(fs.statSync(path.join(__dirname, '..', asset)).size > 100, asset);
}
console.log('Midi inventory, gray photo and photo-less color regression passed');
