import 'server-only';
import { GoogleGenAI, FunctionCallingConfigMode, type Content } from '@google/genai';

// Provider adapter (spec 8.5). Agent code only sees runToolLoop() and webSearch(); providers live here.
// Keys are read on the server only (OPENROUTER_API_KEY, GEMINI_API_KEY) and never sent to the browser.
// TODO(open): confirm which model the contest allows.
// Free models only by default (the account has no credits). Order: OpenRouter free models → Gemini direct.
// Measured 2026-12-02 with a Vietnamese tool call: nemotron-3.5-super-vl 0.8 s, nemotron-3-ultra 1.9 s,
// nemotron-3.5-lightning dropped (invented places); gemma-4 was rate-limited upstream. Free models share a cap of
// 50 requests/day while the account has under $10 of credits. Set OPENROUTER_MODELS (comma list) to change.
export const GEMINI_MODELS = [
  process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
  process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash',
];
const OPENROUTER_MODELS = (process.env.OPENROUTER_MODELS ||
  'nvidia/nemotron-3.5-super-vl:free,nvidia/nemotron-3-ultra-550b-a55b:free,google/gemma-4-31b-it:free')
  .split(',').map((m) => m.trim()).filter(Boolean);
/** The web plugin is billed per search even on free models, so it is off unless OPENROUTER_WEB=1. */
const OPENROUTER_WEB = process.env.OPENROUTER_WEB === '1';

type Provider = { kind: 'openrouter' | 'gemini'; model: string };
function providers(): Provider[] {
  const out: Provider[] = [];
  if (process.env.OPENROUTER_API_KEY) out.push(...OPENROUTER_MODELS.map((model) => ({ kind: 'openrouter' as const, model })));
  if (process.env.GEMINI_API_KEY) out.push(...GEMINI_MODELS.map((model) => ({ kind: 'gemini' as const, model })));
  return out;
}
const CALL_TIMEOUT_MS = 12_000;
const TURN_BUDGET_MS = 30_000; // room for one web search
const SEARCH_TIMEOUT_MS = 20_000;
const COOLDOWN_MS = 30_000;

export class LlmUnavailable extends Error {}

