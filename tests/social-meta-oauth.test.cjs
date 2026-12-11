'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {CALLBACK,REDIRECT,config,scope,loginUrl,readCookie,exchangeAndVerify,registerMetaOAuth}=require('../social-meta-oauth');
const fs=require('node:fs');
const vm=require('node:vm');
const env={SOCIAL_OAUTH_ENABLED:'true',SOCIAL_META_APP_ID:'123',SOCIAL_IG_CONFIG_ID:'456',SOCIAL_IG_ACCOUNT_ID:'789',SOCIAL_IG_BUSINESS_ID:'987',SOCIAL_IG_USERNAME:'shop.test',SOCIAL_IG_APP_SECRET:'fixture-secret-123456',SOCIAL_OAUTH_ENCRYPTION_KEY:'a'.repeat(64)};
const c=config(env),token='fixture-access-token';
const permissionFixture={is_valid:true,app_id:c.appId,scopes:['instagram_basic','instagram_manage_messages']};
function provider(overrides={},cfg=c){
  return async(url,options)=>{
    const u=new URL(url);assert.equal(u.origin,'https://graph.facebook.com');assert.equal(options.redirect,'error');
    let body;
    if(u.pathname.endsWith('/oauth/access_token')){
      assert.equal(u.searchParams.get('redirect_uri'),REDIRECT);
      assert.equal(u.searchParams.get('client_secret'),c.secret);assert.equal(u.searchParams.get('code'),'test-code');
      body={access_token:token};
    }else if(u.pathname.endsWith('/debug_token')){
      assert.equal(u.searchParams.get('input_token'),token);
      assert.equal(options.headers.Authorization,'Bearer '+c.appId+'|'+c.secret);
      body={data:permissionFixture};
    }else{
      assert.equal(options.headers.Authorization,'Bearer '+token);
      assert.equal(u.searchParams.get('appsecret_proof'),crypto.createHmac('sha256',c.secret).update(token).digest('hex'));
      body=u.pathname.endsWith('/assigned_instagram_accounts')?
        {data:[{id:cfg.accountId,username:cfg.username}]}:{client_business_id:c.businessId};
    }
    body={...body,...(overrides[u.pathname]||{})};
    return {ok:true,json:async()=>body,text:async()=>JSON.stringify(body)};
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
  const state='d'.repeat(64), browser='a'.repeat(64);
  const name='__Secure-heysmart-meta-'+crypto.createHash('sha256').update(state).digest('hex');
  assert.equal(readCookie(name+'='+browser,state),browser);
  assert.equal(readCookie(name+'=bad',state),null);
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
test('OAuth keeps only tokens issued for this app with messaging and no extra product permissions',async()=>{
  for(const grant of [
    {...permissionFixture,is_valid:false},
    {...permissionFixture,expires_at:Math.floor(Date.now()/1000)-10},
    {...permissionFixture,app_id:'111'},
    {...permissionFixture,scopes:['instagram_basic']},
    {...permissionFixture,scopes:[...permissionFixture.scopes,'instagram_content_publish']},
    {...permissionFixture,granular_scopes:[{scope:'instagram_manage_messages',target_ids:['111']}]},
  ]) await assert.rejects(exchangeAndVerify(c,'test-code',provider({'/v27.0/debug_token':{data:grant}})),/META_PERMISSION_MISMATCH/);
  const expiry=Math.floor(Date.now()/1000)+3600;
  const grant={...permissionFixture,scopes:[...permissionFixture.scopes,'public_profile'],expires_at:expiry,
    granular_scopes:[{scope:'instagram_manage_messages',target_ids:[c.accountId]}]};
  const row=await exchangeAndVerify(c,'test-code',provider({'/v27.0/debug_token':{data:grant}}));
  assert.equal(row.expiresAt.getTime(),expiry*1000);
});

test('Meta numeric account targets match exactly, including IDs above JS safe integer range',async()=>{
  for(const id of ['789','9007199254740993','178414697590506451']){
    const cfg={...c,accountId:id};
    const rawProvider=rawId=>async(url,options)=>{
      const response=await provider({},cfg)(url,options);
      if(!new URL(url).pathname.endsWith('/debug_token')) return response;
      const body=JSON.stringify({data:{...permissionFixture,
        granular_scopes:[{scope:'instagram_manage_messages',target_ids:['NUMERIC_ID']}]}})
        .replace('"NUMERIC_ID"',rawId);
      return {...response,text:async()=>body,json:async()=>JSON.parse(body)};
    };
    const accepted=await exchangeAndVerify(cfg,'test-code',rawProvider(id));
    assert.equal(accepted.accountId,id);
    await assert.rejects(exchangeAndVerify(cfg,'test-code',rawProvider(String(BigInt(id)-1n))),/META_PERMISSION_MISMATCH/);
  }
});

test('routes consume state once, bind browser cookie and never disclose token',async()=>{
  const routes=new Map(), app={};
  for(const method of ['get','post','delete'])app[method]=(p,...h)=>routes.set(method+' '+p,h);
  const guard=()=>{};let saved,attempt,pending,requests=0,live=true;const settings={...env};
  let holdNextStateWrite,holdNextProviderRequest;
  const collection=name=>{
    assert.equal(name,'socialOAuthCredentials');
    return {
      updateOne:async(q,u)=>{
        attempt=u.$set.attempt;pending=u.$set.pending;
        const wait=holdNextStateWrite;holdNextStateWrite=null;
        await wait?.();
      },
      findOneAndUpdate:async(q,u)=>{
        assert.deepEqual(u,{$unset:{pending:''}});
        if(!pending||q.attempt!==attempt||pending.browser!==q['pending.browser']||
            pending.scope!==q['pending.scope']||pending.expiresAt<=q['pending.expiresAt'].$gt)return null;
        pending=null;return {_id:'instagram'};
      },
      replaceOne:async(q,row)=>{
        if(q.attempt!==attempt)return {matchedCount:0};
        saved=row;attempt=pending=null;return {matchedCount:1};
      },
      deleteOne:async()=>{saved=attempt=pending=null;},
      findOne:async()=>saved?{username:saved.username,accountId:saved.accountId,expiresAt:saved.expiresAt,savedAt:saved.savedAt}:null,
    };
  };
  registerMetaOAuth(app,{env:settings,production:()=>live,collection,requireInventoryHost:guard,requireAuth:guard,requireAdmin:guard,rateAllowed:()=>true,fetchImpl:async(...a)=>{requests++;const wait=holdNextProviderRequest;holdNextProviderRequest=null;await wait?.();return provider()(...a);}});
  const response=()=>({code:200,set(){return this;},status(n){this.code=n;return this;},sendStatus(n){this.code=n;return this;},cookie(k,v,o){this.cookieValue=v;this.cookieName=k;assert.equal(o.httpOnly,true);assert.equal(o.secure,true);assert.equal(o.sameSite,'lax');},clearCookie(k){this.clearedCookie=k;},json(v){this.body=v;return this;},redirect(n,p){this.code=n;this.path=p;return this;}});
  const start=routes.get('post /api/admin/social/oauth/start');
  assert.deepEqual(start.slice(0,3),[guard,guard,guard]);
  const callback=routes.get('get '+CALLBACK).at(-1);
  let res=response();live=false;await start.at(-1)({user:{}},res);assert.equal(res.code,503);
  live=true;res=response();await start.at(-1)({user:{}},res);const state=new URL(res.body.url).searchParams.get('state'),cookie=res.cookieValue,name=res.cookieName;
  const req={query:{state,code:'test-code'},headers:{cookie:name+'='+cookie}};
  res=response();await callback({...req,headers:{cookie:name+'='+'b'.repeat(64)}},res);
  assert.match(res.path,/invalid$/);assert.equal(requests,0);
  res=response();await callback(req,res);assert.match(res.path,/saved$/);assert.equal(requests,4);
  assert.ok(!JSON.stringify(saved).includes(token));assert.ok(!res.path.includes(token));
  res=response();await callback(req,res);assert.match(res.path,/invalid$/);assert.equal(requests,4);
  res=response();await routes.get('get /api/admin/social/oauth/status').at(-1)({},res);
  assert.equal(res.body.authorized,true);assert.ok(!JSON.stringify(res.body).includes('ciphertext'));

  const first=response(),second=response();
  const firstStored=Promise.withResolvers(), releaseFirst=Promise.withResolvers();
  holdNextStateWrite=async()=>{firstStored.resolve();await releaseFirst.promise;};
  const firstStart=start.at(-1)({user:{}},first);
  await firstStored.promise;
  await start.at(-1)({user:{}},second);
  releaseFirst.resolve();await firstStart;
  assert.notEqual(first.cookieName,second.cookieName,'separate browser cookies for attempts in two tabs');
  const queryFor=r=>({state:new URL(r.body.url).searchParams.get('state'),code:'test-code'});
  const header=[first,second].map(r=>r.cookieName+'='+r.cookieValue).join('; ');
  res=response();await callback({query:queryFor(first),headers:{cookie:header}},res);
  assert.match(res.path,/invalid$/);assert.notEqual(res.clearedCookie,second.cookieName);assert.equal(requests,4);
  res=response();await callback({query:queryFor(second),headers:{cookie:second.cookieName+'='+second.cookieValue}},res);
  assert.match(res.path,/saved$/);
  const exchanging=response();await start.at(-1)({user:{}},exchanging);
  const exchangeStarted=Promise.withResolvers(),releaseExchange=Promise.withResolvers();
  holdNextProviderRequest=async()=>{exchangeStarted.resolve();await releaseExchange.promise;};
  const exchangeResponse=response();
  const exchange=callback({query:queryFor(exchanging),headers:{cookie:exchanging.cookieName+'='+exchanging.cookieValue}},exchangeResponse);
  await exchangeStarted.promise;
  const pendingRemoval=response();await start.at(-1)({user:{}},pendingRemoval);
  assert.ok(pending);
  settings.SOCIAL_OAUTH_ENABLED='false';
  const status=routes.get('get /api/admin/social/oauth/status').at(-1);
  res=response();await status({},res);
  assert.deepEqual(res.body,{enabled:false,authorized:false,canRemove:true});
  res=response();await routes.get('delete /api/admin/social/oauth/connection').at(-1)({},res);
  assert.equal(res.body.removed,true);assert.equal(saved,null);assert.equal(pending,null);
  releaseExchange.resolve();await exchange;
  assert.match(exchangeResponse.path,/invalid$/);assert.equal(saved,null);
  live=false;
  res=response();await status({},res);assert.equal(res.body.canRemove,false);
});

test('admin page still offers token removal when new connections are disabled',async()=>{
  const elements=new Map(),fetches=[],navigation=[];
  const document={
    getElementById(id){
      if(!elements.has(id))elements.set(id,{disabled:true,addEventListener(type,fn){this[type]=fn;},replaceChildren(){}});
      return elements.get(id);
    },
    querySelectorAll:()=>[],
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../social-manager-ui'),'utf8'),{
    document,URLSearchParams,confirm:()=>true,
    location:{search:'',replace:path=>navigation.push(path)},
    localStorage:{getItem:key=>key==='inv_role'?'admin':'test-session'},
    fetch:async(path,options)=>{
      fetches.push([path,options.method]);
      const value=path.endsWith('/oauth/status')?{enabled:false,authorized:false,canRemove:true}:
        path.endsWith('/connection')?{removed:true}:{enabled:false};
      return {ok:true,json:async()=>value};
    },
  });
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(elements.get('social-oauth-connect').disabled,true);
  const remove=elements.get('social-oauth-remove');
  assert.equal(remove.disabled,false);
  await remove.click();
  assert.deepEqual(fetches.at(-1),['/api/admin/social/oauth/connection','DELETE']);
  assert.deepEqual(navigation,['/social-manager']);
});
