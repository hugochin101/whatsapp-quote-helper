import { readFile } from 'node:fs/promises';
import { extractRules } from '../lib/rules.js';
import { extractWithAI } from '../lib/ai.js';
import { scoreCase, summarise } from '../lib/evaluate.js';

const useAI = process.argv.includes('--ai');
const set = process.argv.includes('--holdout') ? 'holdout' : 'cases';
const apiKey = process.env.GEMINI_API_KEY;
if (useAI && !apiKey) {
  console.error('Set GEMINI_API_KEY to run with --ai');
  process.exit(1);
}

const cases = JSON.parse(await readFile(new URL(`../data/${set}.json`, import.meta.url)));
const results = [];

for (const c of cases) {
  const got = useAI ? await extractWithAI(c.chat, { apiKey }) : extractRules(c.chat);
  const r = scoreCase(c.expect, got);
  results.push(r);
  const mark = r.all ? 'PASS' : 'FAIL';
  console.log(`${mark}  #${String(c.id).padStart(2)} ${c.title}${r.all ? '' : `  (customer ${r.customer}, date ${r.date}, items ${r.items})`}`);
}

const s = summarise(results);
console.log(`\n${useAI ? 'AI' : 'Rules'} on ${set}: ${s.all}% of ${s.cases} chats fully correct | customer ${s.customer}% | date ${s.date}% | items ${s.items}%`);
