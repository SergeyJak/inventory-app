'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const crypto = require('node:crypto');
const fs = require('node:fs');
const { configFor, verifySignature, normalizeEvents, createInboxStore, registerMetaInbox } = require('../social-meta-inbox');
const secret = 'fixture-secret-at-least-sixteen';
const now = Date.now(), accountId = '12345';
const env = { SOCIAL_FB_ACCOUNT_ID: accountId, SOCIAL_FB_APP_SECRET: secret, SOCIAL_FB_VERIFY_TOKEN: 'fixture-verification-token' };
const event = { sender: { id: '67890' }, recipient: { id: accountId }, timestamp: now, message: { mid: 'm_1', text: 'Price?' } };
const payload = (events = [event], id = accountId, object = 'page') => ({ object, entry: [{ id, messaging: events }] });
const signature = raw => 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');
test('webhook signature validates exact raw bytes and rejects missing or malformed signature', () => {
  const raw = Buffer.from(JSON.stringify(payload()));
  assert.equal(verifySignature(raw, signature(raw), secret), true);
  assert.equal(verifySignature(Buffer.concat([raw, Buffer.from(' ')]), signature(raw), secret), false);
  for (const bad of [undefined, 'sha1=abc', 'sha256=' + 'x'.repeat(64), 'sha256=' + '0'.repeat(64)]) assert.equal(verifySignature(raw, bad, secret), false);
  assert.equal(verifySignature({}, signature(raw), secret), false);
});
test('provider configuration is separate and fails closed', () => {
  assert.equal(configFor(env,'facebook').accountId, accountId);
  assert.equal(configFor(env,'instagram'), null);
  assert.equal(configFor({...env, SOCIAL_FB_ACCOUNT_ID:'abc'},'facebook'), null);
  assert.equal(configFor({...env, SOCIAL_FB_APP_SECRET:'short'},'facebook'), null);
});
test('normalization scopes account, recipient, inbound text and time; dedup IDs are stable', () => {
  const bad = [
    {...event, message:{...event.message,is_echo:true}},
    {...event, message:{...event.message,is_deleted:true}},
    {...event, message:{mid:'attachment',attachments:[{}]}},
    {...event, recipient:{id:'999'}},
    {...event, sender:{id:accountId}},
    {...event, timestamp:now+120000},
    {...event, timestamp:now-31*86400000},
  ];
  const rows = normalizeEvents(payload([event,...bad]), 'facebook',accountId,now);
  assert.equal(rows.length,1); assert.equal(rows[0].text,'Price?');
  assert.equal(rows[0].expiresAt.getTime(),now+30*86400000);
  assert.equal(rows[0]._id,normalizeEvents(payload(),'facebook',accountId,now)[0]._id);
  assert.notEqual(rows[0]._id,normalizeEvents(payload([event],accountId,'instagram'),'instagram',accountId,now)[0]._id);
  assert.deepEqual(normalizeEvents(payload([event],'999'),'facebook',accountId,now),[]);
  assert.throws(()=>normalizeEvents(payload(),'instagram',accountId,now));
});
test('store uses TTL, stable upsert, scoped list and erasure with dedup tombstone', async () => {
  const indexes=[], saved=new Map();let filter, projection, deletion;
  const collection={
    createIndex:async (...args)=>indexes.push(args),
    updateOne:async (q,update,opts)=>{assert.equal(opts.upsert,true);if(!saved.has(q._id))saved.set(q._id,{...update.$setOnInsert});},
    find:(q,opts)=>{filter=q;projection=opts.projection;return {sort(){return this;},limit(n){assert.equal(n,51);return this;},async toArray(){return [];}};},
    updateMany:async (q,u)=>{deletion=q; for(const row of saved.values())if(row.conversation===q.conversation){for(const key of Object.keys(u.$unset))delete row[key];Object.assign(row,u.$set);}return {modifiedCount:1};},
  };
  const store=createInboxStore(()=>collection), rows=normalizeEvents(payload(),'facebook',accountId,now);
  await store.insert(rows);await store.insert(rows);
  assert.equal(saved.size,1);assert.equal(indexes.length,3);assert.deepEqual(indexes[0],[{expiresAt:1},{expireAfterSeconds:0}]);
  const scope=[{channel:'facebook',accountId}];
  await store.list(scope,new Date(now));assert.deepEqual(filter.$or,scope);assert.deepEqual(filter.deleted,{$ne:true});assert.equal(projection.sender,undefined);
  await store.removeConversation(scope,rows[0].conversation);assert.deepEqual(deletion.$or,scope);
  await store.insert(rows);assert.deepEqual(saved.get(rows[0]._id),{_id:rows[0]._id,expiresAt:rows[0].expiresAt,deleted:true});
});
test('route wiring is admin-only for inbox and raw-parser before global JSON middleware', async () => {
  const routes=new Map(), app={get:(p,...h)=>routes.set('GET '+p,h),post:(p,...h)=>routes.set('POST '+p,h),delete:(p,...h)=>routes.set('DELETE '+p,h)};
  const host=()=>{},auth=()=>{},admin=()=>{},raw=()=>{};let active=false,inserted=0;
  registerMetaInbox(app,{express:{raw:opts=>{assert.equal(opts.inflate,false);assert.equal(opts.limit,'128kb');return raw;}},env,enabled:()=>active,store:{insert:async rows=>{inserted+=rows.length;}},requireInventoryHost:host,requireAuth:auth,requireAdmin:admin});
  for(const key of ['GET /api/admin/social/inbox','DELETE /api/admin/social/inbox/:conversation']) assert.deepEqual(routes.get(key).slice(0,3),[host,auth,admin]);
  const handlers=routes.get('POST /api/webhooks/meta/:channel');assert.equal(handlers.at(-2),raw);
  const makeRes=()=>({code:200,sendStatus(code){this.code=code;return this;}});
  let res=makeRes();handlers[1]({params:{channel:'facebook'}},res,()=>assert.fail('disabled'));assert.equal(res.code,404);
  active=true;let next=false;handlers[1]({params:{channel:'facebook'}},makeRes(),()=>{next=true;});assert.equal(next,true);
  const body=Buffer.from(JSON.stringify(payload()));
  res=makeRes();await handlers.at(-1)({params:{channel:'facebook'},body,get:()=>''},res);assert.equal(res.code,403);assert.equal(inserted,0);
  res=makeRes();await handlers.at(-1)({params:{channel:'facebook'},body,get:()=>signature(body)},res);assert.equal(res.code,200);assert.equal(inserted,1);
  const server=fs.readFileSync(require.resolve('../server.js'),'utf8');
  assert.ok(server.indexOf('registerMetaInbox(app,')<server.indexOf("app.use(express.json({ limit: '30mb' }))"));
  assert.match(server,/SOCIAL_INBOX_ENABLED === 'true'[\s\S]*?isProductionRailwayEnvironment\(\) && requestHost\(req\) === INVENTORY_HOST/);
});

