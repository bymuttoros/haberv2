// netlify/functions/summary.js
exports.handler = async (event) => {
  // CORS preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders() };
  }

  try {
    const { prompt } = JSON.parse(event.body || '{}');
    if (!prompt) return resp(400, { error: 'prompt gerekli' });

    const { OPENAI_API_KEY } = process.env;

    // Anahtar yoksa yerel fallback çalışsın (demo amaçlı)
    if (!OPENAI_API_KEY) {
      const text = naiveSumm(prompt);
      return resp(200, { text });
    }

    // OpenAI Responses API (kısa, maliyeti düşük model)
    const r = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        input: `Aşağıdaki haberi 180-200 karakterde tek cümlede özetle; sonda 3-5 Türkçe hashtag ekle. URL yazma.\n\n${prompt}`,
        max_output_tokens: 120
      })
    });

    const j = await r.json();
    if (!r.ok) return resp(r.status, j);

    const text =
      j.output_text?.trim?.() ||
      j.choices?.[0]?.message?.content?.[0]?.text ||
      naiveSumm(prompt);

    return resp(200, { text });
  } catch (e) {
    return resp(500, { error: String(e?.message || e) });
  }
};

function resp(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', ...corsHeaders() },
    body: JSON.stringify(body)
  };
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  };
}

// Basit yerel özet + hashtag üretici (anahtar yoksa devreye girer)
function naiveSumm(p) {
  const clean = String(p).replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
  const base  = clean.slice(0, 185).trim();
  const tags  = pickTags(clean).join(' ');
  return `${base}${base.endsWith('.') ? '' : '.'} ${tags}`.slice(0, 240);
}
function pickTags(t) {
  const L = t.toLowerCase();
  const tags = [];
  if (/ekonomi|enflasyon|faiz|dolar|borsa|piyasa/.test(L)) tags.push('#ekonomi');
  if (/deprem|afet|yangın|sel/.test(L))                  tags.push('#sondakika');
  if (/seçim|tbmm|cumhurbaşkanı|bakan/.test(L))          tags.push('#siyaset');
  if (/teknoloji|yapay zeka|ai|bilim/.test(L))           tags.push('#teknoloji');
  if (/spor|maç|transfer|lig/.test(L))                   tags.push('#spor');
  if (!tags.length) tags.push('#gündem');
  if (tags.length < 3) tags.push('#haber');
  return tags.slice(0, 5);
}
