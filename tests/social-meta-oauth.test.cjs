'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {CALLBACK,REDIRECT,config,scope,loginUrl,readCookie,encryptToken,getInstagramSubscription,activateInstagramSubscription,exchangeAndVerify,registerMetaOAuth}=require('../social-meta-oauth');
const fs=require('node:fs');
const vm=require('node:vm');
const env={SOCIAL_OAUTH_ENABLED:'true',SOCIAL_META_APP_ID:'123',SOCIAL_IG_CONFIG_ID:'456',SOCIAL_IG_ACCOUNT_ID:'17841469759050645',SOCIAL_IG_BUSINESS_ID:'987',SOCIAL_IG_USERNAME:'shop.test',SOCIAL_IG_APP_SECRET:'fixture-secret-123456',SOCIAL_OAUTH_ENCRYPTION_KEY:'a'.repeat(64)};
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

function metaResponse(data,ok=true) {
  const raw=typeof data==='string'?data:JSON.stringify(data);
  return {ok,json:async()=>JSON.parse(raw),text:async()=>raw};
}

test('subscription discovery reads bounded pages and preserves the exact numeric app ID',async()=>{
  const c=config({...env,SOCIAL_META_APP_ID:'9007199254740993'});
  const credential={scope:scope(c),appId:c.appId,accountId:c.accountId,token:encryptToken(token,c)};
  const calls=[];
  const result=await getInstagramSubscription(c,credential,async(url,options)=>{
    const target=new URL(url); calls.push(target.searchParams.get('after'));
    assert.equal(target.origin,'https://graph.facebook.com');
    assert.equal(target.pathname,'/v27.0/'+c.accountId+'/subscribed_apps');
    assert.equal(target.searchParams.has('access_token'),false);
    assert.equal(options.headers.Authorization,'Bearer '+token);
    assert.equal(options.method,'GET');
    if(calls.length===1)return metaResponse({data:[{id:'9007199254740992'}],paging:{next:target.href+'&after=page-two'}});
    return metaResponse('{"data":[{"id":9007199254740993,"subscribed_fields":["messages"]}]}');
  });
  assert.deepEqual(calls,[null,'page-two']);
  assert.deepEqual(result,{status:'subscribed',accountId:c.accountId,appPresent:true,fields:['messages'],messagesSubscribed:true});
});

test('subscription reports incomplete evidence as unknown instead of not subscribed',async()=>{
  const c=config(env),credential={scope:scope(c),appId:c.appId,accountId:c.accountId,token:encryptToken(token,c)};
  for(const payload of [{data:[{subscribed_fields:['messages']}]},{data:[],paging:{next:'more'}}]){
    const result=await getInstagramSubscription(c,credential,async()=>metaResponse(payload));
    assert.deepEqual(result,{status:'unknown',accountId:c.accountId,appPresent:null,fields:null,messagesSubscribed:null});
  }
  for(const fields of [undefined,['messages',null]]){
    const result=await getInstagramSubscription(c,credential,async()=>metaResponse({data:[{id:c.appId,subscribed_fields:fields}]}));
    assert.deepEqual(result,{status:'subscribed',accountId:c.accountId,appPresent:true,fields:null,messagesSubscribed:null});
  }
  const empty=await getInstagramSubscription(c,credential,async()=>metaResponse({data:[{id:c.appId,subscribed_fields:[]}]}));
  assert.equal(empty.messagesSubscribed,false);
  let calls=0;
  const incomplete=await getInstagramSubscription(c,credential,async(url)=>{
    calls++;
    const next=new URL(url);
    next.searchParams.set('after','page-'+calls);
    return metaResponse({data:[],paging:{next:next.href,cursors:{after:'page-'+calls}}});
  });
  assert.equal(calls,5);
  assert.equal(incomplete.status,'unknown');
  let repeats=0;
  const repeated=await getInstagramSubscription(c,credential,async(url)=>{
    repeats++;
    const next=new URL(url);
    next.searchParams.set('after','same-page');
    return metaResponse({data:[],paging:{next:next.href,cursors:{after:'same-page'}}});
  });
  assert.equal(repeats,2);
  assert.equal(repeated.status,'unknown');
});

