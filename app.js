import { CATALOGUE } from './lib/catalogue.js';
import { extractRules } from './lib/rules.js';
import { buildQuote, resolveItem } from './lib/checks.js';
import { scoreCase, summarise } from './lib/evaluate.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + n.toLocaleString('en-HK', { maximumFractionDigits: 2 });

let extraction = null;
let aiError = null;
let sets = { cases: [], holdout: [] };

async function loadSets() {
  const [cases, holdout] = await Promise.all(['cases', 'holdout'].map(n => fetch(`data/${n}.json`).then(r => r.json())));
  sets = { cases, holdout };
  $('sample').innerHTML += cases.map(c => `<option value="${c.id}">${esc(c.title)}</option>`).join('');
}

async function aiExtract(chat) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch('api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat }),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      aiError = res.status === 503 ? 'off' : 'busy';
      return null;
    }
    return await res.json();
  } catch {
    aiError = 'busy';
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function run() {
  const chat = $('chat').value.trim();
  if (!chat) return $('chat').focus();
  $('run').disabled = true;
  $('run').textContent = 'Reading chat…';
  const ai = await aiExtract(chat);
  extraction = ai ?? extractRules(chat);
  $('run').disabled = false;
  $('run').textContent = 'Read chat and build quote';

  const mode = $('mode');
  mode.hidden = false;
  mode.className = ai ? 'mode' : 'mode off';
  mode.textContent = ai
    ? 'Read by the AI reader, then checked against the price list.'
    : `AI reader ${aiError === 'off' ? 'not connected here' : 'busy right now'}, so the built in rules read this chat. Everything is still checked against the price list.`;
  renderFields();
  renderQuote();
}

function productOptions(selected) {
  return CATALOGUE.map(p => `<option value="${p.sku}" ${p.sku === selected ? 'selected' : ''}>${esc(p.zh)} · ${esc(p.name)}</option>`).join('')
    + `<option value="" ${selected ? '' : 'selected'}>Not in price list</option>`;
}

function renderFields() {
  $('fields').hidden = false;
  $('customer').value = extraction.customer ?? '';
  $('date').value = extraction.deliveryDate ?? '';
  $('items').innerHTML = extraction.items.map((item, i) => {
    const sku = resolveItem(item)?.sku ?? '';
    const said = item.raw ? `<small class="hint">Chat said: ${esc(item.raw)}</small>` : '';
    return `<tr data-i="${i}">
      <td><select class="sku" aria-label="Product">${productOptions(sku)}</select>${said}</td>
      <td><input class="qty" type="number" min="1" inputmode="numeric" aria-label="Quantity" value="${item.qty ?? ''}"></td>
      <td><button class="del" aria-label="Remove product">×</button></td>
    </tr>`;
  }).join('');
}

function renderQuote() {
  const q = buildQuote(extraction, $('chat').value);
  $('quote').hidden = false;
  const status = $('status');
  status.className = `pill ${q.status}`;
  status.textContent = q.status === 'ready' ? 'Ready to approve' : `Needs a person · ${q.flags.length}`;
  $('flags').innerHTML = q.flags.map(f => `<li>${esc(f)}</li>`).join('');
  $('lines').innerHTML = q.lines.map(l => `<tr>
    <td>${esc(l.product ? `${l.product.zh} ${l.product.name}` : l.raw || 'Unknown item')}${l.discount ? `<small>5% bulk discount −${money(l.discount)}</small>` : ''}</td>
    <td>${l.qty ?? '?'}</td>
    <td>${l.product ? money(l.unitPrice) : '—'}</td>
    <td>${money(l.total)}</td>
  </tr>`).join('');
  $('total').textContent = money(q.total);
  $('reply').value = q.reply;
  $('confirm-wrap').hidden = q.status === 'ready';
  $('confirm').checked = false;
  $('approve').disabled = !q.reply || q.status !== 'ready';
  $('done').textContent = '';
}

function readFields() {
  extraction.customer = $('customer').value.trim() || null;
  extraction.deliveryDate = $('date').value || null;
  extraction.items = [...$('items').querySelectorAll('tr')].map(tr => {
    const sku = tr.querySelector('.sku').value || null;
    const old = extraction.items[Number(tr.dataset.i)] ?? {};
    const qty = parseInt(tr.querySelector('.qty').value, 10);
    return { sku, raw: sku ? null : old.raw, qty: Number.isInteger(qty) ? qty : null };
  });
  renderQuote();
}

async function approve() {
  try { await navigator.clipboard.writeText($('reply').value); } catch {}
  const t = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  $('done').textContent = `Approved at ${t} and copied. Paste it into WhatsApp.`;
}

async function evaluate(useAI) {
  const note = $('eval-note');
  const rows = [];
  const scores = {};
  for (const [name, list] of Object.entries(sets)) {
    const results = [];
    for (const c of list) {
      note.textContent = `Reading chat ${c.id}…`;
      let got = useAI ? null : extractRules(c.chat);
      for (let attempt = 0; useAI && !got && attempt < 3; attempt++) {
        if (attempt) await new Promise(r => setTimeout(r, 20000));
        got = await aiExtract(c.chat);
      }
      if (useAI) await new Promise(r => setTimeout(r, 4000));
      if (!got) {
        note.textContent = aiError === 'off'
          ? 'The AI reader is not connected on this copy.'
          : 'The AI reader is busy right now. Please try again in a minute.';
        return;
      }
      const r = scoreCase(c.expect, got);
      results.push(r);
      rows.push({ c, r, name });
    }
    scores[name] = summarise(results);
  }
  note.textContent = '';
  const label = { cases: 'Labelled set', holdout: 'Unseen set' };
  const who = useAI ? 'AI reader' : 'Built in rules';
  $('scores').innerHTML = Object.entries(scores).map(([n, s]) => `<div class="score ${useAI ? 'ai' : ''}">
    <b>${s.all}%</b>${who}, ${label[n].toLowerCase()} (${s.cases} chats)<br>
    <span class="hint">Customer ${s.customer}% · Date ${s.date}% · Products ${s.items}%</span></div>`).join('');
  const mark = ok => ok ? '<span class="yes">Right</span>' : '<span class="no">Wrong</span>';
  $('results').innerHTML = rows.map(({ c, r, name }) => `<tr>
    <td data-l="Chat">${esc(c.title)}</td><td data-l="Set">${label[name]}</td>
    <td data-l="Customer">${mark(r.customer)}</td><td data-l="Date">${mark(r.date)}</td><td data-l="Products">${mark(r.items)}</td></tr>`).join('');
}

function showView(name) {
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.view === name));
  $('view-quote').hidden = name !== 'quote';
  $('view-accuracy').hidden = name !== 'accuracy';
}

