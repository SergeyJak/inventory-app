'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {CALLBACK,REDIRECT,config,scope,loginUrl,readCookie,exchangeAndVerify,registerMetaOAuth}=require('../social-meta-oauth');
const env={SOCIAL_OAUTH_ENABLED:'true',SOCIAL_META_APP_ID:'123',SOCIAL_IG_CONFIG_ID:'456',SOCIAL_IG_ACCOUNT_ID:'789',SOCIAL_IG_BUSINESS_ID:'987',SOCIAL_IG_USERNAME:'shop.test',SOCIAL_IG_APP_SECRET:'fixture-secret-123456',SOCIAL_OAUTH_ENCRYPTION_KEY:'a'.repeat(64)};
const c=config(env),token='fixture-access-token';
function provider(overrides={}){
  return async(url,options)=>{
    const u=new URL(url);assert.equal(u.origin,'https://graph.facebook.com');assert.equal(options.redirect,'error');
    let body;
    if(u.pathname.endsWith('/oauth/access_token')){
      assert.equal(u.searchParams.get('redirect_uri'),REDIRECT);
      assert.equal(u.searchParams.get('client_secret'),c.secret);assert.equal(u.searchParams.get('code'),'test-code');
      body={access_token:token};
    }else{
      assert.equal(options.headers.Authorization,'Bearer '+token);
      assert.equal(u.searchParams.get('appsecret_proof'),crypto.createHmac('sha256',c.secret).update(token).digest('hex'));
      body=u.pathname.endsWith('/assigned_instagram_accounts')?
        {data:[{id:c.accountId,username:c.username}]}:{client_business_id:c.businessId};
    }
    return {ok:true,json:async()=>({...body,...(overrides[u.pathname]||{})})};
  };
}
test('configuration fails closed and login uses fixed callback and code flow',()=>{
  assert.equal(config({...env,SOCIAL_OAUTH_ENCRYPTION_KEY:'bad'}),null);
  assert.equal(config({...env,SOCIAL_IG_BUSINESS_ID:''}),null);
  const u=new URL(loginUrl(c,'b'.repeat(64)));
  assert.equal(u.origin,'https://www.facebook.com');
  assert.equal(u.searchParams.get('config_id'),'456');
  assert.equal(u.searchParams.get('state'),'b'.repeat(64));
  assert.equal(u.searchParams.get('response_type'),'code');
  assert.equal(u.searchParams.get('redirect_uri'),REDIRECT);
  assert.ok(!u.href.includes(c.secret));
  assert.equal(readCookie('__Secure-heysmart-meta='+ 'a'.repeat(64)), 'a'.repeat(64));
  assert.equal(readCookie('__Secure-heysmart-meta=bad'),null);
});
test('exchange verifies actual account and business and encrypts access token',async()=>{
  const row=await exchangeAndVerify(c,'test-code',provider());
  assert.equal(row.accountId,c.accountId);
  assert.equal(row.businessId,c.businessId);
  assert.ok(!JSON.stringify(row).includes(token));
  const decipher=crypto.createDecipheriv('aes-256-gcm',c.key,Buffer.from(row.token.iv,'hex'));
  decipher.setAAD(Buffer.from(scope(c)));decipher.setAuthTag(Buffer.from(row.token.tag,'hex'));
  assert.equal(Buffer.concat([decipher.update(Buffer.from(row.token.ciphertext,'base64')),decipher.final()]).toString(),token);
  for(const override of [
    {'/v27.0/me':{client_business_id:'111'}},
    {'/v27.0/me/assigned_instagram_accounts':{data:[{id:'000',username:c.username}]}},
    {'/v27.0/me/assigned_instagram_accounts':{data:[{id:c.accountId,username:'wrong'}]}},
    {'/v27.0/me/assigned_instagram_accounts':{paging:{next:'more'}}}
  ]) await assert.rejects(exchangeAndVerify(c,'test-code',provider(override)),/META_ASSET_MISMATCH/);
});
test('routes consume state once, bind browser cookie and never disclose token',async()=>{
  const routes=new Map(), app={};
  for(const method of ['get','post','delete'])app[method]=(p,...h)=>routes.set(method+' '+p,h);
  const guard=()=>{}, states=new Map();let saved,attempt,requests=0,live=true;
  const collection=name=>name==='socialOAuthStates'?{
    createIndex:async()=>{},insertOne:async(row)=>states.set(row._id,row),
    findOneAndDelete:async(q)=>{const row=states.get(q._id);if(!row||row.browser!==q.browser||row.scope!==q.scope||row.expiresAt<=q.expiresAt.$gt)return null;states.delete(q._id);return row;}
  }:{updateOne:async(q,u)=>{attempt=u.$set.attempt;},replaceOne:async(q,row)=>{if(q.attempt!==attempt)return {matchedCount:0};saved=row;attempt=null;return {matchedCount:1};},findOne:async()=>saved?{username:saved.username,accountId:saved.accountId,expiresAt:saved.expiresAt,savedAt:saved.savedAt}:null};
  registerMetaOAuth(app,{env,production:()=>live,collection,requireInventoryHost:guard,requireAuth:guard,requireAdmin:guard,rateAllowed:()=>true,fetchImpl:async(...a)=>{requests++;return provider()(...a);}});
  const response=()=>({code:200,set(){return this;},status(n){this.code=n;return this;},sendStatus(n){this.code=n;return this;},cookie(k,v,o){this.cookieValue=v;assert.equal(o.httpOnly,true);assert.equal(o.secure,true);assert.equal(o.sameSite,'lax');},clearCookie(){},json(v){this.body=v;return this;},redirect(n,p){this.code=n;this.path=p;return this;}});
  const start=routes.get('post /api/admin/social/oauth/start');
  assert.deepEqual(start.slice(0,3),[guard,guard,guard]);
  const callback=routes.get('get '+CALLBACK).at(-1);
  let res=response();live=false;await start.at(-1)({user:{}},res);assert.equal(res.code,503);
  live=true;res=response();await start.at(-1)({user:{}},res);const state=new URL(res.body.url).searchParams.get('state'),cookie=res.cookieValue;
  const req={query:{state,code:'test-code'},headers:{cookie:'__Secure-heysmart-meta='+cookie}};
  res=response();await callback({...req,headers:{cookie:'__Secure-heysmart-meta='+'b'.repeat(64)}},res);
  assert.match(res.path,/invalid$/);assert.equal(requests,0);
  res=response();await callback(req,res);assert.match(res.path,/saved$/);assert.equal(requests,3);
  assert.ok(!JSON.stringify(saved).includes(token));assert.ok(!res.path.includes(token));
  res=response();await callback(req,res);assert.match(res.path,/invalid$/);assert.equal(requests,3);
  res=response();await routes.get('get /api/admin/social/oauth/status').at(-1)({},res);
  assert.equal(res.body.authorized,true);assert.ok(!JSON.stringify(res.body).includes('ciphertext'));
});
