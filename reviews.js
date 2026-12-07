'use strict';
const { randomUUID } = require('node:crypto');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PAGE_SIZE = 12;
const publicFields = { _id: 0, id: 1, name: 1, text: 1, rating: 1, locale: 1, createdAt: 1, reply: 1 };

function readCursor(raw) {
  if (typeof raw !== 'string' || raw.length !== 61) return null;
  const [createdAt, id] = [raw.slice(0, 24), raw.slice(25)];
  const date = new Date(createdAt);
  return raw[24] === '~' && UUID.test(id) && Number.isFinite(date.getTime()) && date.toISOString() === createdAt
    ? { createdAt, id } : null;
}

function normalizeReview(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { name, text, rating, locale } = body;
  if (typeof name !== 'string' || typeof text !== 'string' || !Number.isInteger(rating) || rating < 1 || rating > 5 || !['ru','en','lv'].includes(locale)) return null;
  const n = name.trim(), t = text.trim();
  if (n.length < 2 || n.length > 60 || t.length < 10 || t.length > 1500) return null;
  if (/[\u0000-\u001f\u007f]/.test(n) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(t)) return null;
  return { name: n, text: t, rating, locale };
}

function registerReviews(app, { collection, requireInventoryHost, requireAuth, requireAdmin, rateAllowed }) {
  const admin = [requireInventoryHost, requireAuth, requireAdmin];
  const route = fn => async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const col = collection();
      if (!col) return res.status(503).json({ error: 'Reviews temporarily unavailable' });
      await fn(req, res, col);
    } catch (err) {
      console.error('Reviews operation failed:', err.name);
      res.status(500).json({ error: 'Reviews operation failed' });
    }
  };
  app.get('/api/public/reviews', route(async (req, res, col) => {
    const cursor = req.query.cursor === undefined ? null : readCursor(req.query.cursor);
    if (req.query.cursor !== undefined && !cursor) return res.status(400).json({ error: 'Invalid cursor' });
    const published = { status: 'published' };
    const filter = cursor ? { ...published, $or: [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, id: { $lt: cursor.id } }
    ] } : published;
    const [rows, stats] = await Promise.all([
      col.find(filter, { projection: publicFields }).sort({ createdAt: -1, id: -1 }).limit(PAGE_SIZE + 1).toArray(),
      col.aggregate([{ $match: published }, { $group: { _id: null, count: { $sum: 1 }, average: { $avg: '$rating' } } }]).toArray()
    ]);
    const reviews = rows.slice(0, PAGE_SIZE);
    const last = reviews[reviews.length - 1];
    const nextCursor = rows.length > PAGE_SIZE ? last.createdAt + '~' + last.id : null;
    res.json({ reviews: reviews.map(({ id, ...review }) => review), count: stats[0]?.count || 0, average: stats[0]?.average || 0, nextCursor });
  }));
  app.post('/api/public/reviews', route(async (req, res, col) => {
    if (!req.is('application/json')) return res.status(415).json({ error: 'JSON required' });
    if (!rateAllowed(req)) return res.status(429).json({ error: 'Try again later' });
    const data = normalizeReview(req.body);
    const key = req.body?.submissionId;
    if (!data || req.body.website || typeof key !== 'string' || !UUID.test(key)) return res.status(400).json({ error: 'Invalid review' });
    // The built-in unique _id index makes concurrent retries atomic without a migration.
    const _id = 'submission:' + key;
    try {
      await col.insertOne({ ...data, _id, id: randomUUID(), status: 'pending', version: 1, createdAt: new Date().toISOString(), reply: '' });
    } catch (error) {
      if (error.code !== 11000) throw error;
      const saved = await col.findOne({ _id }, { projection: { _id: 0, name: 1, text: 1, rating: 1, locale: 1 } });
      if (!saved || Object.keys(data).some(field => saved[field] !== data[field])) {
        return res.status(409).json({ error: 'Submission already used' });
      }
    }
    res.status(201).json({ status: 'pending' });
  }));
  app.get('/api/admin/reviews', ...admin, route(async (req, res, col) => {
    const status = req.query.status || 'pending';
    if (!['all','pending','published','hidden'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
    const page = Math.min(1000, Math.max(1, Number.parseInt(req.query.page, 10) || 1));
    const filter = status === 'all' ? {} : { status };
    const [reviews, count] = await Promise.all([
      col.find(filter, { projection: { _id: 0 } }).sort({ createdAt: -1, _id: -1 }).skip((page-1)*25).limit(25).toArray(),
      col.countDocuments(filter)
    ]);
    res.json({ reviews, count, page });
  }));
  app.post('/api/admin/reviews/:id', ...admin, route(async (req, res, col) => {
    const { action, reply, version } = req.body || {};
    const id = req.params.id;
    if (!UUID.test(id)) return res.status(400).json({ error: 'Invalid ID' });
    if (!Number.isSafeInteger(version) || version < 0) return res.status(400).json({ error: 'Invalid review version' });
    const filter = { id, version: version === 0 ? { $exists: false } : version };
    let matched;
    if (action === 'delete') {
      matched = (await col.deleteOne(filter)).deletedCount;
    } else {
      const fields = { updatedAt: new Date().toISOString() };
      if (action === 'publish') fields.status = 'published';
      else if (action === 'hide') fields.status = 'hidden';
      else if (action === 'reply' && typeof reply === 'string' && reply.length <= 1500) fields.reply = reply.trim();
      else return res.status(400).json({ error: 'Invalid action' });
      matched = (await col.updateOne(filter, { $set: fields, $inc: { version: 1 } })).matchedCount;
    }
    if (!matched) return res.status(409).json({ error: 'Review changed or was deleted' });
    res.json({ ok: true });
  }));
}
module.exports = { normalizeReview, registerReviews };
