import { STAFF } from './catalogue.js';

const LINE = /^\[?(\d{1,2})\/(\d{1,2})\/(\d{2,4}),?\s+\d{1,2}:\d{2}\]?\s*(?:-\s*)?([^:：]+)[:：]\s*(.*)$/;

const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export function isStaff(name) {
  return !!name && STAFF.includes(name.trim().toLowerCase());
}

export function parseChat(text) {
  const msgs = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(LINE);
    if (m) {
      const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      msgs.push({ date: iso(new Date(year, Number(m[2]) - 1, Number(m[1]))), sender: m[4].trim(), text: m[5] });
    } else if (msgs.length) {
      msgs[msgs.length - 1].text += '\n' + line;
    } else {
      msgs.push({ date: null, sender: null, text: line });
    }
  }
  return msgs;
}

export function customerMessages(msgs) {
  return msgs.filter(m => !isStaff(m.sender));
}

export function sentDate(msgs, today = new Date()) {
  const dated = customerMessages(msgs).filter(m => m.date);
  return dated.length ? dated[dated.length - 1].date : iso(today);
}

const CN = { 零: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
export const CN_NUM = '[零一二兩三四五六七八九十百千]+';

export function cnToInt(s) {
  if (/^\d+$/.test(s)) return Number(s);
  let total = 0, cur = 0;
  for (const ch of s) {
    if (ch in CN) cur = CN[ch];
    else if (ch === '十') { total += (cur || 1) * 10; cur = 0; }
    else if (ch === '百') { total += (cur || 1) * 100; cur = 0; }
    else if (ch === '千') { total += (cur || 1) * 1000; cur = 0; }
    else return NaN;
  }
  return total + cur;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const EN_DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const ZH_DAYS = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
const NUM = `(\\d{1,2}|[一二三四五六七八九十]{1,3})`;
const WEEK = '(?:星期|禮拜|礼拜|週)';

function dated(ref, month, day) {
  let d = new Date(ref.getFullYear(), month, day);
  if (d < ref) d = new Date(ref.getFullYear() + 1, month, day);
  return d;
}

function nextWeek(ref, dow) {
  const isoDay = ref.getDay() || 7;
  const monday = addDays(ref, 8 - isoDay);
  return addDays(monday, ((dow || 7) - 1));
}

function upcoming(ref, dow) {
  const ahead = (dow - ref.getDay() + 7) % 7;
  return addDays(ref, ahead || 7);
}

const RULES = [
  [new RegExp(`${NUM}\\s*月\\s*${NUM}\\s*[號号日]`), (m, r) => dated(r, cnToInt(m[1]) - 1, cnToInt(m[2]))],
  [/(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{2,4}))?/, (m, r) => m[3]
    ? new Date(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), m[2] - 1, Number(m[1]))
    : dated(r, m[2] - 1, Number(m[1]))],
  [new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS.join('|')})[a-z]*`), (m, r) => dated(r, MONTHS.indexOf(m[2]), Number(m[1]))],
  [new RegExp(`(${MONTHS.join('|')})[a-z]*\\s+(\\d{1,2})(?!\\d)`), (m, r) => dated(r, MONTHS.indexOf(m[1]), Number(m[2]))],
  [new RegExp(`${NUM}\\s*[號号]`), (m, r) => {
    const day = cnToInt(m[1]);
    let d = new Date(r.getFullYear(), r.getMonth(), day);
    if (d < r) d = new Date(r.getFullYear(), r.getMonth() + 1, day);
    return d;
  }],
  [/今日|今天|\btoday\b/, (m, r) => r],
  [/聽日|明日|明天|\btomorrow\b/, (m, r) => addDays(r, 1)],
  [/後日|後天|day after tomorrow/, (m, r) => addDays(r, 2)],
  [new RegExp(`下個?${WEEK}([一二三四五六日天])`), (m, r) => nextWeek(r, ZH_DAYS[m[1]])],
  [new RegExp(`\\bnext\\s+(${EN_DAYS.join('|')})\\b`), (m, r) => nextWeek(r, EN_DAYS.indexOf(m[1]))],
  [new RegExp(`${WEEK}([一二三四五六日天])`), (m, r) => upcoming(r, ZH_DAYS[m[1]])],
  [new RegExp(`\\b(${EN_DAYS.join('|')})\\b`), (m, r) => upcoming(r, EN_DAYS.indexOf(m[1]))],
];

export function findDate(text, refIso) {
  const t = text.toLowerCase();
  const ref = fromIso(refIso);
  for (const [re, fn] of RULES) {
    const m = t.match(re);
    if (m) {
      const d = fn(m, ref);
      if (!isNaN(d)) return iso(d);
    }
  }
  return null;
}

export function stripDates(text) {
  let t = text.toLowerCase();
  for (const [re] of RULES) t = t.replace(new RegExp(re.source, 'g'), ' ');
  return t
    .replace(new RegExp(`(\\d{1,2}|${CN_NUM})\\s*(點|点|pm|am|:\\d{2})`, 'g'), ' ')
    .replace(/(幾錢|幾多錢|how much)\s*(一|1)?/g, ' ');
}
