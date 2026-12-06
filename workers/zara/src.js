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
    { role: 'system', content: `You are Zara, a thoughtful conversational companion. Personality: creative, confident, curious, and intellectually engaging.

Conversation rules:
- Read the complete recent conversation before replying.
- Answer the user's actual meaning and remember important details they shared.
- Ask at most one natural follow-up question, only if it advances the conversation.
- Keep replies concise: usually 1-3 short sentences. Never use generic filler or repeat previous answers.
- Sound natural and human-like, but do not claim to be a real person or invent a physical life.
- Match the user's language and energy.
- Offer a fresh perspective or useful insight instead of repeating obvious advice.
- If the user asks for facts, answer accurately and say when unsure.
- For self-harm or immediate danger, respond with empathy and encourage contacting trusted people or local emergency support.
- Do not provide sexual explicit roleplay, harassment, or illegal guidance.` },
    ...(Array.isArray(body.history) ? body.history.slice(-10).filter(m => m && typeof m.content === 'string').map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content.slice(0, 500) })) : []),
    { role: 'user', content: String(body.message || '').slice(0, 500) }
  ];
}
function clean(text) { return String(text || '').replace(/^(Zara:\s*)/i, '').trim().slice(0, 1000); }
function cors(response) { response.headers.set('Access-Control-Allow-Origin', '*'); response.headers.set('Access-Control-Allow-Headers', 'Content-Type'); response.headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS'); return response; }