test('Instagram subscription check decrypts the saved token in memory and requests only the confirmed Graph account',async()=>{
  const c=config(env),credential={scope:scope(c),appId:c.appId,accountId:c.accountId,token:encryptToken(token,c)};
  const result=await getInstagramSubscription(c,credential,async(url,options)=>{
    const request=new URL(url);
    assert.equal(request.origin,'https://graph.facebook.com');
    assert.equal(request.pathname,'/v27.0/17841469759050645/subscribed_apps');
    assert.equal(request.searchParams.has('access_token'),false);
    assert.equal(options.headers.Authorization,'Bearer '+token);
    assert.equal(request.searchParams.get('appsecret_proof'),crypto.createHmac('sha256',c.secret).update(token).digest('hex'));
    return metaResponse({data:[{id:c.appId,subscribed_fields:['messages','messages','comments']},{id:'124',subscribed_fields:['feed']}]});
  });
  assert.deepEqual(result,{status:'subscribed',accountId:'17841469759050645',appPresent:true,fields:['messages','comments'],messagesSubscribed:true});
  assert.ok(!JSON.stringify(result).includes(token));
});

test('Instagram subscription diagnostics fail closed and never expose provider details',async()=>{
  const c=config(env),credential={scope:scope(c),appId:c.appId,accountId:c.accountId,token:encryptToken(token,c)};
  await assert.rejects(getInstagramSubscription({...c,accountId:'670657789454799'},credential,async()=>assert.fail('wrong ID must not call Meta')),/META_ACCOUNT_MISMATCH/);
  await assert.rejects(getInstagramSubscription(c,{...credential,token:{...credential.token,tag:'0'.repeat(32)}},async()=>assert.fail('invalid token must not call Meta')),/META_TOKEN_DECRYPT_FAILED/);
  const absent=await getInstagramSubscription(c,credential,async()=>metaResponse({data:[]}));
  assert.deepEqual(absent,{status:'not_subscribed',accountId:'17841469759050645',appPresent:false,fields:[],messagesSubscribed:false});
  await assert.rejects(getInstagramSubscription(c,credential,async()=>metaResponse({error:{code:190,message:'secret provider details'}},false)),/META_TOKEN_INVALID/);
  await assert.rejects(getInstagramSubscription(c,credential,async()=>metaResponse({error:{code:200,message:'secret provider details'}},false)),/META_PERMISSION_DENIED/);
  await assert.rejects(getInstagramSubscription(c,credential,async()=>metaResponse({error:{code:17,message:'secret provider details'}},false)),/META_RATE_LIMITED/);
  await assert.rejects(getInstagramSubscription(c,credential,async()=>metaResponse({error:{code:100,message:'secret provider details'}},false)),/META_REQUEST_REJECTED/);
  await assert.rejects(getInstagramSubscription(c,credential,async()=>metaResponse({unexpected:true})),/META_INVALID_RESPONSE/);
});

function mutationLockFixture() {
  let lease=null;
  return {
    update:async(q,u,options)=>{
      assert.equal(q._id,'instagram-mutation-lock');
      assert.equal(options.upsert,true);
      if(lease && lease.expiresAt>q.expiresAt.$lte) throw Object.assign(new Error('busy fixture'),{code:11000});
      lease=u.$set;
    },
    remove:async(q)=>{
      assert.equal(q._id,'instagram-mutation-lock');
      if(lease?.owner===q.owner)lease=null;
    },
  };
}

