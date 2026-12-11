'use strict';
const crypto = require('node:crypto');

const CALLBACK = '/api/oauth/meta/instagram/callback';
const REDIRECT = 'https://inv-app.up.railway.app' + CALLBACK;
const COOKIE = '__Secure-heysmart-meta';
const TTL = 10 * 60 * 1000;
const GRAPH = 'https://graph.facebook.com/v27.0';
const isId = v => typeof v === 'string' && /^[0-9]{1,40}$/.test(v);
const isNonce = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const hash = v => crypto.createHash('sha256').update(v).digest('hex');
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
function readCookie(header) {
  const matches = String(header || '').split(';').map(v=>v.trim()).filter(v=>v.startsWith(COOKIE+'='));
  if (matches.length !== 1) return null;
  const value = matches[0].slice(COOKIE.length+1);
  return isNonce(value) ? value : null;
}
function encryptToken(token,c) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', c.key, iv);
  cipher.setAAD(Buffer.from(scope(c)));
  const encrypted = Buffer.concat([cipher.update(token,'utf8'),cipher.final()]);
  return {iv:iv.toString('hex'),tag:cipher.getAuthTag().toString('hex'),ciphertext:encrypted.toString('base64')};
}
async function graphJson(fetchImpl,url,token) {
  const res = await fetchImpl(url.toString(), {method:'GET', redirect:'error', signal:AbortSignal.timeout(12000),
    headers:token ? {Authorization:'Bearer '+token,Accept:'application/json'} : {Accept:'application/json'}});
  if (!res.ok) throw new Error('META_REQUEST_FAILED');
  const data = await res.json();
  if (!data || data.error) throw new Error('META_REQUEST_FAILED');
  return data;
}
async function exchangeAndVerify(c,code,fetchImpl=globalThis.fetch) {
  const exchange = new URL(GRAPH+'/oauth/access_token');
  exchange.search = new URLSearchParams({client_id:c.appId,client_secret:c.secret,code,redirect_uri:REDIRECT}).toString();
  const data = await graphJson(fetchImpl,exchange);
  const token = data.access_token;
  if (typeof token !== 'string' || !token || /[\r\n]/.test(token)) throw new Error('META_TOKEN_INVALID');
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
  const expiry = Number(data.expires_in);
  return {scope:scope(c),appId:c.appId,configId:c.configId,businessId:c.businessId,accountId:c.accountId,
    username:c.username,token:encryptToken(token,c),savedAt:new Date(),
    expiresAt:Number.isFinite(expiry)&&expiry>0 ? new Date(Date.now()+expiry*1000) : null};
}
function registerMetaOAuth(app,{env=process.env,production,collection,requireInventoryHost,requireAuth,requireAdmin,rateAllowed,fetchImpl=globalThis.fetch}) {
  const guards = [requireInventoryHost,requireAuth,requireAdmin];
  const headers = (req,res,next) => {
    res.set('Cache-Control','no-store'); res.set('Referrer-Policy','no-referrer'); next();
  };
  const enabled = req => production(req) && env.SOCIAL_OAUTH_ENABLED === 'true' && config(env);
  const cookieOptions = {httpOnly:true,secure:true,sameSite:'lax',path:CALLBACK};
  app.get('/api/admin/social/oauth/status',...guards,headers,async(req,res)=>{
    const c=enabled(req);
    if(!c) return res.json({enabled:false,authorized:false});
    try {
      const row=await collection('socialOAuthCredentials').findOne({_id:'instagram',scope:scope(c)},
        {projection:{_id:0,accountId:1,username:1,businessId:1,savedAt:1,expiresAt:1}});
      const authorized=Boolean(row?.savedAt && (!row.expiresAt || row.expiresAt>new Date()));
      return res.json({enabled:true,authorized,connection:authorized?row:null});
    } catch {return res.status(503).json({error:'OAuth status unavailable'});}
  });
  app.post('/api/admin/social/oauth/start',...guards,headers,async(req,res)=>{
    const c=enabled(req);
    if(!c) return res.status(503).json({error:'OAuth disabled or not configured'});
    if(!rateAllowed(req)) return res.status(429).json({error:'OAuth rate limit reached'});
    try {
      const state=nonce(), browser=nonce(), now=Date.now();
      const states=collection('socialOAuthStates');
      await states.createIndex({expiresAt:1},{expireAfterSeconds:0});
      const expiry=Math.min(now+TTL, Number.isFinite(req.user.exp)?req.user.exp*1000:now+TTL);
      if(expiry<=now) return res.status(401).json({error:'Session expired'});
      await states.insertOne({_id:hash(state),browser:hash(browser),scope:scope(c),expiresAt:new Date(expiry)});
      // Only the most recently initiated attempt may replace the credential.
      // Removal deletes this marker, so a callback already in flight cannot restore it.
      await collection('socialOAuthCredentials').updateOne({_id:'instagram'},
        {$set:{attempt:hash(state)}},{upsert:true});
      res.cookie(COOKIE,browser,{...cookieOptions,maxAge:expiry-now});
      return res.json({url:loginUrl(c,state)});
    } catch {return res.status(503).json({error:'OAuth start unavailable'});}
  });
  app.get(CALLBACK,headers,async(req,res)=>{
    const c=enabled(req);
    if(!c) return res.sendStatus(404);
    const finish = result => {
      res.clearCookie(COOKIE,cookieOptions);
      return res.redirect(303,'/social-manager?meta_oauth='+result);
    };
    const state=req.query.state, browser=readCookie(req.headers.cookie);
    if(!isNonce(state)||!browser) return finish('invalid');
    try {
      const consumed=await collection('socialOAuthStates').findOneAndDelete({_id:hash(state),browser:hash(browser),
        scope:scope(c),expiresAt:{$gt:new Date()}});
      if(!consumed) return finish('invalid');
      if(req.query.error || typeof req.query.code!=='string' || !req.query.code || req.query.code.length>16000) return finish('cancelled');
      const verified=await exchangeAndVerify(c,req.query.code,fetchImpl);
      const result=await collection('socialOAuthCredentials').replaceOne({_id:'instagram',attempt:hash(state)},
        {_id:'instagram',...verified});
      return finish(result.matchedCount===1?'saved':'invalid');
    } catch(error) {
      return finish(error?.message==='META_ASSET_MISMATCH'?'asset_mismatch':'failed');
    }
  });
  app.delete('/api/admin/social/oauth/connection',...guards,headers,async(req,res)=>{
    if(!production(req)) return res.sendStatus(404);
    try {
      await collection('socialOAuthStates').deleteMany({});
      await collection('socialOAuthCredentials').deleteOne({_id:'instagram'});
      return res.json({removed:true});
    } catch {return res.status(503).json({error:'OAuth removal unavailable'});}
  });
}
module.exports={CALLBACK,REDIRECT,config,scope,loginUrl,readCookie,encryptToken,exchangeAndVerify,registerMetaOAuth};
