import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { cnToInt, findDate, parseChat } from '../lib/parse.js';
import { extractRules } from '../lib/rules.js';
import { buildQuote } from '../lib/checks.js';
import { extractWithAI } from '../lib/ai.js';
import { scoreCase } from '../lib/evaluate.js';

test('Chinese numbers', () => {
  assert.equal(cnToInt('十'), 10);
  assert.equal(cnToInt('二十'), 20);
  assert.equal(cnToInt('三十五'), 35);
  assert.equal(cnToInt('兩百'), 200);
  assert.equal(cnToInt('一百五十'), 150);
});

test('dates are worked out from the message day', () => {
  assert.equal(findDate('下星期三交貨', '2026-12-28'), '2027-01-06');
  assert.equal(findDate('星期五前要', '2026-12-30'), '2027-01-01');
  assert.equal(findDate('deliver 5/1', '2026-12-31'), '2027-01-05');
  assert.equal(findDate('by 12 Jan', '2027-01-04'), '2027-01-12');
  assert.equal(findDate('聽日', '2027-01-08'), '2027-01-09');
  assert.equal(findDate('sometime next week', '2026-12-30'), null);
});

test('chat lines and staff are told apart', () => {
  const chat = '[31/12/2026, 10:10] Amy (Sales): 早晨\n[31/12/2026, 10:12] 陳生: 要A3紙 8箱';
  assert.equal(parseChat(chat).length, 2);
  assert.equal(extractRules(chat).customer, '陳生');
});

test('a price question is not a quantity', () => {
  const r = extractRules('[07/01/2027, 13:00] Mandy: 想問下A4紙幾錢一箱');
  assert.equal(r.items[0].qty, null);
});

test('prices come from the price list, not the extractor', () => {
  const q = buildQuote({ customer: 'Jason', deliveryDate: '2027-01-12', sentDate: '2027-01-04', items: [{ sku: null, raw: 'a4', qty: 150 }] }, 'need 150 boxes of a4');
  assert.equal(q.lines[0].unitPrice, 168);
  assert.equal(q.lines[0].discount, 1260);
  assert.equal(q.total, 150 * 168 - 1260);
  assert.equal(q.status, 'ready');
});

test('stock, missing dates and invented products are flagged', () => {
  const q = buildQuote({ customer: '張太', deliveryDate: null, sentDate: '2026-12-30', items: [{ raw: '卡板', qty: 10 }, { raw: 'toner', qty: 1 }] }, '卡板要10個');
  assert.equal(q.status, 'review');
  assert.ok(q.flags.some(f => f.includes('Out of stock')));
  assert.ok(q.flags.some(f => f.includes('No delivery date')));
  assert.ok(q.flags.some(f => f.includes('not found in the chat')));
});

test('same day delivery needs a person', () => {
  const q = buildQuote({ customer: '梁生', deliveryDate: '2027-01-11', sentDate: '2027-01-11', items: [{ raw: '氣泡紙', qty: 10 }] }, '10卷氣泡紙');
  assert.ok(q.flags.some(f => f.includes('same day')));
});

test('rules pass every labelled chat', async () => {
  const cases = JSON.parse(await readFile(new URL('../data/cases.json', import.meta.url)));
  for (const c of cases) assert.ok(scoreCase(c.expect, extractRules(c.chat)).all, `case ${c.id}`);
});

const fakeGemini = payloads => {
  let call = 0;
  return async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: payloads[call++] }] } }] }) });
};

test('AI output is checked and retried once when it is not valid JSON', async () => {
  const good = JSON.stringify({ customer: '李生', delivery_date: '2027-01-08', items: [{ product_text: 'A4紙', quantity: 40 }] });
  const r = await extractWithAI('[29/12/2026, 11:00] 李生: A4紙 30箱', { apiKey: 'x', fetchImpl: fakeGemini(['not json', good]) });
  assert.equal(r.items[0].qty, 40);
  assert.equal(r.source, 'ai');
});

test('AI output with a bad date is rejected', async () => {
  const bad = JSON.stringify({ customer: 'A', delivery_date: 'next week', items: [] });
  await assert.rejects(extractWithAI('hi', { apiKey: 'x', fetchImpl: fakeGemini([bad, bad]) }));
});

test('public holidays are flagged', () => {
  const q = buildQuote({ customer: 'Kelvin Lau', deliveryDate: '2027-01-01', sentDate: '2026-12-28', items: [{ raw: 'tape', qty: 5 }] }, '5 rolls tape');
  assert.ok(q.flags.some(f => f.includes('public holiday')));
});
