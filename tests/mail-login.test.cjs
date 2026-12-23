const assert = require('node:assert/strict');
const { test } = require('node:test');
const { once } = require('node:events');
const express = require('express');
const { simpleParser } = require('mailparser');
const { createMailService } = require('../mail-service');

test('HTML-only mail produces readable text', async () => {
  const mail = await simpleParser('Content-Type: text/html; charset=utf-8\r\n\r\n<p>Hello <b>A &amp; B</b></p>');
  assert.match(mail.text, /Hello A & B/);
});

test('mail login allows eight attempts per rolling ten minutes', async t => {
  const app = express();
  app.use(express.json());
  app.use(createMailService({
    express,
    dbProvider: () => ({ collection: () => ({ findOne: async () => null }) }),
    requireAuth: () => {},
    requireAdmin: () => {},
  }).router);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });

  async function attempt(status, retryAfter = null) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/mail/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'client@heysmart.lv', password: 'wrong' }),
    });
    await response.json();
    assert.equal(response.status, status);
    assert.equal(response.headers.get('Retry-After'), retryAfter);
  }

  await attempt(401);
  t.mock.timers.tick(60000);
  for (let i = 0; i < 7; i++) await attempt(401);
  await attempt(429, '540');
  t.mock.timers.tick(539999);
  await attempt(429, '1');
  t.mock.timers.tick(1);
  await attempt(401);
  await attempt(429, '60');
});