let client: GoogleGenAI | undefined;
function gemini(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new LlmUnavailable('GEMINI_API_KEY is not set (see .env.example)');
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

/** Models that just hit quota (429) or failed are skipped for a minute, so the next turn is not slowed down. */
const coolingUntil = new Map<string, number>();

export interface LlmTool {
  name: string;
  description: string;
  /** JSON Schema for the arguments. */
  parameters: Record<string, unknown>;
}

export interface ToolLoopInput {
  system: string;
  history: { role: 'user' | 'agent'; text: string }[];
  message: string;
  tools: LlmTool[];
  /** Runs one tool call and returns what the model should see. */
  execute: (name: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  maxRounds?: number;
}

function isUnavailable(e: unknown): boolean {
  const status = (e as { status?: number }).status;
  const msg = (e as Error)?.message ?? '';
  return (e as Error)?.name === 'AbortError' || (e as Error)?.name === 'TimeoutError' || /aborted|timed? ?out/i.test(msg)
    || status === 401 || status === 402 || status === 403 || status === 404 || status === 429 || (status ?? 0) >= 500;
}

/** Model ↔ tools loop: call the model, run the tool calls it asks for, feed results back, until it answers in text. */
export async function runToolLoop(input: ToolLoopInput): Promise<{ text: string; model: string }> {
  const deadline = Date.now() + TURN_BUDGET_MS;
  let lastError: unknown = new Error('no model configured (set OPENROUTER_API_KEY or GEMINI_API_KEY)');
  for (const p of providers()) {
    const id = `${p.kind}:${p.model}`;
    if ((coolingUntil.get(id) ?? 0) > Date.now()) continue;
    if (Date.now() > deadline - 3_000) break;
    try {
      return p.kind === 'openrouter' ? await loopWithOpenRouter(p.model, input, deadline) : await loopWith(p.model, input, deadline);
    } catch (e) {
      if (!isUnavailable(e)) throw e;
      lastError = e;
      // Quota/credit/server errors: skip this model for 30 s. Timeouts: only 10 s, they are often one-off.
      const status = (e as { status?: number }).status;
      coolingUntil.set(id, Date.now() + (status ? COOLDOWN_MS : 10_000));
      console.warn(`[llm] ${id} unavailable:`, ((e as Error).message ?? '').slice(0, 140));
    }
  }
  throw new LlmUnavailable(`No model answered: ${((lastError as Error).message ?? '').slice(0, 160)}`);
}

// ---------- OpenRouter (OpenAI-compatible chat completions) ----------

type OrMessage = { role: 'system' | 'user' | 'assistant' | 'tool'; content: string | null; tool_calls?: OrToolCall[]; tool_call_id?: string; [k: string]: unknown };
type OrToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };

async function openRouter(body: Record<string, unknown>, timeoutMs: number) {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json', 'X-Title': 'Len Keo prototype' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(Math.max(2_000, timeoutMs)),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: { code?: number; message?: string }; choices?: { message: OrMessage; finish_reason?: string }[]; usage?: { cost?: number } };
  const status = !res.ok ? res.status : data.error ? Number(data.error.code) || 502 : 0;
  if (status) throw Object.assign(new Error(`OpenRouter ${status}: ${(data.error?.message ?? '').slice(0, 160)}`), { status });
  return data;
}

async function loopWithOpenRouter(model: string, { system, history, message, tools, execute, maxRounds = 5 }: ToolLoopInput, deadline: number) {
  const messages: OrMessage[] = [
    { role: 'system', content: system },
    ...history.map((h): OrMessage => ({ role: h.role === 'user' ? 'user' : 'assistant', content: h.text })),
    { role: 'user', content: message },
  ];
  const orTools = tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));
  const call = (allowTools: boolean) =>
    openRouter({
      model,
      messages,
      tools: orTools,
      tool_choice: allowTools ? 'auto' : 'none',
      temperature: 0.4,
      max_tokens: 1200,
      reasoning: { enabled: false }, // fast replies; the app does the reasoning-heavy parts in code
    }, Math.min(CALL_TIMEOUT_MS, deadline - Date.now()));

  for (let round = 0; round < maxRounds; round++) {
    const t0 = Date.now();
    const res = await call(round < maxRounds - 1);
    const msg = res.choices?.[0]?.message;
    const calls = msg?.tool_calls ?? [];
    console.info(`[llm] ${model} round ${round} ${Date.now() - t0}ms calls=${calls.map((c) => c.function.name).join(',') || '-'} cost=${res.usage?.cost ?? '?'}`);
    const text = (msg?.content ?? '').trim();
    if (!calls.length) {
      if (text) return { text, model };
      break;
    }
    messages.push({ ...msg!, role: 'assistant', content: msg?.content ?? null });
    for (const c of calls) {
      let args: Record<string, unknown> = {};
      try { args = JSON.parse(c.function.arguments || '{}'); } catch { /* bad JSON → empty args, the tool reports the error */ }
      const output = await execute(c.function.name, args);
      messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(output) });
    }
  }
  const final = await call(false);
  return { text: (final.choices?.[0]?.message?.content ?? '').trim(), model };
}

/** Web search through OpenRouter's web plugin (paid: about $0.02 per search). */
async function openRouterSearch(query: string): Promise<{ summary: string; sources: WebSource[] }> {
  const t0 = Date.now();
  const data = await openRouter({
    model: OPENROUTER_MODELS[0],
    plugins: [{ id: 'web', max_results: 3 }],
    reasoning: { enabled: false },
    max_tokens: 900,
    messages: [{
      role: 'user',
      content: 'Tra cứu trên internet rồi tóm tắt bằng tiếng Việt, tối đa 8 gạch đầu dòng ngắn. ' +
        'Nếu có giá, ghi giá gốc kèm đơn vị và quy đổi VND ước tính (ghi "khoảng"). Không bịa nếu không tìm thấy.\n\n' +
        `Câu hỏi: ${query}`,
    }],
  }, SEARCH_TIMEOUT_MS);
  const msg = data.choices?.[0]?.message as (OrMessage & { annotations?: { type: string; url_citation?: { url: string; title?: string } }[] }) | undefined;
  const sources: WebSource[] = [];
  for (const a of msg?.annotations ?? []) {
    const u = a.url_citation;
    if (a.type === 'url_citation' && u?.url && !sources.some((x) => x.url === u.url)) sources.push({ title: u.title || new URL(u.url).hostname, url: u.url });
  }
  const summary = (msg?.content ?? '').trim();
  console.info(`[llm] web_search via openrouter ${Date.now() - t0}ms sources=${sources.length} cost=${data.usage?.cost ?? '?'}`);
  if (!summary) throw Object.assign(new Error('empty search answer'), { status: 502 });
  return { summary: summary.slice(0, 4000), sources: sources.slice(0, 5) };
}

