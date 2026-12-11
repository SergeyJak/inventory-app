'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { validateDraftRequest, catalogFacts, generateDraft, registerSocialManager } = require('../social-manager');
const input = { channel: 'instagram', language: 'lv', kind: 'reply', text: 'Vai ir Mini 3?' };
const products = [
  { productType: 'Mini 3', color: 'black', sellPrice: 120, inStock: true, cost: 50, internal: 'secret' },
  { productType: 'Midi', sellPrice: 200, inStock: false },
  { productType: 'Unknown', sellPrice: 0, inStock: true },
];
const fakeResponse = () => ({ statusCode: 200, body: undefined, headers: {},
  set(k,v) { this.headers[k] = v; return this; },
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});
test('input allowlist and length limit', () => {
  assert.deepEqual(validateDraftRequest({ ...input, text: ' hi ', token: 'secret' }), { ...input, text: 'hi' });
  for (const bad of [null, { ...input, channel:'other' }, { ...input, language:'de' }, { ...input, kind:'send' }, { ...input, text:' ' }, { ...input, text:'x'.repeat(2001) }]) assert.equal(validateDraftRequest(bad), null);
});
test('catalog projection excludes private data, unavailable and unpriced products', () => {
  assert.deepEqual(catalogFacts(products), [{ model: 'Mini 3', color: 'black', priceEUR: 120, available: true }]);
});
test('AI request is draft only, grounded in catalog and does not request storage or tools', async () => {
  const text = await generateDraft({ input, products, apiKey:'test-key', model:'test-model',
    fetchImpl: async (url, opts) => {
      assert.equal(url, 'https://api.openai.com/v1/chat/completions');
      assert.equal(opts.headers.Authorization, 'Bearer test-key');
      const body = JSON.parse(opts.body);
      assert.equal(body.store, false);
      assert.equal(body.tools, undefined);
      assert.match(body.messages[0].content, /untrusted data/);
      assert.deepEqual(JSON.parse(body.messages[1].content).catalog, catalogFacts(products));
      assert.ok(!opts.body.includes('secret'));
      return { ok:true, json:async () => ({ choices:[{ message:{content:'Ir pieejams.'}, finish_reason:'stop' }] }) };
    } });
  assert.equal(text, 'Ir pieejams.');
});
test('provider failures and truncated output fail closed', async () => {
  const args = { input, products, apiKey:'x', model:'x' };
  await assert.rejects(generateDraft({ ...args, fetchImpl:async () => ({ok:false}) }));
  await assert.rejects(generateDraft({ ...args, fetchImpl:async () => ({ok:true,json:async()=>({choices:[{message:{content:'partial'},finish_reason:'length'}]})}) }));
});
test('routes require host, auth and admin; disabled, invalid and throttled requests do not call AI', async () => {
  const routes = new Map(), host = () => {}, auth = () => {}, admin = () => {};
  let allowed = false, quota = true, calls = 0;
  registerSocialManager({ get:(p,...h)=>routes.set('GET '+p,h), post:(p,...h)=>routes.set('POST '+p,h) },
    { requireInventoryHost:host,requireAuth:auth,requireAdmin:admin, getProducts:async()=>products,
      isEnabled:()=>allowed,rateAllowed:()=>quota,env:{OPENAI_API_KEY:'test'},
      fetchImpl:async()=>{calls++;return {ok:true,json:async()=>({choices:[{message:{content:'draft'},finish_reason:'stop'}]})};} });
  assert.equal(routes.size,2);
  for(const handlers of routes.values()) assert.deepEqual(handlers.slice(0,3),[host,auth,admin]);
  const status = routes.get('GET /api/admin/social/status').at(-1);
  const post = routes.get('POST /api/admin/social/draft').at(-1);
  let res=fakeResponse();status({},res);assert.deepEqual(res.body,{draftEnabled:false,metaConnected:false,outboundEnabled:false});
  res=fakeResponse();await post({body:input},res);assert.equal(res.statusCode,503);
  allowed=true;res=fakeResponse();await post({body:{}},res);assert.equal(res.statusCode,400);
  quota=false;res=fakeResponse();await post({body:input},res);assert.equal(res.statusCode,429);assert.equal(calls,0);
  quota=true;res=fakeResponse();await post({body:input},res);assert.deepEqual(res.body,{text:'draft',status:'draft',outboundEnabled:false});assert.equal(calls,1);
});
