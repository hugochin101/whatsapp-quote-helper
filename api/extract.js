import { extractWithAI } from '../lib/ai.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'AI not configured' });

  const chat = typeof req.body?.chat === 'string' ? req.body.chat : '';
  if (!chat.trim() || chat.length > 5000) return res.status(400).json({ error: 'Chat must be 1 to 5000 characters' });

  try {
    const result = await extractWithAI(chat, { apiKey, model: process.env.GEMINI_MODEL || undefined });
    res.status(200).json(result);
  } catch {
    res.status(502).json({ error: 'AI request failed' });
  }
}
