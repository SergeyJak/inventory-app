'use strict';
const crypto = require('node:crypto');
const { instagramDiscardConfigured } = require('./social-meta-oauth');

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const PATH = '/api/webhooks/meta/:channel';
const CHANNELS = ['facebook', 'instagram'];
const PAGE_SIZE = 50;
function encodeInboxCursor(row, scope) {
  return Buffer.from(JSON.stringify([row.timestamp.toISOString(),row._id,scope])).toString('base64url');
}
function decodeInboxCursor(raw) {
  if (typeof raw !== 'string' || !/^[A-Za-z0-9_-]{1,240}$/.test(raw)) return null;
  try {
    const value = JSON.parse(Buffer.from(raw,'base64url').toString('utf8'));
    if (!Array.isArray(value) || value.length !== 3 || typeof value[0] !== 'string' ||
        typeof value[1] !== 'string' || !/^[0-9a-f]{64}$/.test(value[1]) ||
        typeof value[2] !== 'string' || !/^[0-9a-f]{64}$/.test(value[2])) return null;
    const timestamp = new Date(value[0]);
    if (timestamp.toISOString() !== value[0]) return null;
    return {timestamp,id:value[1],scope:value[2]};
  } catch { return null; }
}
const isId = value => typeof value === 'string' && /^[0-9]{1,40}$/.test(value);
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
function configFor(env, channel) {
  if (!CHANNELS.includes(channel)) return null;
  const prefix = channel === 'facebook' ? 'SOCIAL_FB_' : 'SOCIAL_IG_';
  const accountId = env[prefix + 'ACCOUNT_ID'];
  const secret = env[prefix + 'APP_SECRET'];
  const token = env[prefix + 'VERIFY_TOKEN'];
  if (!isId(accountId) || typeof secret !== 'string' || secret.length < 16 ||
      typeof token !== 'string' || token.length < 16) return null;
  return { accountId, secret, token };
}
function equalStrings(a, b) {
  return typeof a === 'string' && typeof b === 'string' &&
    crypto.timingSafeEqual(Buffer.from(digest(a), 'hex'), Buffer.from(digest(b), 'hex'));
}
function verifySignature(raw, signature, secret) {
  if (!Buffer.isBuffer(raw) || typeof signature !== 'string' || !/^sha256=[0-9a-f]{64}$/.test(signature)) return false;
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(signature.slice(7), 'hex'), Buffer.from(expected, 'hex'));
}
function normalizeEvents(payload, channel, accountId, now = Date.now()) {
  const expectedObject = channel === 'facebook' ? 'page' : 'instagram';
  if (!CHANNELS.includes(channel) || payload?.object !== expectedObject || !Array.isArray(payload.entry)) throw new Error('Invalid payload');
  const rows = [];
  for (const entry of payload.entry) {
    if (entry?.id !== accountId || !Array.isArray(entry.messaging)) continue;
    for (const event of entry.messaging) {
      const m = event?.message;
      if (!m || m.is_echo || m.is_deleted || m.is_unsupported ||
          event.recipient?.id !== accountId || !isId(event.sender?.id) || event.sender.id === accountId ||
          typeof m.mid !== 'string' || !m.mid || m.mid.length > 512 ||
          typeof m.text !== 'string' || !m.text.trim() || m.text.length > 10000 ||
          !Number.isSafeInteger(event.timestamp) || event.timestamp < now - RETENTION_MS ||
          event.timestamp > now + 60000) continue;
      const sender = event.sender.id;
      rows.push({
        _id: digest(JSON.stringify([channel, accountId, m.mid])),
        channel, accountId, sender,
        conversation: digest(JSON.stringify([channel, accountId, sender])),
        text: m.text, timestamp: new Date(event.timestamp),
        expiresAt: new Date(event.timestamp + RETENTION_MS),
      });
    }
  }
  return rows;
}
function createInboxStore(collectionProvider) {
  let collection, initialized;
  async function ready() {
    const current = collectionProvider();
    if (!current) throw new Error('Mongo unavailable');
    // Provider must return a stable collection object.
    if (current !== collection || !initialized) {
      collection = current;
      initialized = Promise.all([
        current.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        current.createIndex({ channel: 1, accountId: 1, timestamp: -1, _id: -1 }),
        current.createIndex({ channel: 1, accountId: 1, conversation: 1, timestamp: -1 }),
      ]).catch(error => { initialized = undefined; throw error; });
    }
    await initialized;
    return current;
  }
  return {
    async insert(rows) {
      if (!rows.length) return;
      const c = await ready();
      for (const row of rows) {
        try {
          await c.updateOne({ _id: row._id }, { $setOnInsert: row }, { upsert: true });
        } catch (error) {
          if (error?.code !== 11000) throw error;
          // Concurrent duplicate of the same stable _id is already stored.
          if (!await c.findOne({ _id: row._id }, { projection: { _id: 1 } })) throw error;
        }
      }
    },
    async list(accounts, now = new Date(), cursor = null) {
      const scope = digest(JSON.stringify(accounts.map(a => a.channel + ':' + a.accountId).sort()));
      if (cursor && cursor.scope !== scope) {
        throw Object.assign(new Error('Inbox account scope changed'),{code:'INBOX_SCOPE_CHANGED'});
      }
      if (!accounts.length) return {messages:[],nextCursor:null};
      const c = await ready();
      const filter = { $or: accounts, expiresAt: { $gt: now }, deleted: { $ne: true } };
      if (cursor) filter.$and = [{ $or: [
        { timestamp: { $lt: cursor.timestamp } },
        { timestamp: cursor.timestamp, _id: { $lt: cursor.id } }
      ] }];
      const rows = await c.find(filter, { projection: { _id: 1, channel: 1, conversation: 1, text: 1, timestamp: 1 } })
        .sort({ timestamp: -1, _id: -1 }).limit(PAGE_SIZE + 1).toArray();
      const messages = rows.slice(0,PAGE_SIZE);
      return {messages,nextCursor:rows.length > PAGE_SIZE ? encodeInboxCursor(messages.at(-1),scope) : null};
    },
    async removeConversation(accounts, conversation) {
      if (!accounts.length) return 0;
      const c = await ready();
      // Retain only the delivery hash, expiry and internal deletion marker.
      // A retry of an already processed webhook cannot resurrect erased text.
      const result = await c.updateMany({ $or: accounts, conversation, deleted: { $ne: true } },
        { $unset: { text: '', sender: '', conversation: '', timestamp: '', channel: '', accountId: '' }, $set: { deleted: true } });
      return result.modifiedCount;
    },
  };
}