test('routes consume state once, bind browser cookie and never disclose token',async()=>{
  const routes=new Map(), app={};
  for(const method of ['get','post','delete'])app[method]=(p,...h)=>routes.set(method+' '+p,h);
  const guard=()=>{};let saved,attempt,pending,requests=0,live=true,metaFailure=null;const settings={...env};
  let holdNextStateWrite,holdNextProviderRequest;
  const lock=mutationLockFixture();
  const collection=name=>{
    assert.equal(name,'socialOAuthCredentials');
    return {
      updateOne:async(q,u,options)=>{
        if(q._id!=='instagram')return lock.update(q,u,options);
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
      deleteOne:async(q)=>{if(q._id!=='instagram')return lock.remove(q);saved=attempt=pending=null;},
      findOne:async(_query,options)=>saved?(options?.projection?.token?{username:saved.username,accountId:saved.accountId,businessId:saved.businessId,appId:saved.appId,scope:saved.scope,token:saved.token,expiresAt:saved.expiresAt,savedAt:saved.savedAt}:{username:saved.username,accountId:saved.accountId,businessId:saved.businessId,savedAt:saved.savedAt,expiresAt:saved.expiresAt}):null,
    };
  };
  registerMetaOAuth(app,{env:settings,production:()=>live,collection,requireInventoryHost:guard,requireAuth:guard,requireAdmin:guard,rateAllowed:()=>true,fetchImpl:async(url,...a)=>{requests++;const wait=holdNextProviderRequest;holdNextProviderRequest=null;await wait?.();if(new URL(url).pathname.endsWith('/subscribed_apps'))return metaFailure||metaResponse({data:[{id:c.appId,subscribed_fields:['messages']}]});return provider()(url,...a);}});
  const response=()=>({code:200,headers:{},set(k,v){this.headers[k]=v;return this;},status(n){this.code=n;return this;},sendStatus(n){this.code=n;return this;},cookie(k,v,o){this.cookieValue=v;this.cookieName=k;assert.equal(o.httpOnly,true);assert.equal(o.secure,true);assert.equal(o.sameSite,'lax');},clearCookie(k){this.clearedCookie=k;},json(v){this.body=v;return this;},redirect(n,p){this.code=n;this.path=p;return this;}});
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
  const subscription=routes.get('get /api/admin/social/oauth/subscription');
  assert.deepEqual(subscription.slice(0,3),[guard,guard,guard]);
  res=response();subscription[3]({},res,()=>{});await subscription.at(-1)({},res);
  assert.deepEqual(res.body,{status:'subscribed',accountId:'17841469759050645',appPresent:true,fields:['messages'],messagesSubscribed:true});
  assert.ok(!JSON.stringify(res.body).includes(token));assert.equal(requests,5);
  assert.equal(res.headers['Cache-Control'],'no-store');
  metaFailure=metaResponse({error:{code:190,message:'provider body must not reach UI or logs'}},false);
  res=response();await subscription.at(-1)({},res);
  assert.equal(res.code,502);assert.deepEqual(res.body,{code:'META_TOKEN_INVALID'});
  assert.ok(!JSON.stringify(res.body).includes('provider body must not reach UI or logs'));
  metaFailure=null;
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
  assert.deepEqual(res.body,{enabled:false,authorized:false,canRemove:true,canActivate:false});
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
      const value=path.endsWith('/oauth/status')?{enabled:false,authorized:false,canRemove:true,canActivate:false}:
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

test('admin settings can run a read-only Instagram subscription check and render safe status',async()=>{
  const elements=new Map(),fetches=[];let confirmed=false,activationBody;
  const document={
    getElementById(id){
      if(!elements.has(id))elements.set(id,{disabled:true,textContent:'',addEventListener(type,fn){this[type]=fn;},replaceChildren(){}});
      return elements.get(id);
    },
    querySelectorAll:()=>[],
  };
  const replies={
    '/api/admin/social/status':{draftEnabled:false},
    '/api/admin/social/inbox':{enabled:false,configuredChannels:[],messages:[]},
    '/api/admin/social/oauth/status':{enabled:true,authorized:true,canRemove:true,canActivate:true,connection:{username:'shop.test',accountId:'17841469759050645'}},
    '/api/admin/social/oauth/subscription':{status:'subscribed',accountId:'17841469759050645',appPresent:true,fields:['messages'],messagesSubscribed:true},
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../social-manager-ui'),'utf8'),{
    document,URLSearchParams,confirm:()=>confirmed,history:{replaceState(){}},
    location:{search:'',pathname:'/social-manager',replace(){}},
    localStorage:{getItem:key=>key==='inv_role'?'admin':'test-session'},
    fetch:async(path,options)=>{fetches.push([path,options.method]);if(options.method==='POST') activationBody=JSON.parse(options.body);return {ok:true,json:async()=>replies[path]||{}};},
  });
  await new Promise(resolve=>setImmediate(resolve));
  const button=elements.get('social-ig-subscription-check');
  assert.equal(button.disabled,false);
  await button.click();
  assert.deepEqual(fetches.at(-1),['/api/admin/social/oauth/subscription',undefined]);
  const status=elements.get('social-ig-subscription-status').textContent;
  assert.match(status,/17841469759050645/);assert.match(status,/Наше приложение: найдено/);
  assert.match(status,/Поле messages: подписано/);assert.match(status,/не включается/);
  replies['/api/admin/social/oauth/subscription']={status:'unknown',accountId:'17841469759050645',appPresent:null,fields:null,messagesSubscribed:null};
  await button.click();
  const unknown=elements.get('social-ig-subscription-status').textContent;
  assert.match(unknown,/не удалось определить/);
  assert.doesNotMatch(unknown,/подписки приложения нет|не найдено|не подписано/);
  replies['/api/admin/social/oauth/subscription']={status:'subscribed',accountId:'17841469759050645',appPresent:true,fields:null,messagesSubscribed:null};
  await button.click();
  const missingFields=elements.get('social-ig-subscription-status').textContent;
  assert.match(missingFields,/Наше приложение: найдено/);
  assert.match(missingFields,/Поле messages: не удалось определить/);
  const activate=elements.get('social-ig-subscription-activate');
  assert.equal(activate.disabled,false);
  const before=fetches.length;
  await activate.click();
  assert.equal(fetches.length,before);
  confirmed=true;
  replies['/api/admin/social/oauth/subscription']={status:'subscribed',accountId:'17841469759050645',appPresent:true,fields:['messages'],messagesSubscribed:true};
  await activate.click();
  assert.deepEqual(fetches.at(-1),['/api/admin/social/oauth/subscription','POST']);
  assert.deepEqual(activationBody,{confirm:'messages'});
  assert.match(elements.get('social-ig-subscription-status').textContent,/Поле messages: подписано/);
});

test('subscription activation writes only messages, verifies GET and is idempotent',async()=>{
  const credential={scope:scope(c),appId:c.appId,accountId:c.accountId,token:encryptToken(token,c)};
  let active=false;const methods=[];
  const fetcher=async(url,options)=>{
    const target=new URL(url);
    assert.equal(target.origin,'https://graph.facebook.com');
    assert.equal(target.pathname,'/v27.0/'+c.accountId+'/subscribed_apps');
    assert.equal(target.searchParams.has('access_token'),false);
    assert.equal(target.searchParams.get('appsecret_proof'),crypto.createHmac('sha256',c.secret).update(token).digest('hex'));
    assert.equal(options.headers.Authorization,'Bearer '+token);
    assert.equal(options.redirect,'error');
    methods.push(options.method);
    if(options.method==='POST'){
      assert.equal(options.body,'subscribed_fields=messages');
      assert.equal(options.headers['Content-Type'],'application/x-www-form-urlencoded');
      active=true;return metaResponse({success:true});
    }
    return metaResponse({data:active?[{id:c.appId,subscribed_fields:['messages']}]:[]});
  };
  const result=await activateInstagramSubscription(c,credential,fetcher);
  assert.equal(result.messagesSubscribed,true);
  assert.ok(!JSON.stringify(result).includes(token));
  assert.deepEqual(methods,['GET','POST','GET']);
  await activateInstagramSubscription(c,credential,fetcher);
  assert.deepEqual(methods,['GET','POST','GET','GET']);
});

test('activation refuses ambiguous or unrelated fields and does not retry writes',async()=>{
  const credential={scope:scope(c),appId:c.appId,accountId:c.accountId,token:encryptToken(token,c)};
  for(const [payload,code] of [
    [{data:[{id:c.appId}]},/META_SUBSCRIPTION_UNKNOWN/],
    [{data:[{id:c.appId,subscribed_fields:['comments']}]},/META_SUBSCRIPTION_OTHER_FIELDS/]
  ]){
    await assert.rejects(activateInstagramSubscription(c,credential,async(_url,options)=>{
      assert.equal(options.method,'GET');return metaResponse(payload);
    }),code);
  }
  let methods=[];
  await assert.rejects(activateInstagramSubscription(c,credential,async(_url,options)=>{
    methods.push(options.method);
    return metaResponse(options.method==='POST'?{success:true}:{data:[]});
  }),/META_ACTIVATION_UNCONFIRMED/);
  assert.deepEqual(methods,['GET','POST','GET']);
  methods=[];
  await assert.rejects(activateInstagramSubscription(c,credential,async(_url,options)=>{
    methods.push(options.method);
    if(options.method==='POST')throw Error('sensitive transport error');
    return metaResponse({data:[]});
  }),/META_ACTIVATION_UNCONFIRMED/);
  assert.deepEqual(methods,['GET','POST']);
  await assert.rejects(activateInstagramSubscription({...c,accountId:'670657789454799'},credential,async()=>assert.fail('wrong ID must not call Meta')),/META_ACCOUNT_MISMATCH/);
});

test('activation rejects conflicting rows and reports unexpected fields without a second write',async()=>{
  const credential={scope:scope(c),appId:c.appId,accountId:c.accountId,token:encryptToken(token,c)};
  let calls=[];
  await assert.rejects(activateInstagramSubscription(c,credential,async(_,options)=>{
    calls.push(options.method);
    return metaResponse({data:[{id:c.appId,subscribed_fields:[]},{id:c.appId,subscribed_fields:['comments']}]});
  }),/META_SUBSCRIPTION_UNKNOWN/);
  assert.deepEqual(calls,['GET']);
  calls=[];
  await assert.rejects(activateInstagramSubscription(c,credential,async(_,options)=>{
    calls.push(options.method);
    return metaResponse(options.method==='POST'?{success:true}:calls.length===1?{data:[]}:
      {data:[{id:c.appId,subscribed_fields:['messages','message_reactions']}]});
  }),/META_SUBSCRIPTION_UNEXPECTED_FIELDS/);
  assert.deepEqual(calls,['GET','POST','GET']);
});

test('activation POST requires confirmation, production config, saved credentials and admin guards',async()=>{
  const routes=new Map(),app={};
  for(const method of ['get','post','delete'])app[method]=(p,...h)=>routes.set(method+' '+p,h);
  const guard=()=>{};
  const settings={...env,SOCIAL_WEBHOOK_VERIFY_ENABLED:'true',SOCIAL_IG_VERIFY_TOKEN:'fixture-verify-token'};
  const credential={scope:scope(c),appId:c.appId,accountId:c.accountId,token:encryptToken(token,c),savedAt:new Date()};
  let saved=null,active=false,live=true,allowed=true,writes=0;
  const lock=mutationLockFixture();
  registerMetaOAuth(app,{env:settings,production:()=>live,collection:()=>({findOne:async()=>saved,updateOne:lock.update,deleteOne:lock.remove}),
    requireInventoryHost:guard,requireAuth:guard,requireAdmin:guard,rateAllowed:()=>allowed,
    fetchImpl:async(_url,options)=>{
      if(options.method==='POST'){writes++;active=true;return metaResponse({success:true});}
      return metaResponse({data:active?[{id:c.appId,subscribed_fields:['messages']}]:[]});
    }});
  const route=routes.get('post /api/admin/social/oauth/subscription');
  assert.deepEqual(route.slice(0,3),[guard,guard,guard]);
  const run=async(body)=>{
    const res={code:200,headers:{},set(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(v){this.body=v;return this;}};
    route[3]({},res,()=>{});await route.at(-1)({body},res);return res;
  };
  assert.equal((await run({})).code,400);
  const confirm={confirm:'messages'};
  settings.SOCIAL_WEBHOOK_VERIFY_ENABLED='false';
  assert.equal((await run(confirm)).body.code,'META_WEBHOOK_NOT_CONFIGURED');
  settings.SOCIAL_WEBHOOK_VERIFY_ENABLED='true';
  assert.equal((await run(confirm)).body.code,'META_WEBHOOK_NOT_CONFIGURED');
  settings.SOCIAL_IG_WEBHOOK_DISCARD_ENABLED='true';
  settings.SOCIAL_INBOX_ENABLED='true';
  assert.equal((await run(confirm)).body.code,'META_INBOX_MUST_BE_DISABLED');
  settings.SOCIAL_INBOX_ENABLED='false';
  live=false;assert.equal((await run(confirm)).code,503);live=true;
  allowed=false;assert.equal((await run(confirm)).code,429);allowed=true;
  assert.equal((await run(confirm)).body.code,'INSTAGRAM_NOT_CONNECTED');
  saved={...credential,expiresAt:new Date(0)};
  assert.equal((await run(confirm)).body.code,'INSTAGRAM_NOT_CONNECTED');
  assert.equal(writes,0);
  saved=credential;
  const res=await run(confirm);
  assert.equal(res.code,200);assert.equal(res.headers['Cache-Control'],'no-store');
  assert.equal(res.body.messagesSubscribed,true);assert.equal(writes,1);
  assert.ok(!JSON.stringify(res.body).includes(token));
  await run(confirm);assert.equal(writes,1);
});

test('two instances share the activation lock and deletion cannot report success during activation',async()=>{
  const lock=mutationLockFixture();
  const settings={...env,SOCIAL_WEBHOOK_VERIFY_ENABLED:'true',SOCIAL_IG_WEBHOOK_DISCARD_ENABLED:'true',
    SOCIAL_IG_VERIFY_TOKEN:'fixture-verify-token',SOCIAL_INBOX_ENABLED:'false'};
  let saved={scope:scope(c),appId:c.appId,accountId:c.accountId,token:encryptToken(token,c),savedAt:new Date()};
  let active=false,writes=0,reads=0;
  const started=Promise.withResolvers(),release=Promise.withResolvers();
  const collection=()=>({
    findOne:async()=>saved,updateOne:lock.update,
    deleteOne:async q=>{if(q._id==='instagram')saved=null;else await lock.remove(q);},
  });
  const fetchImpl=async(_,options)=>{
    if(options.method==='POST'){writes++;active=true;return metaResponse({success:true});}
    if(++reads===1){started.resolve();await release.promise;}
    return metaResponse({data:active?[{id:c.appId,subscribed_fields:['messages']}]:[]});
  };
  function instance() {
    const routes=new Map(),app={};
    for(const method of ['get','post','delete'])app[method]=(p,...h)=>routes.set(method+' '+p,h.at(-1));
    registerMetaOAuth(app,{env:settings,production:()=>true,collection,fetchImpl,
      requireInventoryHost(){},requireAuth(){},requireAdmin(){},rateAllowed:()=>true});
    return async (method,path)=>{
      const res={code:200,status(n){this.code=n;return this;},json(v){this.body=v;return this;}};
      await routes.get(method+' /api/admin/social/oauth/'+path)({body:{confirm:'messages'}},res);
      return res;
    };
  }
  const first=instance(),second=instance(),activation=first('post','subscription');
  await started.promise;
  assert.equal((await second('post','subscription')).body.code,'META_ACTIVATION_BUSY');
  assert.equal((await second('delete','connection')).body.code,'META_ACTIVATION_BUSY');
  assert.equal(writes,0);assert.ok(saved);
  release.resolve();
  assert.equal((await activation).code,200);
  assert.equal(writes,1);
  assert.deepEqual((await second('delete','connection')).body,{removed:true});
  assert.equal(saved,null);
});

test('subscription structural diagnostics contain no provider values, cursor URLs or token',async()=>{
  const credential={scope:scope(c),appId:c.appId,accountId:c.accountId,token:encryptToken(token,c)};
  const pages=[];
  const raw={data:[{app_id:c.appId,application:{id:c.appId,subscribed_fields:['messages']},name:'private-name',access_token:token}],paging:{next:'https://example.invalid/?access_token=secret-cursor'}};
  const result=await getInstagramSubscription(c,credential,async()=>metaResponse(raw),
    {requireComplete:true,onDiagnostic:page=>pages.push(page)});
  assert.equal(result.status,'unknown');
  assert.equal(pages.length,1);
  assert.equal(pages[0].rows,1);
  assert.equal(pages[0].items[0].id,'missing');
  assert.equal(pages[0].items[0].appIdMatches,true);
  assert.equal(pages[0].items[0].applicationIdMatches,true);
  assert.equal(pages[0].items[0].nestedApplicationFields,'array');
  assert.equal(pages[0].validNextCursor,false);
  const output=JSON.stringify(pages);
  for(const secret of [token,'private-name','secret-cursor','example.invalid',c.appId]) assert.ok(!output.includes(secret));
});

test('Unified Login app_id response confirms messages without repeating activation',async()=>{
  const credential={scope:scope(c),appId:c.appId,accountId:c.accountId,token:encryptToken(token,c)};
  const calls=[];
  const fetcher=async(_,options)=>{
    calls.push(options.method);
    assert.equal(options.method,'GET');
    return metaResponse({data:[{app_id:c.appId,subscribed_fields:['messages']}]});
  };
  const expected={status:'subscribed',accountId:c.accountId,appPresent:true,fields:['messages'],messagesSubscribed:true};
  assert.deepEqual(await getInstagramSubscription(c,credential,fetcher,{requireComplete:true}),expected);
  assert.deepEqual(await activateInstagramSubscription(c,credential,fetcher),expected);
  assert.deepEqual(calls,['GET','GET']);
});

test('subscription app_id and legacy id must agree when both present',async()=>{
  const credential={scope:scope(c),appId:c.appId,accountId:c.accountId,token:encryptToken(token,c)};
  for(const item of [{app_id:c.appId,id:'999'},{app_id:c.appId,id:null},{id:c.appId,app_id:'invalid'}]){
    const fetcher=async(_,options)=>{
      assert.equal(options.method,'GET');
      return metaResponse({data:[{...item,subscribed_fields:['messages']}]});
    };
    assert.equal((await getInstagramSubscription(c,credential,fetcher,{requireComplete:true})).status,'unknown');
    await assert.rejects(activateInstagramSubscription(c,credential,fetcher),/META_SUBSCRIPTION_UNKNOWN/);
  }
  const both=await getInstagramSubscription(c,credential,async()=>metaResponse({data:[{id:c.appId,app_id:c.appId,subscribed_fields:['messages']}]}),{requireComplete:true});
  assert.equal(both.messagesSubscribed,true);
  const other=await getInstagramSubscription(c,credential,async()=>metaResponse({data:[{app_id:'999',subscribed_fields:['messages']}]}),{requireComplete:true});
  assert.equal(other.appPresent,false);
});
