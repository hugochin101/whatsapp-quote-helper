import { findProduct, bySku, BULK_QTY, BULK_DISCOUNT, HOLIDAYS } from './catalogue.js';
import { fromIso, addDays } from './parse.js';

const money = n => '$' + n.toLocaleString('en-HK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const WEEKDAY_ZH = ['日', '一', '二', '三', '四', '五', '六'];
const norm = s => s.toLowerCase().replace(/\s+/g, '');

export function resolveItem(item) {
  if (item.sku) return bySku(item.sku);
  const hit = item.raw ? findProduct(item.raw) : null;
  return hit ? hit.product : null;
}

export function buildQuote(extraction, chat = '') {
  const flags = [];
  const chatText = norm(chat);

  if (!extraction.customer) flags.push('No customer name found: check who is asking');

  const lines = extraction.items.map(item => {
    const product = resolveItem(item);
    const notes = [];
    if (item.raw && chat && !chatText.includes(norm(item.raw))) notes.push('Product text not found in the chat');
    if (!product) {
      notes.push(`"${item.raw || 'Unknown item'}" is not in the price list`);
      return { raw: item.raw, qty: item.qty, product: null, total: 0, notes };
    }
    const qty = item.qty;
    if (!Number.isInteger(qty) || qty <= 0) notes.push('Quantity missing: ask the customer');
    else if (qty > 10000) notes.push('Quantity looks unusually large');
    if (product.stock === 0) notes.push('Out of stock');
    else if (qty > product.stock) notes.push(`Only ${product.stock} in stock`);
    const valid = Number.isInteger(qty) && qty > 0 ? qty : 0;
    const gross = valid * product.price;
    const discount = valid >= BULK_QTY ? Math.round(gross * BULK_DISCOUNT * 100) / 100 : 0;
    return { raw: item.raw, qty, product, unitPrice: product.price, discount, total: gross - discount, notes };
  });

  if (!lines.length) flags.push('No products found in the chat');
  lines.forEach(l => l.notes.forEach(n => flags.push(`${l.product?.zh || l.raw}: ${n}`)));

  const date = extraction.deliveryDate;
  if (!date) flags.push('No delivery date: ask the customer');
  else {
    const d = fromIso(date);
    const earliest = addDays(fromIso(extraction.sentDate), 1);
    if (d < earliest) flags.push('Delivery is same day or earlier: check with the warehouse');
    if (d.getDay() === 0) flags.push('Delivery falls on a Sunday');
    if (HOLIDAYS.includes(date)) flags.push('Delivery falls on a public holiday');
  }

  const total = lines.reduce((s, l) => s + l.total, 0);
  return { lines, flags, total, status: flags.length ? 'review' : 'ready', reply: draftReply(extraction, lines, total) };
}

function draftReply(extraction, lines, total) {
  const priced = lines.filter(l => l.product && l.qty > 0);
  if (!priced.length) return '';
  const name = extraction.customer ? extraction.customer.replace(/\s*\(.*\)$/, '') : '';
  const out = [`${name ? name + '，' : ''}你好！報價如下：`];
  for (const l of priced) {
    out.push(`• ${l.product.zh} ${l.qty}${l.product.unitZh} × ${money(l.unitPrice)} = ${money(l.qty * l.unitPrice)}`);
    if (l.discount) out.push(`  大量訂購折扣 −${money(l.discount)}`);
  }
  out.push(`合共：${money(total)}`);
  if (extraction.deliveryDate) {
    const d = fromIso(extraction.deliveryDate);
    out.push(`送貨日期：${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（星期${WEEKDAY_ZH[d.getDay()]}）`);
  }
  out.push('如確認請回覆，多謝！');
  return out.join('\n');
}
