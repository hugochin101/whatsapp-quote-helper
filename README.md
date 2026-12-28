# WhatsApp Quote Helper

Many Hong Kong trading companies still take orders on WhatsApp, and staff copy each request into a quote by hand. This tool reads an order chat in Cantonese or English, pulls out what the customer wants, and builds a checked quote. A person approves every quote before it is sent.

## How it works

1. **Read the chat.** An AI reader (Gemini, falling back to a lighter model when the main one is busy) pulls out the customer, the delivery date and each product with its quantity. If no AI key is set, built in rules do the same job, so the demo always works.
2. **Check it with code.** The AI never sets a price. Code matches each product to the price list, works out the total, applies the bulk discount and checks stock. It flags anything a person should look at:
   - products not in the price list, or not actually mentioned in the chat
   - missing quantities or dates
   - more than we have in stock
   - same day, Sunday or public holiday deliveries
3. **A person approves.** Staff can fix any field. A flagged quote cannot be approved until someone ticks that they have checked it. The reply is drafted in Cantonese from the checked numbers.

## Accuracy

`data/cases.json` holds 20 chats with hand checked answers (customer, date, every product and quantity). `data/holdout.json` holds 8 more chats written after the rules were finished, to test them on wording they had not seen.

| Reader | Labelled set (20) | Unseen set (8) |
|---|---|---|
| Built in rules | 100% | 75% |
| Gemini (AI reader) | 95% | 100% |

The rules miss a cancelled item and quantities written as words ("two toner cartridges"). The AI reader gets both right. Its only misses are customer names where it leaves out the company in brackets, for example 劉生 instead of 劉生 (新興五金). The code checks stay in front of it either way.

## Run it

```bash
npm test                 # 11 tests
npm run eval             # rules on the labelled set
npm run eval:holdout     # rules on the unseen set
GEMINI_API_KEY=... npm run eval:ai
npx vercel dev           # app at http://localhost:3000
```

## Deploy

Import the repo into Vercel and add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`) as environment variables. The key stays on the server in `api/extract.js`.

## Files

| Path | What it does |
|---|---|
| `lib/parse.js` | Reads WhatsApp lines, Chinese numbers and dates such as 下星期三, 聽日, 15號, 5/1, 12 Jan |
| `lib/rules.js` | Rule based reader |
| `lib/ai.js` | Gemini reader with a fixed JSON schema, validation and a backup model |
| `lib/checks.js` | Prices, discounts, stock and date checks, and the Cantonese reply |
| `lib/evaluate.js` | Scores a reader against the labelled answers |
| `api/extract.js` | Server endpoint that keeps the API key private |

The price list and chats are made up.