$('catalogue').innerHTML = CATALOGUE.map(p => `<tr><td>${esc(p.zh)} · ${esc(p.name)}</td><td>${esc(p.unit)}</td><td>${money(p.price)}</td><td>${p.stock}</td></tr>`).join('');
$('run').addEventListener('click', run);
$('sample').addEventListener('change', e => {
  const c = sets.cases.find(x => String(x.id) === e.target.value);
  if (c) { $('chat').value = c.chat; run(); }
});
$('fields').addEventListener('input', e => { if (extraction && e.target.matches('input')) readFields(); });
$('fields').addEventListener('change', e => { if (extraction && e.target.matches('select')) readFields(); });
$('items').addEventListener('click', e => {
  if (!e.target.matches('.del')) return;
  e.target.closest('tr').remove();
  readFields();
  renderFields();
});
$('add').addEventListener('click', () => {
  extraction.items.push({ sku: CATALOGUE[0].sku, raw: null, qty: 1 });
  renderFields();
  renderQuote();
});
$('confirm').addEventListener('change', e => { $('approve').disabled = !e.target.checked || !$('reply').value; });
$('approve').addEventListener('click', approve);
$('eval-rules').addEventListener('click', () => evaluate(false));
$('eval-ai').addEventListener('click', () => evaluate(true));
document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => showView(b.dataset.view)));

loadSets();