function registerMetaInbox(app, { express, env = process.env, enabled, verificationEnabled = () => false, store, requireInventoryHost, requireAuth, requireAdmin }) {
  const configured = channel => configFor(env, channel);
  const available = req => enabled(req);
  const accounts = () => CHANNELS.flatMap(channel => {
    const config = configured(channel);
    return config ? [{ channel, accountId: config.accountId }] : [];
  });
  const noCache = (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); };
  const discardRequested = req => req.params.channel==='instagram' && env.SOCIAL_IG_WEBHOOK_DISCARD_ENABLED==='true';
  const deliveryEnabled = req => discardRequested(req)
    ? verificationEnabled(req) && instagramDiscardConfigured(env)
    : available(req);
  const requireWebhook = (req, res, next) => {
    if (!deliveryEnabled(req) || !configured(req.params.channel)) return res.sendStatus(404);
    next();
  };
  // Mount before the general JSON parser; the signature covers the original bytes.
  app.get(PATH, noCache, (req, res) => {
    const config = configured(req.params.channel);
    if ((!available(req) && !verificationEnabled(req)) || !config) return res.sendStatus(404);
    const challenge = req.query['hub.challenge'];
    if (req.query['hub.mode'] !== 'subscribe' || !equalStrings(req.query['hub.verify_token'], config.token) ||
        typeof challenge !== 'string' || !/^[0-9]{1,100}$/.test(challenge)) return res.sendStatus(403);
    return res.type('text/plain').send(challenge);
  });
  app.post(PATH, noCache, requireWebhook, express.raw({ type: 'application/json', limit: '128kb', inflate: false }), async (req, res) => {
    const config = configured(req.params.channel);
    if (!verifySignature(req.body, req.get('X-Hub-Signature-256'), config.secret)) return res.sendStatus(403);
    let rows;
    try {
      rows = normalizeEvents(JSON.parse(req.body.toString('utf8')), req.params.channel, config.accountId);
    } catch { return res.sendStatus(400); }
    // Acknowledge verified events in test mode without persisting any payload, even if inbox is also enabled by mistake.
    if (discardRequested(req)) return res.sendStatus(200);
    try {
      await store.insert(rows);
      return res.sendStatus(200);
    } catch { return res.sendStatus(503); }
  });
  const guards = [requireInventoryHost, requireAuth, requireAdmin, noCache];
  app.get('/api/admin/social/inbox', ...guards, async (req, res) => {
    if (!available(req)) return res.json({ enabled: false, messages: [], nextCursor: null });
    const raw = req.query.cursor;
    const cursor = raw === undefined ? null : decodeInboxCursor(raw);
    if (raw !== undefined && !cursor) return res.status(400).json({error:'Invalid inbox cursor'});
    try {
      const scopedAccounts = accounts();
      return res.json({ enabled: true, configuredChannels: scopedAccounts.map(a => a.channel),
        ...await store.list(scopedAccounts, new Date(), cursor) });
    } catch (error) {
      if (error?.code === 'INBOX_SCOPE_CHANGED') return res.status(409).json({code:'INBOX_SCOPE_CHANGED'});
      return res.status(503).json({ error: 'Inbox unavailable' });
    }
  });
  app.delete('/api/admin/social/inbox/:conversation', ...guards, async (req, res) => {
    if (!available(req)) return res.sendStatus(404);
    if (!/^[0-9a-f]{64}$/.test(req.params.conversation)) return res.sendStatus(400);
    try {
      return res.json({ deleted: await store.removeConversation(accounts(), req.params.conversation) });
    } catch { return res.sendStatus(503); }
  });
}
module.exports = { configFor, verifySignature, normalizeEvents, createInboxStore, registerMetaInbox, decodeInboxCursor };