async function loopWith(model: string, { system, history, message, tools, execute, maxRounds = 5 }: ToolLoopInput, deadline: number) {
  const ai = gemini();
  const contents: Content[] = [
    ...history.map((h): Content => ({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.text }] })),
    { role: 'user', parts: [{ text: message }] },
  ];
  const functionDeclarations = tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters }));

  const once = (allowTools: boolean) =>
    ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: system,
        temperature: 0.4,
        tools: [{ functionDeclarations }],
        toolConfig: { functionCallingConfig: { mode: allowTools ? FunctionCallingConfigMode.AUTO : FunctionCallingConfigMode.NONE } },
        ...(model.includes('lite') ? {} : { thinkingConfig: { thinkingLevel: 'low' as never } }),
        abortSignal: AbortSignal.timeout(Math.max(2_000, Math.min(CALL_TIMEOUT_MS, deadline - Date.now()))),
      },
    });
  // Gemini answers 503 "high demand" in spikes: retry the same call once before giving up on this model.
  const call = async (allowTools: boolean) => {
    try {
      return await once(allowTools);
    } catch (e) {
      if ((e as { status?: number }).status !== 503 || deadline - Date.now() < 4_000) throw e;
      await new Promise((r) => setTimeout(r, 700));
      return once(allowTools);
    }
  };
  const textOf = (res: Awaited<ReturnType<typeof call>>) =>
    (res.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim();

  for (let round = 0; round < maxRounds; round++) {
    const t0 = Date.now();
    const res = await call(round < maxRounds - 1);
    console.info(`[llm] ${model} round ${round} ${Date.now() - t0}ms calls=${(res.functionCalls ?? []).map((c) => c.name).join(',') || '-'}`);
    const calls = res.functionCalls ?? [];
    const text = textOf(res);
    if (!calls.length) {
      if (text) return { text, model };
      break;
    }
    // Keep the model turn as-is (it carries the thought signatures Gemini needs back).
    const modelContent = res.candidates?.[0]?.content;
    if (modelContent) contents.push(modelContent);
    const parts = [];
    for (const c of calls) {
      const output = await execute(c.name ?? '', (c.args ?? {}) as Record<string, unknown>);
      parts.push({ functionResponse: { id: c.id, name: c.name, response: output } });
    }
    contents.push({ role: 'user', parts });
  }
  // The model only called tools: ask once more for the reply, tools off.
  const final = await call(false);
  return { text: textOf(final), model };
}

export interface WebSource { title: string; url: string; }

/**
 * Internet lookup through Gemini's Google Search grounding. Runs as its own call (search only, no other tools),
 * so it works on models that cannot mix Search with function calling. Returns a short summary + sources.
 */
export async function webSearch(query: string): Promise<{ summary: string; sources: WebSource[] }> {
  if (process.env.OPENROUTER_API_KEY && OPENROUTER_WEB) {
    try {
      return await openRouterSearch(query);
    } catch (e) {
      console.warn('[llm] OpenRouter search unavailable:', ((e as Error).message ?? '').slice(0, 100));
    }
  }
  try {
    if (!process.env.GEMINI_API_KEY) throw new Error('no Gemini key');
    return await googleSearch(query);
  } catch (e) {
    // Free Gemini keys often have no Google Search quota (429). Fall back to Wikipedia / Wikivoyage.
    console.warn('[llm] Google Search unavailable, using Wikipedia:', ((e as Error).message ?? '').slice(0, 100));
    const r = await wikiSearch(query);
    if (!r.sources.length) throw e;
    return r;
  }
}

