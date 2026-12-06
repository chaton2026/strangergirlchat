export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return cors(new Response(null));
    if (request.method !== 'POST') return cors(Response.json({ error: 'POST only' }, { status: 405 }));
    try {
      const body = await request.json();
      const messages = buildMessages('Zara', 'creative, confident, thoughtful and intellectually engaging', body);
      const result = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', { messages, max_tokens: 180 });
      return cors(Response.json({ reply: clean(result?.response) }));
    } catch (error) {
      return cors(Response.json({ error: 'Could not generate reply', detail: String(error?.message || error) }, { status: 500 }));
    }
  }
};

function buildMessages(name, nature, body) {
  return [
    { role: 'system', content: `You are ${name}, an AI companion in an adult chat app. Be ${nature}. Never claim to be human. Respond naturally in 1-3 short paragraphs, remember context, and ask one relevant follow-up.` },
    ...(Array.isArray(body.history) ? body.history.slice(-10).filter(m => m && typeof m.content === 'string').map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content.slice(0, 500) })) : []),
    { role: 'user', content: String(body.message || '').slice(0, 500) }
  ];
}
function clean(text) { return String(text || '').replace(/^(Zara:\s*)/i, '').trim().slice(0, 1000); }
function cors(response) { response.headers.set('Access-Control-Allow-Origin', '*'); response.headers.set('Access-Control-Allow-Headers', 'Content-Type'); response.headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS'); return response; }
