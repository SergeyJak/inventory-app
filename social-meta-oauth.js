'use strict';
const crypto = require('node:crypto');

const CALLBACK = '/api/oauth/meta/instagram/callback';
const REDIRECT = 'https://inv-app.up.railway.app' + CALLBACK;
const COOKIE_PREFIX = '__Secure-heysmart-meta-';
const TTL = 10 * 60 * 1000;
const GRAPH = 'https://graph.facebook.com/v27.0';
const CONFIRMED_INSTAGRAM_ACCOUNT_ID = '17841469759050645';
const REQUIRED_PERMISSIONS = ['instagram_basic','instagram_manage_messages'];
const ALLOWED_PERMISSIONS = new Set([...REQUIRED_PERMISSIONS,'public_profile']);
const isId = v => typeof v === 'string' && /^[0-9]{1,40}$/.test(v);
const exactId = v => isId(v) ? v : Number.isSafeInteger(v) && v>=0 ? String(v) : null;
const isNonce = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const hash = v => crypto.createHash('sha256').update(v).digest('hex');
const cookieName = state => COOKIE_PREFIX + hash(state);
const nonce = () => crypto.randomBytes(32).toString('hex');

function config(env) {
  const appId = env.SOCIAL_META_APP_ID, configId = env.SOCIAL_IG_CONFIG_ID;
  const secret = env.SOCIAL_IG_APP_SECRET;
  const accountId = env.SOCIAL_IG_ACCOUNT_ID, businessId = env.SOCIAL_IG_BUSINESS_ID;
  const username = env.SOCIAL_IG_USERNAME;
  const keyHex = env.SOCIAL_OAUTH_ENCRYPTION_KEY;
  if (![appId, configId, accountId, businessId].every(isId) ||
      typeof secret !== 'string' || secret.length < 16 ||
      typeof username !== 'string' || !/^[a-zA-Z0-9._]{1,30}$/.test(username) ||
      !isNonce(keyHex)) return null;
  return { appId, configId, secret, accountId, businessId, username: username.toLowerCase(), key: Buffer.from(keyHex,'hex') };
}
function scope(c) {
  return crypto.createHmac('sha256',c.key).update(JSON.stringify([c.appId,c.configId,c.accountId,c.businessId,c.username,c.secret])).digest('hex');
}
function loginUrl(c, state) {
  const url = new URL('https://www.facebook.com/dialog/oauth');
  url.search = new URLSearchParams({client_id:c.appId, config_id:c.configId, redirect_uri:REDIRECT,
    response_type:'code', override_default_response_type:'true', prompt:'login', state}).toString();
  return url.toString();
}
function readCookie(header,state) {
  if (!isNonce(state)) return null;
  const prefix = cookieName(state)+'=';
  const matches = String(header || '').split(';').map(v=>v.trim()).filter(v=>v.startsWith(prefix));
  if (matches.length !== 1) return null;
  const value = matches[0].slice(prefix.length);
  return isNonce(value) ? value : null;
}
function encryptToken(token,c) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', c.key, iv);
  cipher.setAAD(Buffer.from(scope(c)));
  const encrypted = Buffer.concat([cipher.update(token,'utf8'),cipher.final()]);
  return {iv:iv.toString('hex'),tag:cipher.getAuthTag().toString('hex'),ciphertext:encrypted.toString('base64')};
}
function decryptToken(encrypted,c) {
  if (!encrypted || typeof encrypted !== 'object' ||
      typeof encrypted.iv !== 'string' || !/^[0-9a-f]{24}$/.test(encrypted.iv) ||
      typeof encrypted.tag !== 'string' || !/^[0-9a-f]{32}$/.test(encrypted.tag) ||
      typeof encrypted.ciphertext !== 'string' || encrypted.ciphertext.length>65536 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encrypted.ciphertext)) {
    throw new Error('META_TOKEN_DECRYPT_FAILED');
  }
  try {
    const decipher=crypto.createDecipheriv('aes-256-gcm',c.key,Buffer.from(encrypted.iv,'hex'));
    decipher.setAAD(Buffer.from(scope(c)));
    decipher.setAuthTag(Buffer.from(encrypted.tag,'hex'));
    const token=Buffer.concat([decipher.update(Buffer.from(encrypted.ciphertext,'base64')),decipher.final()]).toString('utf8');
    if (!token || /[\r\n]/.test(token)) throw new Error('invalid token');
    return token;
  } catch {throw new Error('META_TOKEN_DECRYPT_FAILED');}
}
function metaDiagnostic(error) {
  const code=Number(error?.code);
  if (code===190 || code===102) return 'META_TOKEN_INVALID';
  if (code===10 || code===200) return 'META_PERMISSION_DENIED';
  if (code===4 || code===17) return 'META_RATE_LIMITED';
  if (code===100) return 'META_REQUEST_REJECTED';
  if (error?.name==='AbortError' || error?.name==='TimeoutError') return 'META_TIMEOUT';
  return 'META_API_UNAVAILABLE';
}
function parseExactMetaJson(text) {
  // Meta can encode IDs as bare integers beyond Number's exact range.
  return JSON.parse(text,(_key,value,context)=>
    typeof value==='number' && !Number.isSafeInteger(value) && isId(context?.source) ? context.source : value);
}
function subscriptionPageCursor(paging,endpoint) {
  if (typeof paging?.next!=='string') return null;
  try {
    const next=new URL(paging.next);
    if(next.origin!==endpoint.origin || next.pathname!==endpoint.pathname || next.username || next.password) return null;
    const cursor=paging.cursors?.after ?? next.searchParams.get('after');
    return typeof cursor==='string' && cursor.length>0 && cursor.length<=2048 ? cursor : null;
  } catch {return null;}
}
function instagramDiscardConfigured(env) {
  return env.SOCIAL_IG_WEBHOOK_DISCARD_ENABLED==='true' &&
    env.SOCIAL_WEBHOOK_VERIFY_ENABLED==='true' &&
    env.SOCIAL_IG_ACCOUNT_ID===CONFIRMED_INSTAGRAM_ACCOUNT_ID &&
    typeof env.SOCIAL_IG_VERIFY_TOKEN==='string' && env.SOCIAL_IG_VERIFY_TOKEN.length>=16;
}
const MUTATION_LOCK_ID = 'instagram-mutation-lock';
const MUTATION_LEASE_MS = 90000;
async function withInstagramMutation(collection, fn) {
  const owner=nonce(), now=new Date(), expiresAt=new Date(now.getTime()+MUTATION_LEASE_MS);
  try {
    await collection.updateOne({_id:MUTATION_LOCK_ID,expiresAt:{$lte:now}},
      {$set:{owner,expiresAt}},{upsert:true,maxTimeMS:5000});
  } catch(error) {
    if(error?.code===11000) throw new Error('META_ACTIVATION_BUSY');
    throw error;
  }
  try {
    if(Date.now()+5000>=expiresAt.getTime()) throw new Error('META_ACTIVATION_BUSY');
    return await fn(expiresAt.getTime());
  }
  finally {
    // Don't remove a newer lease if this one expired. A failed cleanup is bounded by expiry.
    try {await collection.deleteOne({_id:MUTATION_LOCK_ID,owner},{maxTimeMS:5000});} catch {}
  }
}
// A fixed schema only: never return provider URLs, cursors, IDs, names, error bodies or tokens.
function subscriptionShape(data,c,endpoint) {
  const shape=value=>value===undefined?'missing':value===null?'null':Array.isArray(value)?'array':typeof value;
  const match=value=>exactId(value)===c.appId;
  const paging=data.paging;
  return {rows:data.data.length,items:data.data.slice(0,8).map(item=>({
    type:shape(item),id:shape(item?.id),idMatches:match(item?.id),
    appId:shape(item?.app_id),appIdMatches:match(item?.app_id),
    app:shape(item?.app),appIdNestedMatches:match(item?.app?.id),
    application:shape(item?.application),applicationIdMatches:match(item?.application?.id),
    subscribedFields:shape(item?.subscribed_fields),
    fields:shape(item?.fields),
    nestedAppFields:shape(item?.app?.subscribed_fields),
    nestedApplicationFields:shape(item?.application?.subscribed_fields),
    hasMessages:Array.isArray(item?.subscribed_fields)&&item.subscribed_fields.includes('messages')
  })),paging:shape(paging),next:shape(paging?.next),
  validNextCursor:subscriptionPageCursor(paging,endpoint)!==null};
}
async function getInstagramSubscription(c,credential,fetchImpl=globalThis.fetch,{requireComplete=false,signal,onDiagnostic}={}) {
  if (c.accountId!==CONFIRMED_INSTAGRAM_ACCOUNT_ID || credential?.accountId!==CONFIRMED_INSTAGRAM_ACCOUNT_ID ||
      credential?.appId!==c.appId || credential?.scope!==scope(c)) throw new Error('META_ACCOUNT_MISMATCH');
  const token=decryptToken(credential.token,c);
  const proof=crypto.createHmac('sha256',c.secret).update(token).digest('hex');
  const endpoint=new URL(GRAPH+'/'+CONFIRMED_INSTAGRAM_ACCOUNT_ID+'/subscribed_apps');
  const timeout=AbortSignal.timeout(12000);
  const options={method:'GET',redirect:'error',signal:signal?AbortSignal.any([signal,timeout]):timeout,
    headers:{Authorization:'Bearer '+token,Accept:'application/json'}};
  const unknown={status:'unknown',accountId:c.accountId,appPresent:null,fields:null,messagesSubscribed:null};
  const cursors=new Set();
  let after=null, unidentified=false, match=null, canonicalFields=null, conflict=false;
  for (let page=0;page<5;page++) {
    // Rebuild every request against the fixed endpoint. Never forward Meta's paging URL or its other parameters.
    const url=new URL(endpoint);
    url.searchParams.set('appsecret_proof',proof);
    if(after!==null) url.searchParams.set('after',after);
    let response;
    try {response=await fetchImpl(url.toString(),options);} catch(error) {throw new Error(metaDiagnostic(error));}
    let data;
    try {data=parseExactMetaJson(await response.text());}
    catch(error) {throw new Error(options.signal.aborted || metaDiagnostic(error)==='META_TIMEOUT'?'META_TIMEOUT':'META_INVALID_RESPONSE');}
    if (!response.ok || data?.error) throw new Error(metaDiagnostic(data?.error));
    if (!data || !Array.isArray(data.data)) throw new Error('META_INVALID_RESPONSE');
    if(onDiagnostic) onDiagnostic(subscriptionShape(data,c,endpoint));
    for (const item of data.data) {
      // Unified Login returns app_id; older Graph responses may use id.
      // Conflicting or malformed identifiers must never authorize a subscription write.
      const legacyId=exactId(item?.id), appId=exactId(item?.app_id);
      const hasLegacy=Object.hasOwn(item??{},'id'), hasApp=Object.hasOwn(item??{},'app_id');
      const id=(hasLegacy && legacyId===null) || (hasApp && appId===null) ||
        (hasLegacy && hasApp && legacyId!==appId) ? null : appId??legacyId;
      if(id===null) {unidentified=true;continue;}
      if(id!==c.appId) continue;
      const allFields=item.subscribed_fields;
      const fields=Array.isArray(allFields) && allFields.every(field=>typeof field==='string' && /^[a-z0-9_]{1,64}$/.test(field))
        ? [...new Set(allFields)] : null;
      const current={status:'subscribed',accountId:c.accountId,appPresent:true,
        fields:fields?.slice(0,32)??null,messagesSubscribed:fields?.includes('messages')??null};
      if(!requireComplete) return current;
      const canonical=fields===null?null:JSON.stringify([...fields].sort());
      if(match && canonicalFields!==canonical) conflict=true;
      match=current;
      canonicalFields=canonical;
    }
    const paging=data.paging;
    if(paging!=null && (typeof paging!=='object' || Array.isArray(paging))) return unknown;
    if(paging?.next==null) {
      if(unidentified || conflict) return unknown;
      return match??{status:'not_subscribed',accountId:c.accountId,appPresent:false,fields:[],messagesSubscribed:false};
    }
    after=subscriptionPageCursor(paging,endpoint);
    if(after===null || cursors.has(after)) return unknown;
    cursors.add(after);
  }
  return unknown;
}
async function activateInstagramSubscription(c,credential,fetchImpl=globalThis.fetch,{signal,beforePost=()=>{}}={}) {
  const current=await getInstagramSubscription(c,credential,fetchImpl,{requireComplete:true,signal});
  if(current.messagesSubscribed===null || !Array.isArray(current.fields)) throw new Error('META_SUBSCRIPTION_UNKNOWN');
  if(current.fields.some(field=>field!=='messages')) throw new Error('META_SUBSCRIPTION_OTHER_FIELDS');
  if(current.messagesSubscribed===true) return current;
  const token=decryptToken(credential.token,c);
  const proof=crypto.createHmac('sha256',c.secret).update(token).digest('hex');
  const endpoint=new URL(GRAPH+'/'+CONFIRMED_INSTAGRAM_ACCOUNT_ID+'/subscribed_apps');
  endpoint.searchParams.set('appsecret_proof',proof);
  beforePost();
  let response;
  const timeout=AbortSignal.timeout(12000);
  try {
    response=await fetchImpl(endpoint.toString(),{method:'POST',redirect:'error',signal:signal?AbortSignal.any([signal,timeout]):timeout,
      headers:{Authorization:'Bearer '+token,Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({subscribed_fields:'messages'}).toString()});
  } catch {throw new Error('META_ACTIVATION_UNCONFIRMED');}
  let data;
  try {data=parseExactMetaJson(await response.text());}
  catch {throw new Error('META_ACTIVATION_UNCONFIRMED');}
  if(!response.ok || data?.error) {
    const code=metaDiagnostic(data?.error);
    throw new Error(code==='META_API_UNAVAILABLE'?'META_ACTIVATION_UNCONFIRMED':code);
  }
  if(data?.success!==true) throw new Error('META_ACTIVATION_UNCONFIRMED');
  // Never retry a write automatically; POST success is not proof of subscription.
  let verified;
  try {verified=await getInstagramSubscription(c,credential,fetchImpl,{requireComplete:true,signal});}
  catch {throw new Error('META_ACTIVATION_UNCONFIRMED');}
  if(verified.appPresent!==true || verified.messagesSubscribed!==true) throw new Error('META_ACTIVATION_UNCONFIRMED');
  if(verified.fields.some(field=>field!=='messages')) throw new Error('META_SUBSCRIPTION_UNEXPECTED_FIELDS');
  return verified;
}
async function graphJson(fetchImpl,url,token,{preserveIds=false}={}) {
  const res = await fetchImpl(url.toString(), {method:'GET', redirect:'error', signal:AbortSignal.timeout(12000),
    headers:token ? {Authorization:'Bearer '+token,Accept:'application/json'} : {Accept:'application/json'}});
  if (!res.ok) throw new Error('META_REQUEST_FAILED');
  const data = preserveIds ? parseExactMetaJson(await res.text()) : await res.json();
  if (!data || data.error) throw new Error('META_REQUEST_FAILED');
  return data;
}
async function verifyPermissions(c,token,fetchImpl) {
  const url = new URL(GRAPH+'/debug_token');
  url.searchParams.set('input_token',token);
  const {data} = await graphJson(fetchImpl,url,c.appId+'|'+c.secret,{preserveIds:true});
  if (data?.is_valid !== true || exactId(data.app_id) !== c.appId ||
      !Array.isArray(data.scopes) || !REQUIRED_PERMISSIONS.every(scope=>data.scopes.includes(scope)) ||
      data.scopes.some(scope=>!ALLOWED_PERMISSIONS.has(scope))) {
    throw new Error('META_PERMISSION_MISMATCH');
  }
  if (data.granular_scopes !== undefined && (!Array.isArray(data.granular_scopes) ||
      data.granular_scopes.some(grant=>!ALLOWED_PERMISSIONS.has(grant?.scope) ||
        (REQUIRED_PERMISSIONS.includes(grant.scope) && grant.target_ids !== undefined &&
          (!Array.isArray(grant.target_ids) || grant.target_ids.length !== 1 || exactId(grant.target_ids[0]) !== c.accountId))))) {
    throw new Error('META_PERMISSION_MISMATCH');
  }
  // Prefer the earlier expiry when Meta reports more than one limit; 0 means no stated expiry.
  const expiries = [data.expires_at,data.data_access_expires_at].filter(v=>Number.isSafeInteger(v)&&v>0).map(v=>v*1000);
  if (expiries.some(ms=>ms<=Date.now())) throw new Error('META_PERMISSION_MISMATCH');
  return expiries;
}
async function exchangeAndVerify(c,code,fetchImpl=globalThis.fetch) {
  const exchange = new URL(GRAPH+'/oauth/access_token');
  exchange.search = new URLSearchParams({client_id:c.appId,client_secret:c.secret,code,redirect_uri:REDIRECT}).toString();
  const data = await graphJson(fetchImpl,exchange);
  const token = data.access_token;
  if (typeof token !== 'string' || !token || /[\r\n]/.test(token)) throw new Error('META_TOKEN_INVALID');
  const expiries = await verifyPermissions(c,token,fetchImpl);
  const proof = crypto.createHmac('sha256',c.secret).update(token).digest('hex');
  const me = new URL(GRAPH+'/me');
  me.search = new URLSearchParams({fields:'client_business_id',appsecret_proof:proof}).toString();
  const business = await graphJson(fetchImpl,me,token);
  if (business.client_business_id !== c.businessId) throw new Error('META_ASSET_MISMATCH');
  const accounts = new URL(GRAPH+'/me/assigned_instagram_accounts');
  accounts.search = new URLSearchParams({fields:'id,username',limit:'100',appsecret_proof:proof}).toString();
  const assigned = await graphJson(fetchImpl,accounts,token);
  // Fail closed on missing account, additional assets or incomplete enumeration.
  if (!Array.isArray(assigned.data) || assigned.data.length !== 1 || assigned.paging?.next ||
      assigned.data[0]?.id !== c.accountId || assigned.data[0]?.username?.toLowerCase() !== c.username) {
    throw new Error('META_ASSET_MISMATCH');
  }
  const seconds = Number(data.expires_in);
  if (Number.isSafeInteger(seconds) && seconds>0) expiries.push(Date.now()+seconds*1000);
  return {scope:scope(c),appId:c.appId,configId:c.configId,businessId:c.businessId,accountId:c.accountId,
    username:c.username,token:encryptToken(token,c),savedAt:new Date(),
    expiresAt:expiries.length ? new Date(Math.min(...expiries)) : null};
}
function registerMetaOAuth(app,{env=process.env,production,collection,requireInventoryHost,requireAuth,requireAdmin,rateAllowed,fetchImpl=globalThis.fetch}) {
  const guards = [requireInventoryHost,requireAuth,requireAdmin];
  const headers = (req,res,next) => {
    res.set('Cache-Control','no-store'); res.set('Referrer-Policy','no-referrer'); next();
  };
  const enabled = req => production(req) && env.SOCIAL_OAUTH_ENABLED === 'true' && config(env);
  const cookieOptions = {httpOnly:true,secure:true,sameSite:'lax',path:CALLBACK};
  app.get('/api/admin/social/oauth/status',...guards,headers,async(req,res)=>{
    const canRemove=production(req);
    const c=enabled(req);
    if(!c) return res.json({enabled:false,authorized:false,canRemove,canActivate:false});
    try {
      const row=await collection('socialOAuthCredentials').findOne({_id:'instagram',scope:scope(c)},
        {projection:{_id:0,accountId:1,username:1,businessId:1,savedAt:1,expiresAt:1}});
      const authorized=Boolean(row?.savedAt && (!row.expiresAt || row.expiresAt>new Date()));
      return res.json({enabled:true,authorized,canRemove,canActivate:authorized && instagramDiscardConfigured(env) && env.SOCIAL_INBOX_ENABLED!=='true',connection:authorized?row:null});
    } catch {return res.status(503).json({error:'OAuth status unavailable'});}
  });
  const subscriptionHandler=activate=>async(req,res)=>{
    if(activate && req.body?.confirm!=='messages') return res.status(400).json({code:'META_ACTIVATION_CONFIRM_REQUIRED'});
    const activationConfigError=()=>env.SOCIAL_INBOX_ENABLED==='true'?'META_INBOX_MUST_BE_DISABLED':
      !instagramDiscardConfigured(env)?'META_WEBHOOK_NOT_CONFIGURED':null;
    const configError=activate?activationConfigError():null;
    if(configError) return res.status(409).json({code:configError});
    const c=enabled(req);
    if(!c) return res.status(503).json({code:'OAUTH_DISABLED_OR_NOT_CONFIGURED'});
    if(c.accountId!==CONFIRMED_INSTAGRAM_ACCOUNT_ID) return res.status(409).json({code:'META_ACCOUNT_MISMATCH'});
    if(!rateAllowed(req)) return res.status(429).json({code:'RATE_LIMITED'});
    try {
      const credentials=collection('socialOAuthCredentials');
      const readOrActivate=async(leaseExpiresAt)=>{
        const credential=await credentials.findOne({_id:'instagram',scope:scope(c)},
          {projection:{_id:0,scope:1,appId:1,accountId:1,token:1,savedAt:1,expiresAt:1}});
        if(!credential?.savedAt || credential.accountId!==CONFIRMED_INSTAGRAM_ACCOUNT_ID ||
            (credential.expiresAt && credential.expiresAt<=new Date())) throw new Error('INSTAGRAM_NOT_CONNECTED');
        if(!activate) {
          const pages=[];
          const result=await getInstagramSubscription(c,credential,fetchImpl,{requireComplete:true,onDiagnostic:page=>pages.push(page)});
          return result.status==='unknown' || result.messagesSubscribed===null
            ? {...result,diagnostic:{pages}} : result;
        }
        const signal=AbortSignal.timeout(40000);
        return activateInstagramSubscription(c,credential,fetchImpl,{signal,beforePost:()=>{
          const error=activationConfigError();
          if(error) throw new Error(error);
          if(signal.aborted || Date.now()+12000>=leaseExpiresAt) throw new Error('META_ACTIVATION_UNCONFIRMED');
        }});
      };
      const result=await (activate?withInstagramMutation(credentials,readOrActivate):readOrActivate());
      return res.json(result);
    } catch(error) {
      const conflict=['META_ACCOUNT_MISMATCH','META_SUBSCRIPTION_UNKNOWN','META_SUBSCRIPTION_OTHER_FIELDS',
        'META_WEBHOOK_NOT_CONFIGURED','META_INBOX_MUST_BE_DISABLED','META_ACTIVATION_BUSY','INSTAGRAM_NOT_CONNECTED'];
      const safeCodes=new Set([...conflict,'META_TOKEN_DECRYPT_FAILED','META_TOKEN_INVALID',
        'META_PERMISSION_DENIED','META_RATE_LIMITED','META_REQUEST_REJECTED','META_TIMEOUT','META_API_UNAVAILABLE','META_INVALID_RESPONSE',
        'META_SUBSCRIPTION_UNEXPECTED_FIELDS','META_ACTIVATION_UNCONFIRMED']);
      const code=safeCodes.has(error?.message)?error.message:'META_API_UNAVAILABLE';
      return res.status(conflict.includes(code)?409:502).json({code});
    }
  };
  app.get('/api/admin/social/oauth/subscription',...guards,headers,subscriptionHandler(false));
  app.post('/api/admin/social/oauth/subscription',...guards,headers,subscriptionHandler(true));
  app.post('/api/admin/social/oauth/start',...guards,headers,async(req,res)=>{
    const c=enabled(req);
    if(!c) return res.status(503).json({error:'OAuth disabled or not configured'});
    if(!rateAllowed(req)) return res.status(429).json({error:'OAuth rate limit reached'});
    try {
      const state=nonce(), browser=nonce(), now=Date.now();
      const expiry=Math.min(now+TTL, Number.isFinite(req.user.exp)?req.user.exp*1000:now+TTL);
      if(expiry<=now) return res.status(401).json({error:'Session expired'});
      // One atomic write orders concurrent starts and replaces the previous pending state.
      await collection('socialOAuthCredentials').updateOne({_id:'instagram'},{$set:{
        attempt:hash(state),pending:{browser:hash(browser),scope:scope(c),expiresAt:new Date(expiry)},
      }},{upsert:true});
      res.cookie(cookieName(state),browser,{...cookieOptions,maxAge:expiry-now});
      return res.json({url:loginUrl(c,state)});
    } catch {return res.status(503).json({error:'OAuth start unavailable'});}
  });
  app.get(CALLBACK,headers,async(req,res)=>{
    const c=enabled(req);
    if(!c) return res.sendStatus(404);
    const finish = result => res.redirect(303,'/social-manager?meta_oauth='+result);
    const state=req.query.state, browser=readCookie(req.headers.cookie,state);
    if(!browser) return finish('invalid');
    try {
      const credentials=collection('socialOAuthCredentials');
      const attempt=hash(state);
      const consumed=await credentials.findOneAndUpdate({_id:'instagram',attempt,
        'pending.browser':hash(browser),'pending.scope':scope(c),'pending.expiresAt':{$gt:new Date()},
      },{$unset:{pending:''}},{projection:{_id:1}});
      if(!consumed) return finish('invalid');
      res.clearCookie(cookieName(state),cookieOptions);
      if(req.query.error || typeof req.query.code!=='string' || !req.query.code || req.query.code.length>16000) return finish('cancelled');
      const verified=await exchangeAndVerify(c,req.query.code,fetchImpl);
      // Neither a newer start nor local removal may be undone by this callback.
      const result=await withInstagramMutation(credentials,()=>credentials.replaceOne({_id:'instagram',attempt},{_id:'instagram',...verified},{maxTimeMS:5000}));
      return finish(result.matchedCount===1?'saved':'invalid');
    } catch(error) {
      if (error?.message==='META_ASSET_MISMATCH') return finish('asset_mismatch');
      if (error?.message==='META_PERMISSION_MISMATCH') return finish('permission_mismatch');
      if (error?.message==='META_ACTIVATION_BUSY') return finish('busy');
      return finish('failed');
    }
  });
  app.delete('/api/admin/social/oauth/connection',...guards,headers,async(req,res)=>{
    if(!production(req)) return res.sendStatus(404);
    try {
      const credentials=collection('socialOAuthCredentials');
      await withInstagramMutation(credentials,()=>credentials.deleteOne({_id:'instagram'},{maxTimeMS:5000}));
      return res.json({removed:true});
    } catch(error) {
      if(error?.message==='META_ACTIVATION_BUSY') return res.status(409).json({code:'META_ACTIVATION_BUSY'});
      return res.status(503).json({error:'OAuth removal unavailable'});
    }
  });
}
module.exports={CALLBACK,REDIRECT,config,scope,loginUrl,readCookie,encryptToken,decryptToken,getInstagramSubscription,activateInstagramSubscription,exchangeAndVerify,instagramDiscardConfigured,registerMetaOAuth};
