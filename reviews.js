'use strict';
const { randomUUID } = require('node:crypto');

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
    const page = Math.min(1000, Math.max(1, Number.parseInt(req.query.page, 10) || 1));
    const filter = { status: 'published' };
    const [reviews, stats] = await Promise.all([
      col.find(filter, { projection: { _id: 0, name: 1, text: 1, rating: 1, locale: 1, createdAt: 1, reply: 1 } }).sort({ createdAt: -1, _id: -1 }).skip((page-1)*12).limit(12).toArray(),
      col.aggregate([{ $match: filter }, { $group: { _id: null, count: { $sum: 1 }, average: { $avg: '$rating' } } }]).toArray()
    ]);
    res.json({ reviews, count: stats[0]?.count || 0, average: stats[0]?.average || 0, page });
  }));
  app.post('/api/public/reviews', route(async (req, res, col) => {
    if (!req.is('application/json')) return res.status(415).json({ error: 'JSON required' });
    if (!rateAllowed(req)) return res.status(429).json({ error: 'Try again later' });
    const data = normalizeReview(req.body);
    if (!data || req.body.website) return res.status(400).json({ error: 'Invalid review' });
    await col.insertOne({ ...data, id: randomUUID(), status: 'pending', createdAt: new Date().toISOString(), reply: '' });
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
    const { action, reply } = req.body || {};
    const id = req.params.id;
    if (!/^[0-9a-f-]{36}$/.test(id)) return res.status(400).json({ error: 'Invalid ID' });
    let result;
    if (action === 'delete') {
      result = await col.deleteOne({ id });
      if (!result.deletedCount) return res.status(404).json({ error: 'Not found' });
    } else {
      const fields = { updatedAt: new Date().toISOString() };
      if (action === 'publish') fields.status = 'published';
      else if (action === 'hide') fields.status = 'hidden';
      else if (action === 'reply' && typeof reply === 'string' && reply.length <= 1500) fields.reply = reply.trim();
      else return res.status(400).json({ error: 'Invalid action' });
      result = await col.updateOne({ id }, { $set: fields });
      if (!result.matchedCount) return res.status(404).json({ error: 'Not found' });
    }
    res.json({ ok: true });
  }));
}
module.exports = { normalizeReview, registerReviews };
