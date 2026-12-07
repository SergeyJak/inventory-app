'use strict';
const assert = require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {normalizeReview,registerReviews}=require('../reviews');
const valid={name:' Anna ',text:' Great service! ',rating:5,locale:'en'};
assert.deepEqual(normalizeReview(valid),{name:'Anna',text:'Great service!',rating:5,locale:'en'});
for(const invalid of [null,[],{...valid,rating:0},{...valid,rating:6},{...valid,rating:4.5},{...valid,rating:'5'},{...valid,name:'A'},{...valid,text:'short'},{...valid,locale:'xx'},{...valid,text:'a'.repeat(1501)}]){
  assert.equal(normalizeReview(invalid),null);
}
const routes=new Map(),app={},docs=new Map();
for(const method of ['get','post'])app[method]=(path,...handlers)=>routes.set(method+' '+path,handlers);
const host=()=>{},auth=()=>{},admin=()=>{};
let allowed=true;
function matches(doc,filter){
  return Object.entries(filter).every(([key,v])=>{
    if(key==='$or')return v.some(alternative=>matches(doc,alternative));
    if(v&&typeof v==='object'){
      if('$lt' in v)return doc[key]<v.$lt;
      if('$exists' in v)return Object.hasOwn(doc,key)===v.$exists;
    }
    return doc[key]===v;
  });
}
function applyProjection(doc,projection={}){
  const include=Object.keys(projection).some(key=>projection[key]===1);
  return Object.fromEntries(Object.entries(doc).filter(([key])=>include?projection[key]===1:projection[key]!==0));
}
const col={
  async insertOne(doc){if(docs.has(doc._id))throw Object.assign(Error('duplicate'),{code:11000});docs.set(doc._id,{...doc});},
  find(filter,{projection}){
    let rows=[...docs.values()].filter(doc=>matches(doc,filter));
    return {
      sort(keys){
        rows.sort((a,b)=>{for(const [key,direction] of Object.entries(keys)){if(a[key]!==b[key])return (a[key]<b[key]?-1:1)*direction;}return 0;});
        return this;
      },
      skip(n){rows=rows.slice(n);return this;},
      limit(n){rows=rows.slice(0,n);return this;},
      async toArray(){return rows.map(doc=>applyProjection(doc,projection));}
    };
  },
  async findOne(filter,{projection}){
    const row=[...docs.values()].find(doc=>matches(doc,filter));
    return row?applyProjection(row,projection):null;
  },
  aggregate(pipeline){
    assert.deepEqual(pipeline[0],{$match:{status:'published'}});
    const rows=[...docs.values()].filter(doc=>doc.status==='published');
    return {async toArray(){return rows.length?[{count:rows.length,average:rows.reduce((n,r)=>n+r.rating,0)/rows.length}]:[];}};
  },
  async updateOne(filter,change){
    const doc=[...docs.values()].find(value=>matches(value,filter));
    if(!doc)return {matchedCount:0};
    Object.assign(doc,change.$set);doc.version=(doc.version??0)+change.$inc.version;
    return {matchedCount:1};
  },
  async deleteOne(filter){
    const doc=[...docs.values()].find(value=>matches(value,filter));
    return {deletedCount:doc&&docs.delete(doc._id)?1:0};
  },
  async countDocuments(filter){return [...docs.values()].filter(doc=>matches(doc,filter)).length;}
};
registerReviews(app,{collection:()=>col,requireInventoryHost:host,requireAuth:auth,requireAdmin:admin,rateAllowed:()=>allowed});
for(const key of ['get /api/admin/reviews','post /api/admin/reviews/:id'])assert.deepEqual(routes.get(key).slice(0,3),[host,auth,admin]);
async function call(key,req={}){
  const res={code:200,set(k,v){assert.equal(k,'Cache-Control');assert.equal(v,'no-store')},status(n){this.code=n;return this},json(body){this.body=body;return this}};
  await routes.get(key).at(-1)({query:{},is:()=>true,...req},res);return res;
}
const post=body=>call('post /api/public/reviews',{body});
const list=cursor=>call('get /api/public/reviews',{query:cursor?{cursor}:{}});
const moderate=(id,version,action,extra={})=>call('post /api/admin/reviews/:id',{params:{id},body:{version,action,...extra}});

(async()=>{
  const body={...valid,submissionId:randomUUID()};
  assert.equal((await post(valid)).code,400);
  const responses=await Promise.all([post({...body,status:'published',reply:'injected'}),post(body)]);
  assert.deepEqual(responses.map(r=>r.code),[201,201]);
  assert.equal(docs.size,1,'even overlapping retries must not add another document');
  const first=[...docs.values()][0];
  assert.equal(first.status,'pending');assert.equal(first.reply,'');assert.equal(first.name,'Anna');
  assert.equal((await post({...body,text:'Different review text'})).code,409);
  assert.equal((await post({...body,website:'spam'})).code,400);
  allowed=false;assert.equal((await post(body)).code,429);allowed=true;
  assert.equal((await list()).body.count,0);
  assert.equal((await moderate(first.id,1,'hide')).code,200);
  assert.equal((await moderate(first.id,1,'publish')).code,409);
  assert.equal(first.status,'hidden');
  assert.equal((await moderate(first.id,1,'delete')).code,409);
  assert.equal((await moderate(first.id,2,'publish',{rating:1,text:'changed'})).code,200);
  assert.equal(first.rating,5);assert.equal(first.text,'Great service!');
  assert.equal((await moderate(first.id,3,'reply',{reply:' Thank you! '})).code,200);
  assert.equal(first.reply,'Thank you!');
  assert.equal((await moderate(first.id,4,'delete')).code,200);
  assert.equal(docs.size,0);

  const stamp='2026-12-07T10:00:00.000Z';
  for(let n=1;n<=14;n++){
    const id='00000000-0000-0000-0000-'+String(n).padStart(12,'0');
    docs.set(id,{_id:id,id,status:'published',name:'Review '+n,text:'Review text',locale:'en',rating:5,createdAt:stamp});
  }
  const firstPage=(await list()).body;
  assert.equal(firstPage.reviews.length,12);assert.equal(firstPage.reviews[0].name,'Review 14');
  assert.ok(firstPage.nextCursor);assert.equal(firstPage.reviews[0].id,undefined);
  const latest=[...docs.values()].at(-1);
  assert.equal((await moderate(latest.id,0,'hide')).code,200,'legacy rows without version remain editable');
  assert.equal(latest.version,1);
  assert.equal((await moderate(latest.id,0,'publish')).code,409);
  const secondPage=(await list(firstPage.nextCursor)).body;
  assert.deepEqual(secondPage.reviews.map(r=>r.name),['Review 2','Review 1']);
  assert.equal(secondPage.nextCursor,null);assert.equal(secondPage.count,13);
  assert.equal((await list('not-a-cursor')).code,400);
  console.log('customer review tests passed');
})().catch(err=>{console.error(err);process.exitCode=1;});
