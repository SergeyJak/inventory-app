'use strict';
const assert = require('node:assert/strict');
const { normalizeReview, registerReviews } = require('../reviews');
const valid = { name: ' Anna ', text: ' Great service! ', rating: 5, locale: 'en' };
assert.deepEqual(normalizeReview(valid), { name: 'Anna', text: 'Great service!', rating: 5, locale: 'en' });
for (const invalid of [null, [], {...valid,rating:0}, {...valid,rating:6}, {...valid,rating:4.5}, {...valid,rating:'5'}, {...valid,name:'A'}, {...valid,text:'short'}, {...valid,locale:'xx'}, {...valid,text:'a'.repeat(1501)}]) assert.equal(normalizeReview(invalid),null);
const routes = new Map(), app = {};
for (const method of ['get','post']) app[method]=(path,...handlers)=>routes.set(method+' '+path,handlers);
const host=()=>{},auth=()=>{},admin=()=>{};
let inserted, publishedFilter, update, deleted, allowed=true;
const col = {
  insertOne: async r=>{inserted=r;},
  find: (f,options)=>{publishedFilter=f;assert.ok(options.projection);return {sort(){return this},skip(){return this},limit(){return this},async toArray(){return []}};},
  aggregate: pipeline=>{assert.deepEqual(pipeline[0],{$match:{status:'published'}});return {async toArray(){return []}};},
  updateOne: async (filter,change)=>{update={filter,change};return {matchedCount:1}},
  deleteOne: async filter=>{deleted=filter;return {deletedCount:1}},
  countDocuments: async()=>0
};
registerReviews(app,{collection:()=>col,requireInventoryHost:host,requireAuth:auth,requireAdmin:admin,rateAllowed:()=>allowed});
for(const key of ['get /api/admin/reviews','post /api/admin/reviews/:id']) assert.deepEqual(routes.get(key).slice(0,3),[host,auth,admin]);
async function call(key,req={}){
  const res={code:200,set(k,v){assert.equal(k,'Cache-Control');assert.equal(v,'no-store')},status(n){this.code=n;return this},json(body){this.body=body;return this}};
  await routes.get(key).at(-1)({query:{},is:()=>true,...req},res);return res;
}
(async()=>{
  let r=await call('post /api/public/reviews',{body:{...valid,status:'published',reply:'injected'}});
  assert.equal(r.code,201);assert.equal(inserted.status,'pending');assert.equal(inserted.reply,'');assert.equal(inserted.name,'Anna');
  r=await call('post /api/public/reviews',{body:{...valid,website:'spam'}});assert.equal(r.code,400);
  allowed=false;r=await call('post /api/public/reviews',{body:valid});assert.equal(r.code,429);
  r=await call('get /api/public/reviews');assert.deepEqual(publishedFilter,{status:'published'});assert.equal(r.body.count,0);
  const id=inserted.id;
  r=await call('post /api/admin/reviews/:id',{params:{id},body:{action:'publish',rating:1,text:'changed'}});assert.equal(r.code,200);assert.equal(update.change.$set.status,'published');assert.equal(update.change.$set.rating,undefined);assert.equal(update.change.$set.text,undefined);
  r=await call('post /api/admin/reviews/:id',{params:{id},body:{action:'hide'}});assert.equal(update.change.$set.status,'hidden');
  r=await call('post /api/admin/reviews/:id',{params:{id},body:{action:'reply',reply:' Thank you! '}});assert.equal(update.change.$set.reply,'Thank you!');
  r=await call('post /api/admin/reviews/:id',{params:{id},body:{action:'delete'}});assert.deepEqual(deleted,{id});
  console.log('customer review tests passed');
})().catch(err=>{console.error(err);process.exitCode=1;});
