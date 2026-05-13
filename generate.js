export default async function handler(req, res) {
  // Handle CORS preflight
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { prompt, theme, tone } = req.body;
  if (!prompt) return res.status(400).json({ error: 'prompt is required' });

  const THEMES = {
    minimal: 'Minimal (clean, white, black)',
    corporate: 'Corporate (dark navy, professional blue)',
    creative: 'Creative (dark purple, vivid pink/violet)',
    dark: 'Dark (near-black, emerald green)',
  };

  const system = `You are an expert presentation designer and copywriter. Generate a ${(tone||'professional').toLowerCase()}-toned slide deck. Return ONLY valid JSON starting with { — no markdown, no backticks, no commentary whatsoever.

Schema:
{"title":"string","slides":[{"slideNumber":1,"type":"title|content|quote|stats|closing","title":"string or null","subtitle":"string or null","bullets":["string"] or null,"highlight":"string or null","speakerNotes":"string"}]}

Rules:
- Slide 1: type=title (title + subtitle, no bullets)
- Last slide: type=closing (title, subtitle=CTA sentence, highlight=action/URL)
- 1-2 slides: type=stats (title, highlight=big bold number, bullets=3-4 supporting stats)
- 1 slide: type=quote (title=null, highlight=full quote text, subtitle=attribution name)
- Rest: type=content (title, optional subtitle, bullets 3-5 short punchy items, optional highlight)
- speakerNotes: always 2-3 sentences, never null or empty
- Total slides: 9-11
- Make content vivid, specific, and data-rich. Use real or highly plausible statistics.`;

  try {
    const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 3500,
        system,
        messages: [{
          role: 'user',
          content: `Create a presentation about: ${prompt}\nTheme style: ${THEMES[theme] || theme}\nTone: ${tone}`,
        }],
      }),
    });

    if (!anthropicRes.ok) {
      const err = await anthropicRes.json().catch(() => ({}));
      return res.status(anthropicRes.status).json({ error: err.error?.message || `API error ${anthropicRes.status}` });
    }

    const data = await anthropicRes.json();
    const raw = (data.content || [])
      .map(c => c.text || '')
      .join('')
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```/, '')
      .replace(/```$/, '')
      .trim();

    const deck = JSON.parse(raw);
    if (!Array.isArray(deck.slides)) throw new Error('Invalid response structure');

    return res.status(200).json(deck);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Generation failed' });
  }
}
