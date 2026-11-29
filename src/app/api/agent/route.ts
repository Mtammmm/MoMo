import { NextResponse } from 'next/server';
import { AgentRequest, AgentResponse } from '@/server/agent/schemas';
import { buildSystemPrompt } from '@/server/agent/prompt';
import { makeExecutor, TOOLS } from '@/server/agent/tools';
import { LlmUnavailable, runToolLoop } from '@/server/llm';

export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * POST /api/agent: one agent turn (spec 8.1). The browser never talks to the LLM directly.
 * 200 → AgentResponse · 400 bad request · 422 model output invalid twice · 503 LLM unavailable (client falls back to scripted mode).
 */
export async function POST(request: Request) {
  if (process.env.DEMO_SCRIPTED === '1') return NextResponse.json({ error: 'scripted' }, { status: 503 });

  const parsed = AgentRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  const req = parsed.data;

  // Spec 8.3 rule 4: parse the output; retry once, then give up.
  for (let attempt = 0; attempt < 2; attempt++) {
    const { execute, actions, sources } = makeExecutor(req);
    try {
      const { text, model } = await runToolLoop({
        system: buildSystemPrompt(req),
        history: req.history,
        message: req.message,
        tools: TOOLS,
        execute,
      });
      // Models sometimes write UI placeholders like "[Thẻ mời bạn bè]": the app draws real cards instead.
      const reply = text.replace(/\[(?:Thẻ|Card)[^\]]*\]/gi, '').replace(/\n{3,}/g, '\n\n').trim();
      const out = AgentResponse.safeParse({ reply, actions, sources, model });
      if (out.success) return NextResponse.json(out.data);
      console.warn('[agent] invalid output, attempt', attempt + 1, out.error.issues[0]?.message);
    } catch (e) {
      if (e instanceof LlmUnavailable || attempt === 1) {
        console.warn('[agent] LLM unavailable:', (e as Error).message);
        return NextResponse.json({ error: 'llm_unavailable' }, { status: 503 });
      }
      console.error('[agent] error', e);
    }
  }
  return NextResponse.json({ error: 'invalid_output' }, { status: 422 });
}