test('cursor paginates equal timestamps and rejects malformed tokens', async () => {
  const {decodeInboxCursor}=require('../social-meta-inbox');
  const scope=[{channel:'facebook',accountId}];
  const rows=Array.from({length:51},(_,i)=>({_id:(99-i).toString(16).padStart(64,'0'),timestamp:new Date(now)}));
  let queries=[];
  const collection={createIndex:async()=>{},find(q){
    queries.push(q);
    const batch=q.$and ? rows.filter(x=>x._id<q.$and[0].$or[1]._id.$lt) : rows;
    return {sort(value){assert.deepEqual(value,{timestamp:-1,_id:-1});return this;},
      limit(size){assert.equal(size,51);return this;},toArray:async()=>batch};
  }};
  const store=createInboxStore(()=>collection);
  const a=await store.list(scope,new Date(now));
  assert.equal(a.messages.length,50);
  const cursor=decodeInboxCursor(a.nextCursor);
  assert.equal(cursor.timestamp.getTime(),now);
  assert.equal(cursor.id,rows[49]._id);
  assert.equal(typeof cursor.scope,'string');
  const b=await store.list(scope,new Date(now),cursor);
  assert.deepEqual(b,{messages:[rows[50]],nextCursor:null});
  assert.deepEqual(queries[1].$or,scope);
  await assert.rejects(store.list([{channel:'facebook',accountId:'456'}],new Date(now),cursor),
    {code:'INBOX_SCOPE_CHANGED'});
  assert.equal(queries.length,2,'stale cursor is rejected before querying');
  assert.equal(decodeInboxCursor('bad'),null);
  assert.equal(decodeInboxCursor([a.nextCursor]),null);
});