const WIKI_UA = 'LenKeoPrototype/0.1 (contest demo)';

/** Searches vi.wikivoyage, vi.wikipedia, then en.wikipedia; returns intro extracts of the top pages. */
async function wikiSearch(query: string): Promise<{ summary: string; sources: WebSource[] }> {
  const sites = ['vi.wikivoyage.org', 'vi.wikipedia.org', 'en.wikipedia.org'];
  const bullets: string[] = [];
  const sources: WebSource[] = [];
  for (const host of sites) {
    if (sources.length >= 4) break;
    try {
      const terms = query.replace(/giá vé|giá|nổi tiếng|điểm tham quan|du lịch|tham khảo/gi, ' ').replace(/\s+/g, ' ').trim() || query;
      const url = `https://${host}/w/api.php?action=query&format=json&generator=search&gsrsearch=${encodeURIComponent(terms)}&gsrlimit=4&prop=extracts|info&exintro=1&explaintext=1&exchars=420&inprop=url&origin=*`;
      const res = await fetch(url, { headers: { 'User-Agent': WIKI_UA }, signal: AbortSignal.timeout(6_000) });
      if (!res.ok) continue;
      const data = (await res.json()) as { query?: { pages?: Record<string, { title: string; extract?: string; fullurl?: string; index?: number }> } };
      const all = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      // Search is fuzzy ("Ba Lan" also finds "Thái Lan"): keep pages that really mention the search phrase.
      const phrase = terms.toLowerCase();
      const relevant = all.filter((pg) => `${pg.title} ${pg.extract ?? ''}`.toLowerCase().includes(phrase));
      const pages = relevant.length ? relevant : all.slice(0, 1);
      for (const pg of pages) {
        if (!pg.extract || !pg.fullurl || sources.some((x) => x.url === pg.fullurl)) continue;
        bullets.push(`• ${pg.title}: ${pg.extract.replace(/\s+/g, ' ').trim()}`);
        sources.push({ title: `${pg.title} (${host.split('.')[1]})`, url: pg.fullurl });
        if (sources.length >= 4) break;
      }
    } catch {
      /* try the next site */
    }
  }
  console.info(`[llm] wiki_search "${query.slice(0, 40)}" sources=${sources.length}`);
  return {
    summary: bullets.length ? `${bullets.join('\n')}\n(Nguồn Wikipedia/Wikivoyage, không có giá: chi phí chỉ ước tính.)` : '',
    sources,
  };
}

async function googleSearch(query: string): Promise<{ summary: string; sources: WebSource[] }> {
  const ai = gemini();
  let lastError: unknown;
  for (const model of GEMINI_MODELS) {
    if ((coolingUntil.get(`gemini:${model}`) ?? 0) > Date.now()) continue;
    try {
      const t0 = Date.now();
      const res = await ai.models.generateContent({
        model,
        contents:
          'Tra cứu trên internet rồi tóm tắt bằng tiếng Việt, tối đa 8 gạch đầu dòng ngắn. ' +
          'Nếu có giá, ghi giá gốc kèm đơn vị và quy đổi VND ước tính (ghi "khoảng"). Không bịa nếu không tìm thấy.\n\n' +
          `Câu hỏi: ${query}`,
        config: { tools: [{ googleSearch: {} }], temperature: 0.2, abortSignal: AbortSignal.timeout(SEARCH_TIMEOUT_MS) },
      });
      const chunks = res.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seen = new Set<string>();
      const sources: WebSource[] = [];
      for (const c of chunks) {
        const url = c.web?.uri;
        if (!url || seen.has(url)) continue;
        seen.add(url);
        sources.push({ title: c.web?.title || c.web?.domain || url, url });
      }
      const summary = (res.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim();
      console.info(`[llm] web_search via ${model} ${Date.now() - t0}ms sources=${sources.length}`);
      return { summary: summary.slice(0, 4000), sources: sources.slice(0, 5) };
    } catch (e) {
      if (!isUnavailable(e)) throw e;
      lastError = e;
      coolingUntil.set(`gemini:${model}`, Date.now() + COOLDOWN_MS);
    }
  }
  throw new LlmUnavailable(`web search failed: ${((lastError as Error)?.message ?? '').slice(0, 120)}`);
}
