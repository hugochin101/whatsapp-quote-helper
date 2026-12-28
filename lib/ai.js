import { parseChat, sentDate, fromIso } from './parse.js';
import { CATALOGUE, STAFF } from './catalogue.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    customer: { type: 'STRING', nullable: true },
    delivery_date: { type: 'STRING', nullable: true },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { product_text: { type: 'STRING' }, quantity: { type: 'INTEGER', nullable: true } },
        required: ['product_text'],
      },
    },
  },
  required: ['items'],
};

export function buildPrompt(chat, today = new Date()) {
  const sent = sentDate(parseChat(chat), today);
  const day = DAYS[fromIso(sent).getDay()];
  return `You read WhatsApp order chats for a Hong Kong office supplies trader. Messages may mix Cantonese and English.

Last customer message date: ${sent} (${day}). Work out dates from this.
Our staff (never the customer): ${STAFF.join(', ')}.
Products we sell: ${CATALOGUE.map(p => `${p.zh} / ${p.name}`).join('; ')}.

Return JSON with:
- customer: the sender name of the person ordering, exactly as written in the chat, or null.
- delivery_date: YYYY-MM-DD, or null if no clear day is given ("next week", "asap", "no rush" are null).
  "下星期X" / "next X" means that weekday in the following calendar week (weeks start Monday).
  "星期X" / "this X" means the next time that weekday comes. A bare day number like "15號" is in the current month unless already past.
- items: one entry per product the customer wants. product_text is the product words copied exactly from the chat, quantity is a whole number or null.
  If the customer corrects a quantity later, use the latest one. A price question like "幾錢一箱" is not a quantity.
  Include products we do not sell too.
Never include prices.

Chat:
${chat}`;
}

function validate(data) {
  if (!data || !Array.isArray(data.items)) throw new Error('bad shape');
  const date = data.delivery_date;
  if (date != null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('bad date');
  const items = data.items.map(i => {
    if (typeof i.product_text !== 'string' || !i.product_text.trim()) throw new Error('bad item');
    const qty = i.quantity == null ? null : Number(i.quantity);
    if (qty != null && (!Number.isInteger(qty) || qty < 0)) throw new Error('bad quantity');
    return { sku: null, raw: i.product_text.trim(), qty };
  });
  return { customer: data.customer?.trim() || null, deliveryDate: date ?? null, items };
}

const MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
const BUSY = [404, 429, 500, 503];

export async function extractWithAI(chat, { apiKey, model, today = new Date(), fetchImpl = fetch } = {}) {
  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: buildPrompt(chat, today) }] }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: SCHEMA },
  });
  let lastError;
  for (const name of model ? [model, ...MODELS] : MODELS) {
    let res;
    try {
      res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${name}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body,
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      lastError = new Error(`${name} timed out`);
      continue;
    }
    if (!res.ok) {
      const detail = (await res.json().catch(() => null))?.error?.message;
      lastError = new Error(`${name} ${res.status}${detail ? `: ${detail}` : ''}`);
      if (BUSY.includes(res.status)) continue;
      throw lastError;
    }
    const json = await res.json();
    try {
      const out = validate(JSON.parse(json.candidates?.[0]?.content?.parts?.[0]?.text));
      return { ...out, sentDate: sentDate(parseChat(chat), today), source: 'ai', model: name };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}