test('verification-only mode accepts challenge without enabling event storage',async()=>{
  const routes=new Map(), app={get:(p,...h)=>routes.set('GET '+p,h),post:(p,...h)=>routes.set('POST '+p,h),delete(){}};
  const guard=()=>{};
  registerMetaInbox(app,{express:{raw:()=>guard},env,enabled:()=>false,verificationEnabled:()=>true,
    store:{insert:async()=>assert.fail('event storage must remain disabled')},requireInventoryHost:guard,requireAuth:guard,requireAdmin:guard});
  const response=()=>({code:200,sendStatus(n){this.code=n;return this;},type(){return this;},send(v){this.body=v;return this;}});
  const get=routes.get('GET /api/webhooks/meta/:channel').at(-1);
  let res=response();get({params:{channel:'facebook'},query:{'hub.mode':'subscribe','hub.verify_token':env.SOCIAL_FB_VERIFY_TOKEN,'hub.challenge':'123'}},res);assert.equal(res.body,'123');
  res=response();get({params:{channel:'facebook'},query:{'hub.mode':'subscribe','hub.verify_token':'wrong','hub.challenge':'123'}},res);assert.equal(res.code,403);
  const post=routes.get('POST /api/webhooks/meta/:channel');
  res=response();post[1]({params:{channel:'facebook'}},res,()=>assert.fail('disabled'));assert.equal(res.code,404);
});

test('signed Instagram pilot deliveries are acknowledged without storage, even with conflicting inbox flag',async()=>{
  const routes=new Map(),app={get(){},post:(p,...h)=>routes.set(p,h),delete(){}};
  const guard=()=>{}, id='17841469759050645';
  const settings={...env,SOCIAL_IG_ACCOUNT_ID:id,SOCIAL_IG_APP_SECRET:secret,
    SOCIAL_IG_VERIFY_TOKEN:'fixture-test-verification',SOCIAL_IG_WEBHOOK_DISCARD_ENABLED:'true',SOCIAL_WEBHOOK_VERIFY_ENABLED:'true'};
  let live=false,inserted=0;
  registerMetaInbox(app,{express:{raw:()=>guard},env:settings,enabled:()=>live,verificationEnabled:()=>true,
    store:{insert:async rows=>{inserted+=rows.length;}},requireInventoryHost:guard,requireAuth:guard,requireAdmin:guard});
  const post=routes.get('/api/webhooks/meta/:channel');
  const body=Buffer.from(JSON.stringify(payload([{...event,recipient:{id}}],id,'instagram')));
  const deliver=async sig=>{
    const req={params:{channel:'instagram'},body,get:()=>sig};
    const res={code:200,sendStatus(n){this.code=n;return this;}};
    let allowed=false;post[1](req,res,()=>{allowed=true;});
    if(allowed)await post.at(-1)(req,res);
    return res.code;
  };
  assert.equal(await deliver(signature(body)),200);
  assert.equal(await deliver(''),403);
  live=true;assert.equal(await deliver(signature(body)),200);
  assert.equal(inserted,0);
  settings.SOCIAL_IG_WEBHOOK_DISCARD_ENABLED='false';
  assert.equal(await deliver(signature(body)),200);
  assert.equal(inserted,1);
});
