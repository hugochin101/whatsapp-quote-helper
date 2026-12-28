import { findProduct } from './catalogue.js';
import { parseChat, customerMessages, sentDate, findDate, stripDates, cnToInt, CN_NUM } from './parse.js';

const SPLIT = /[，,。;；\n、！!？?]|同埋|同|和|及|\band\b|\+/;
const UNIT = /(箱|盒|卷|個|个|包|件|張|pcs?|boxes|box|rolls?|packs?|cartons?|units?|x\s*\d)/i;
const CORRECTION = /(改做|改為|改成|改返|change|instead|actually|make it)/i;
const UNKNOWN = /(?:有冇|有沒有|do you (?:have|sell))\s*([^？?，,。]{1,12})/i;
const QTY = new RegExp(`(\\d{1,5})|(${CN_NUM})`, 'g');

function findQty(seg) {
  for (const m of seg.matchAll(QTY)) {
    const n = m[1] ? Number(m[1]) : cnToInt(m[2]);
    if (Number.isInteger(n) && n > 0) return n;
  }
  return null;
}

export function extractRules(chat, today = new Date()) {
  const msgs = parseChat(chat);
  const mine = customerMessages(msgs);
  const sent = sentDate(msgs, today);
  const customer = mine.find(m => m.sender)?.sender ?? null;
  const items = [];
  let deliveryDate = null;

  for (const msg of mine) {
    const ref = msg.date || sent;
    deliveryDate = findDate(msg.text, ref) ?? deliveryDate;
    const unknown = msg.text.match(UNKNOWN);

    for (const seg of stripDates(msg.text).split(SPLIT)) {
      const hit = findProduct(seg);
      if (hit) {
        const rest = seg.slice(0, hit.index) + ' ' + seg.slice(hit.index + hit.alias.length);
        const qty = findQty(rest);
        const existing = items.find(i => i.sku === hit.product.sku);
        if (existing) { if (qty) existing.qty = qty; }
        else items.push({ sku: hit.product.sku, raw: hit.alias, qty });
        continue;
      }
      const qty = findQty(seg);
      if (!qty || !(UNIT.test(seg) || CORRECTION.test(seg))) continue;
      const last = items[items.length - 1];
      if (last && (last.qty == null || CORRECTION.test(seg))) last.qty = qty;
      else if (!last && unknown) items.push({ sku: null, raw: unknown[1].trim(), qty });
    }
  }

  return { customer, deliveryDate, sentDate: sent, items, source: 'rules' };
}
