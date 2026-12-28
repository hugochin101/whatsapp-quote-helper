import { resolveItem } from './checks.js';

const key = items => items
  .map(([sku, qty]) => `${sku ?? 'UNKNOWN'}:${qty}`)
  .sort()
  .join('|');

export function scoreCase(expect, got) {
  const gotItems = got.items.map(i => [resolveItem(i)?.sku ?? null, i.qty]);
  const result = {
    customer: got.customer === expect.customer,
    date: got.deliveryDate === expect.deliveryDate,
    items: key(gotItems) === key(expect.items),
  };
  result.all = result.customer && result.date && result.items;
  return result;
}

export function summarise(results) {
  const pct = f => Math.round(100 * results.filter(r => r[f]).length / results.length);
  return { cases: results.length, all: pct('all'), customer: pct('customer'), date: pct('date'), items: pct('items') };
}
